// The site's payment leg: Waffo Pancake (the owner's payment platform).
//
// The Worker is bundled for Cloudflare and talks to Waffo over HTTP, signing
// each merchant request with the merchant's RSA private key exactly as the
// platform's checkout flow expects (RSA-SHA256 over
// "<timestamp>.<METHOD>.<path>.<sha256(body)>", base64url, sent as
// X-Signature beside X-Merchant-Id and X-Timestamp). A webhook is verified
// against the platform's public key before it may grant anything.
//
// Keys come from the environment the Worker runs in, never from whatever it
// finds: the preview Worker carries the test pair (PAYMENT_TEST_*), the
// production Worker the live pair (PAYMENT_*). The product a tier is bought as
// follows the same split, so a preview checkout can never charge a live price.

const WAFFO_API = "https://api.waffo.ai";

// One product per tier in each environment, tagged shipsite_project_id /
// shipsite_tier_id on Waffo (see scripts/waffo-setup.mjs).
const PRODUCTS = {
  test: {
    "prompts-20": "PROD_77ZN1DGpWCngn0EiybA8Wn",
    "prompts-45": "PROD_4jmnoMR86vT6wAT2oHZdEJ",
    "prompts-100": "PROD_3LNg7RUHFxa0kaO3c7JLHQ",
  },
  live: {
    "prompts-20": "PROD_77ZN1DGpWCngn0EiybA8Wn",
    "prompts-45": "PROD_4jmnoMR86vT6wAT2oHZdEJ",
    "prompts-100": "PROD_3LNg7RUHFxa0kaO3c7JLHQ",
  },
};

function b64ToBytes(value) {
  const raw = atob(String(value));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function b64urlToBytes(value) {
  const b64 = String(value).replace(/-/g, "+").replace(/_/g, "/");
  return b64ToBytes(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
}

function bytesToB64url(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function bytesToB64(bytes) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
}

async function sha256B64(input) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return bytesToB64(new Uint8Array(digest));
}

async function importPrivateKey(pem) {
  const body = String(pem).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = b64ToBytes(body);
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

async function importPublicKey(pem) {
  const body = String(pem).replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = b64ToBytes(body);
  return crypto.subtle.importKey("spki", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
}

// Which credentials this Worker charges with. The environment decides: the
// preview has no live keys and the production Worker no test keys, so the
// first pair found is the right one and the mode is the pair's own.
export function paymentKeys(env) {
  if (env.PAYMENT_MERCHANT_ID && env.PAYMENT_PRIVATE_KEY) {
    return { mode: "live", merchantId: env.PAYMENT_MERCHANT_ID, privateKey: env.PAYMENT_PRIVATE_KEY };
  }
  if (env.PAYMENT_TEST_MERCHANT_ID && env.PAYMENT_TEST_PRIVATE_KEY) {
    return { mode: "test", merchantId: env.PAYMENT_TEST_MERCHANT_ID, privateKey: env.PAYMENT_TEST_PRIVATE_KEY };
  }
  return null;
}

export function productFor(tierId, mode) {
  const set = PRODUCTS[mode] ?? PRODUCTS.live;
  return set[tierId] ?? null;
}

// The tier a paid order is for: the checkout session's own metadata when the
// order carries it, else the product id in this environment's map.
export function tierForOrder(data, mode) {
  const fromMeta = data?.orderMetadata?.tier_id;
  if (fromMeta && PRODUCTS[mode]?.[fromMeta]) return fromMeta;
  const productId = data?.productId ?? data?.product?.id;
  if (productId) {
    for (const [tierId, id] of Object.entries(PRODUCTS[mode] ?? {})) {
      if (id === productId) return tierId;
    }
  }
  return null;
}

// The amount in whole cents, from "9.99", "9.99 USD" or 9.99.
export function amountUsd(value) {
  if (value == null) return null;
  const n = Number(String(value).replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100) / 100;
}

async function signedFetch(env, path, init = {}) {
  const keys = paymentKeys(env);
  if (!keys) throw new Error("payment_keys_missing");
  const method = (init.method ?? "GET").toUpperCase();
  const body = init.body ?? "";
  const timestamp = Date.now().toString();
  // The platform's canonical request is METHOD \n PATH \n TIMESTAMP \n SHA256(body),
  // base64 (see @waffo/pancake-ts signRequest).
  const stringToSign = `${method}\n${path}\n${timestamp}\n${await sha256B64(body)}`;
  let signature = "";
  try {
    const key = await importPrivateKey(keys.privateKey);
    signature = bytesToB64(new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(stringToSign))));
  } catch (error) {
    console.error("payment-sign-failed", error?.message ?? error);
  }
  const headers = {
    "X-Merchant-Id": keys.merchantId,
    "X-Timestamp": timestamp,
    "X-Signature": signature,
    "X-Signature-Algorithm": "RSA-SHA256",
    "Content-Type": "application/json",
  };
  const response = await fetch(`${WAFFO_API}${path}`, { ...init, method, headers: { ...headers, ...(init.headers ?? {}) } });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text.slice(0, 500) };
  }
  return { ok: response.ok, status: response.status, data };
}

// A webhook is checked in full: RSA-SHA256 over the signed body, with the
// "<timestamp>.<signature>" header form the platform sends.
export async function verifyWebhook(body, signature, publicKey) {
  if (!signature || !publicKey) return false;
  const parts = String(signature).split(",").reduce((acc, part) => {
    const [k, ...rest] = part.trim().split("=");
    if (k) acc[k] = rest.join("=");
    return acc;
  }, {});
  if (!parts.t || !parts.v1) return false;
  try {
    const key = await importPublicKey(publicKey);
    return Boolean(
      await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        key,
        b64urlToBytes(parts.v1),
        new TextEncoder().encode(`${parts.t}.${body}`),
      ),
    );
  } catch (error) {
    console.error("webhook-verify-failed", error?.message ?? error);
    return false;
  }
}

export function webhookPublicKey(env, mode) {
  const shared = env.PAYMENT_WEBHOOK_PUBLIC_KEY;
  if (shared) return shared;
  // The key of the mode the Worker runs in: a preview (test) never verifies with
  // the live key, and production never with the test one when both are set.
  if (mode === "test") return env.PAYMENT_TEST_WEBHOOK_PUBLIC_KEY ?? null;
  return env.PAYMENT_WEBHOOK_PUBLIC_KEY ?? null;
}

export async function createCheckout(env, origin, { tierId, user, offer = "", pressId = "" }) {
  const keys = paymentKeys(env);
  if (!keys) return { error: "payment_not_configured" };
  const productId = productFor(tierId, keys.mode);
  if (!productId) return { error: "unknown_plan" };
  const result = await signedFetch(env, "/api/v1/checkout/session", {
    method: "POST",
    body: JSON.stringify({
      merchantId: keys.merchantId,
      productId,
      currency: "USD",
      buyerIdentity: user.sub,
      buyerEmail: user.email || undefined,
      // The offer and the press id ride back on the return URL, so the paid order
      // filed on the return names the same offer as the press that started it.
      successUrl: `${origin}/api/pay/return?plan=${encodeURIComponent(tierId)}${
        offer ? `&offer=${encodeURIComponent(offer)}` : ""
      }${pressId ? `&press=${encodeURIComponent(pressId)}` : ""}`,
      metadata: { tier_id: tierId, user_sub: user.sub, ...(offer ? { offer_id: offer } : {}), ...(pressId ? { press_id: pressId } : {}) },
    }),
  });
  if (!result.ok) return { error: "checkout_failed", status: result.status, data: result.data };
  const url = result.data?.checkoutUrl ?? result.data?.url ?? result.data?.data?.checkoutUrl ?? null;
  if (!url) return { error: "checkout_url_missing", data: result.data };
  return { url, productId };
}
