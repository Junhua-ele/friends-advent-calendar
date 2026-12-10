import { amountUsd, createCheckout, paymentKeys, tierForOrder, verifyWebhook, webhookPublicKey } from "./payments.mjs";

// The site's own API. Everything here is the site's code: the calendar and its
// doors are built in the visitor's browser and need no server at all, so the
// server holds only the four things a browser cannot: a sign-in session, the
// metered note-prompt helper that spends the owner's model key, the messages
// the contact form keeps, and the counts the pages report.
//
// The site launches free first (lib/site-config.json freeFirstLaunch): buying
// is not open, so the checkout routes answer honestly with where buying stands
// instead of pretending to take a payment.

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
}

// The fixed word for a step the visitor left undone, kept in its own column so
// the funnel can be read with one query instead of unpacking every props JSON.
function reasonOf(props) {
  const raw = props && typeof props === "object" ? props.reason : null;
  if (typeof raw !== "string" || !raw.trim()) return null;
  return raw.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").slice(0, 100);
}

// One funnel event, written to the same table the pages' own reports use. A
// failing insert never costs the visitor the action it describes.
async function recordEvent(env, request, name, props = {}) {
  try {
    if (!env.DB) return;
    const url = new URL(request.url);
    await env.DB.prepare(
      "INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at, sid, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(
        randomId("evs_", 12),
        name,
        url.pathname,
        JSON.stringify(props),
        new Date().toISOString(),
        request.headers.get("x-shipsite-sid") ?? null,
        reasonOf(props),
      )
      .run();
  } catch (error) {
    console.error("event-write-failed", name, error?.message ?? error);
  }
}

// The same funnel event, from a place that has no visitor request (a webhook
// delivery): the path it is filed under is given, and a failed write is
// swallowed exactly as above, so analytics never breaks the payment it records.
async function recordEventAt(env, path, name, props = {}) {
  try {
    if (!env.DB) return;
    const insert = () =>
      env.DB.prepare(
        "INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at, sid, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(randomId("evs_", 12), name, path, JSON.stringify(props), new Date().toISOString(), null, reasonOf(props))
        .run();
    try {
      await insert();
    } catch (error) {
      // A database whose events migration has not run gets the table once, then
      // the write is retried; anything else is swallowed below.
      if (!/no such table/i.test(String(error?.message ?? error))) throw error;
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL, sid TEXT, reason TEXT)",
      ).run();
      await insert();
    }
  } catch (error) {
    console.error("event-write-failed", name, error?.message ?? error);
  }
}

async function sha256hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

// A refused double write of the same funnel row is not a failure: the provider
// sends the buyer's return and its webhook, and each paid step is written once.
async function recordEventOnce(env, path, name, props = {}, dedupeKey = "") {
  try {
    if (!env.DB) return;
    const id = dedupeKey ? "evs_" + (await sha256hex(dedupeKey)).slice(0, 24) : randomId("evs_", 12);
    const insert = () =>
      env.DB.prepare(
        "INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at, sid, reason) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
        .bind(
          id,
          name,
          path,
          JSON.stringify(props),
          new Date().toISOString(),
          null,
          reasonOf(props),
        )
        .run();
    try {
      await insert();
    } catch (error) {
      if (!/no such table/i.test(String(error?.message ?? error))) throw error;
      await env.DB.prepare(
        "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL, sid TEXT, reason TEXT)",
      ).run();
      await insert();
    }
  } catch (error) {
    console.error("event-write-failed", name, error?.message ?? error);
  }
}

function redirect(location, status = 302, extra = {}) {
  return new Response(null, { status, headers: { location, "cache-control": "no-store", ...extra } });
}

function wantsJson(request) {
  if (new URL(request.url).searchParams.get("format") === "json") return true;
  const accept = (request.headers.get("accept") ?? "").toLowerCase();
  return !accept.includes("text/html");
}

function origin(request) {
  return new URL(request.url).origin;
}

function randomId(prefix, bytes = 16) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return prefix + Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request, name) {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function cookie(name, value, { maxAge = 60 * 60 * 24 * 30, clear = false } = {}) {
  const bits = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax", "Secure"];
  bits.push(clear ? "Max-Age=0" : `Max-Age=${maxAge}`);
  return bits.join("; ");
}

// The request's JSON body. A browser may present a JSON body as text/plain
// (navigator.sendBeacon rewrites a Blob's type, some fetch paths re-encode), so
// read the text once and parse it whatever the content type says; a body that
// really is not JSON comes back as {}.
async function body(request) {
  const type = (request.headers.get("content-type") ?? "").toLowerCase();
  // A form posted without JavaScript (or by a bot) sends urlencoded or
  // multipart fields, never JSON: read those too so the message is stored.
  if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
    try {
      const form = await request.clone().formData();
      const out = {};
      for (const [key, value] of form.entries()) {
        if (typeof value === "string" && !(key in out)) out[key] = value;
      }
      return out;
    } catch {
      return {};
    }
  }
  try {
    const raw = await request.text();
    if (!raw || !raw.trim()) return {};
    const data = JSON.parse(raw);
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

// ---------------------------------------------------------------------------
// The three packs the pricing page shows, in the copy's own numbers. The free
// calendar sits beside them at $0: it is the whole product for anyone who does
// not buy, and the packs add only the cloud-written note helper.
const FREE_ENTITLEMENTS = [
  "24 doors with one share link and a ten-character code",
  "Friends write their own notes and add one sticker",
  "A door that opens only on its December date",
  "The calendar stays in your browser; nothing is uploaded",
];

const TIERS = [
  {
    id: "prompts-20",
    name: "20 note prompts",
    credits: 20,
    price_usd: 4.99,
    per_prompt_usd: 0.25,
    period: "one_time",
    entitlements: ["20 cloud-written notes", "Paid once, never expires", "Every door can be filled"],
  },
  {
    id: "prompts-45",
    name: "45 note prompts",
    credits: 45,
    price_usd: 9.99,
    per_prompt_usd: 0.22,
    period: "one_time",
    recommended: true,
    entitlements: ["45 cloud-written notes", "Paid once, never expires", "For a calendar where several friends are stuck"],
  },
  {
    id: "prompts-100",
    name: "100 note prompts",
    credits: 100,
    price_usd: 19.99,
    per_prompt_usd: 0.2,
    period: "one_time",
    entitlements: ["100 cloud-written notes", "Paid once, never expires", "For more than one calendar this season"],
  },
];

function salesOpen(env) {
  return String(env.PUBLIC_SALES ?? "false") === "true";
}

async function currentUser(request, env) {
  if (!env.DB) return null;
  const token = readCookie(request, "fadc_session");
  if (!token) return null;
  const id = await sha256Hex(token);
  const row = await env.DB.prepare(
    "SELECT s.user_sub AS sub, s.expires_at AS expires, u.email AS email, u.name AS name FROM shipsite_sessions s LEFT JOIN shipsite_users u ON u.sub = s.user_sub WHERE s.id = ?",
  )
    .bind(id)
    .first();
  if (!row) return null;
  if (new Date(row.expires).getTime() < Date.now()) return null;
  return { sub: row.sub, email: row.email, name: row.name };
}

async function promptsRemaining(env, user) {
  if (!env.DB || !user) return 0;
  const row = await env.DB.prepare("SELECT remaining FROM shipsite_note_credits WHERE user_sub = ?").bind(user.sub).first();
  return row ? Number(row.remaining) || 0 : 0;
}

function signInReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

// ---------------------------------------------------------------------------

async function handleAuth(request, env, url) {
  const path = url.pathname;
  if (path === "/api/auth/config") {
    return json({ sign_in_ready: signInReady(env) });
  }

  if (path === "/api/auth/me") {
    const user = await currentUser(request, env);
    return json({ signed_in: Boolean(user), email: user?.email ?? null, name: user?.name ?? null, sign_in_ready: signInReady(env) });
  }

  if (path === "/api/auth/google/start") {
    if (!signInReady(env)) {
      // The owner has not added the site's Google client yet. A script gets the
      // reason; a browser gets a page of the site, never raw JSON.
      if (wantsJson(request)) return json({ error: "google_auth_not_configured" }, 409);
      return redirect("/pricing/?signin=soon", 302);
    }
    const next = url.searchParams.get("next") ?? "/";
    const state = randomToken(16);
    const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    target.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
    target.searchParams.set("redirect_uri", `${origin(request)}/api/auth/google/callback`);
    target.searchParams.set("response_type", "code");
    target.searchParams.set("scope", "openid email profile");
    target.searchParams.set("state", state);
    target.searchParams.set("prompt", "select_account");
    return redirect(target.toString(), 302, { "set-cookie": cookie("fadc_oauth", `${state}|${next}`, { maxAge: 600 }) });
  }

  if (path === "/api/auth/google/callback") {
    if (!signInReady(env)) {
      if (wantsJson(request)) return json({ error: "google_auth_not_configured" }, 409);
      return redirect("/pricing/?signin=soon", 302);
    }
    const saved = readCookie(request, "fadc_oauth") ?? "";
    const [state, next] = saved.split("|");
    if (!state || state !== url.searchParams.get("state")) {
      return json({ error: "state_mismatch" }, 400, { "set-cookie": cookie("fadc_oauth", "", { clear: true }) });
    }
    const code = url.searchParams.get("code");
    if (!code) return json({ error: "code_missing" }, 400);
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: `${origin(request)}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenResponse.ok) return json({ error: "google_token_failed" }, 502);
    const tokens = await tokenResponse.json();
    const claims = decodeJwt(tokens.id_token);
    if (!claims?.sub) return json({ error: "google_claims_missing" }, 502);
    if (!env.DB) return json({ error: "db_not_configured" }, 503);
    const now = new Date().toISOString();
    await env.DB.prepare("INSERT INTO shipsite_users (sub, email, name, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(sub) DO UPDATE SET email = excluded.email, name = excluded.name")
      .bind(claims.sub, claims.email ?? null, claims.name ?? null, now)
      .run();
    const token = randomToken();
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await env.DB.prepare("INSERT INTO shipsite_sessions (id, user_sub, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(await sha256Hex(token), claims.sub, now, expires)
      .run();
    const headers = new Headers({
      location: next && next.startsWith("/") ? next : "/",
      "cache-control": "no-store",
    });
    headers.append("set-cookie", cookie("fadc_session", token));
    headers.append("set-cookie", cookie("fadc_oauth", "", { clear: true }));
    return new Response(null, { status: 302, headers });
  }

  if (path === "/api/auth/signout" && request.method === "POST") {
    const token = readCookie(request, "fadc_session");
    if (token && env.DB) {
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(await sha256Hex(token)).run();
    }
    return new Response(null, { status: 204, headers: { "set-cookie": cookie("fadc_session", "", { clear: true }) } });
  }

  return null;
}

function decodeJwt(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const padded = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const text = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// The note-prompt helper: it turns the sentences a buyer already wrote into one
// note of at most 600 characters, on the owner's model key, metered by the
// prompts in their balance.
async function handleNotePrompt(request, env, url) {
  if (url.pathname === "/api/tools/note-prompt/status") {
    // Probe-safe: the page reads this before a press, with no account and with
    // sign-in still switched off, so it says whether the key is connected and
    // what a signed-in buyer has left. It never throws and never needs auth.
    let user = null;
    let remaining = 0;
    try {
      user = await currentUser(request, env);
      remaining = await promptsRemaining(env, user);
    } catch {
      user = null;
      remaining = 0;
    }
    return json({
      connected: Boolean(env.LLM_API_KEY),
      sign_in_ready: signInReady(env),
      signed_in: Boolean(user),
      prompts_remaining: remaining,
    });
  }

  if (url.pathname === "/api/tools/note-prompt" && request.method === "POST") {
    // The key is checked before the account: with no key the helper cannot run
    // for anyone, so the visitor gets the site's not-connected answer instead
    // of a sign-in wall, and nothing is spent.
    if (!env.LLM_API_KEY) {
      return json({
        error: "api_key_missing",
        detail: "Note prompt helper is not connected yet: the owner has not added the site's model key, so nothing was sent and nothing was charged.",
      }, 503);
    }
    const user = await currentUser(request, env);
    if (!user) return json({ error: "sign_in_required" }, 401);
    const data = await body(request);
    const sentences = String(data.sentences ?? "").trim().slice(0, 1200);
    const from = String(data.from ?? "").trim().slice(0, 80);
    if (sentences.length < 3) return json({ error: "sentences_missing" }, 400);
    const remaining = await promptsRemaining(env, user);
    if (remaining <= 0) return json({ error: "no_prompts_left", prompts_remaining: 0 }, 402);
    const note = await writeNote(env, sentences, from);
    if (!note) return json({ error: "model_failed" }, 502);
    if (env.DB) {
      const now = new Date().toISOString();
      await env.DB.prepare("UPDATE shipsite_note_credits SET remaining = remaining - 1, updated_at = ? WHERE user_sub = ? AND remaining > 0").bind(now, user.sub).run();
      await env.DB.prepare("INSERT INTO shipsite_note_requests (id, user_sub, sentences, note, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(randomId("npr_"), user.sub, sentences, note, now)
        .run();
    }
    return json({ note, prompts_remaining: Math.max(0, remaining - 1) });
  }

  return null;
}

async function writeNote(env, sentences, from) {
  const model = env.LLM_MODEL || "gemini-2.5-flash";
  const prompt = [
    `Write one warm advent-calendar note for ${from || "a friend"}, from the sentences below.`,
    "Keep it under 600 characters, in the writer's own voice, no greeting line, no signature, no quotation marks.",
    "Sentences:",
    sentences,
  ].join("\n");
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.LLM_API_KEY)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const text = (data?.candidates?.[0]?.content?.parts ?? []).map((part) => part?.text ?? "").join("").trim();
    if (!text) return null;
    return text.slice(0, 600);
  } catch {
    return null;
  }
}

async function handlePay(request, env, url) {
  const path = url.pathname;

  if (path === "/api/pay/plan") {
    const user = await currentUser(request, env);
    const remaining = await promptsRemaining(env, user);
    const purchased = user && env.DB
      ? await env.DB.prepare("SELECT tier_id FROM shipsite_purchases WHERE user_sub = ? ORDER BY created_at DESC LIMIT 1").bind(user.sub).first()
      : null;
    return json({
      tier: purchased?.tier_id ?? "free",
      prompts_remaining: remaining,
      paid: remaining > 0,
      sales_open: salesOpen(env),
      signed_in: Boolean(user),
      limits: {
        // The free first launch gives every visitor the whole calendar: a free
        // calendar gets all 24 doors in the builder, whatever it is called.
        doors_per_calendar: 24,
        cloud_notes_remaining: remaining,
        cloud_notes_per_calendar: remaining > 0 ? remaining : 0,
      },
      plans: [
        {
          id: "free",
          name: "Free calendar",
          price_usd: 0,
          credits: 0,
          period: "free",
          entitlements: FREE_ENTITLEMENTS,
        },
        ...TIERS.map((tier) => ({
          id: tier.id,
          name: tier.name,
          price_usd: tier.price_usd,
          credits: tier.credits,
          per_prompt_usd: tier.per_prompt_usd,
          period: tier.period,
          recommended: Boolean(tier.recommended),
          entitlements: tier.entitlements,
        })),
      ],
    });
  }

  if (path === "/api/pay/checkout") {
    // Free first: nothing is for sale yet, and the page says so. A visitor who
    // follows a stale link lands on the packs with their prices and the note
    // that they open with sign-in.
    if (!salesOpen(env)) {
      if (wantsJson(request) && (request.headers.get("accept") ?? "").includes("application/json")) {
        return json({ error: "sales_not_open", detail: "The note prompt packs are not on sale yet. The calendar is free meanwhile." }, 409);
      }
      return redirect("/pricing/#packs", 302);
    }
    const tier = url.searchParams.get("plan");
    if (!TIERS.some((entry) => entry.id === tier)) return json({ error: "unknown_plan" }, 400);
    // Which control sent the visitor here (its data-shipsite-offer), so the press
    // is filed the way the page's own report files it; the plan id otherwise.
    const offer = (url.searchParams.get("offer") ?? "").slice(0, 40) || tier;
    // The event id of this buy press, carried into the provider's return URL, so
    // a purchase filed on the return names the same offer the press did.
    const pressId = randomId("evs_");
    // The visitor pressed a buy control and asked for this checkout: recorded
    // here, before sign-in and the provider, so the press is in the site's own
    // event table whatever happens next (a buyer who signs in, a buyer who is
    // sent to sign in, a checkout that then fails).
    await recordEvent(env, request, "checkout_started", { where: "pricing", plan: tier, source: "click", plan_id: tier, offer_id: offer });
    await recordEvent(env, request, "cta_click", { moment: "buy", offer_id: offer, plan_id: tier });
    // The "opened checkout" step under the name the funnel reads (the site's
    // funnel name for the checkout click), written beside the press above: a
    // press whose page-side beacon was dropped is still counted here.
    await recordEvent(env, request, "checkout_click", { where: "pricing", moment: "buy", plan_id: tier, offer_id: offer });
    const user = await currentUser(request, env);
    if (!user) {
      if (wantsJson(request)) return json({ error: "sign_in_required" }, 401);
      // The offer travels through sign-in too, so the resumed checkout files the
      // same buy press the control named rather than a second, different one.
      return redirect(`/api/auth/google/start?next=${encodeURIComponent(`/api/pay/checkout?plan=${tier}&offer=${offer}`)}`, 302);
    }
    const checkout = await createCheckout(env, origin(request), { tierId: tier, user, offer, pressId });
    if (checkout.error === "payment_not_configured") {
      return json({ error: "payment_provider_not_configured", detail: "The payment platform's keys are not on this Worker yet." }, 503);
    }
    if (checkout.error === "unknown_plan") return json({ error: "unknown_plan" }, 400);
    if (checkout.error || !checkout.url) {
      console.error("checkout-failed", checkout.error, checkout.status ?? "", JSON.stringify(checkout.data ?? {}).slice(0, 400));
      if (wantsJson(request)) return json({ error: "checkout_failed" }, 502);
      return redirect("/pricing/?checkout=failed", 302);
    }
    if (wantsJson(request)) return json({ checkout_url: checkout.url });
    return redirect(checkout.url, 302);
  }

  if (path === "/api/pay/return") {
    // The provider sends the buyer back here once its checkout is paid. If the
    // provider says so on the return, the order is written the same way the
    // webhook writes it (a purchase event and its checkout_completed row, both
    // de-duplicated by the order), and the webhook that lands too finds nothing
    // left to add. Anything unreadable is simply not recorded: the return is
    // still a redirect to the calendar.
    try {
      const status = (url.searchParams.get("status") ?? url.searchParams.get("payment_status") ?? "").toLowerCase();
      const tierParam = url.searchParams.get("plan");
      const orderId = url.searchParams.get("orderId") ?? url.searchParams.get("order_id") ?? url.searchParams.get("checkoutId");
      const paid = ["paid", "completed", "succeeded", "success", "succeed"].includes(status);
      const offerParam = (url.searchParams.get("offer") ?? "").slice(0, 40);
      const tier = TIERS.find((entry) => entry.id === tierParam);
      if (paid && tier && env.DB) {
        // The same ref the webhook files for this order, so the return and its
        // webhook are one purchase, never two.
        const order = orderId ? String(orderId) : `paid:${tier.id}:${new Date().toISOString().slice(0, 16)}`;
        const amount = amountUsd(url.searchParams.get("amount")) ?? tier.price_usd ?? 0;
        // A database without the purchase table (or a delivery already written
        // by the webhook) simply files nothing: the buyer still gets the page.
        let inserted = null;
        try {
          inserted = await env.DB.prepare(
            "INSERT OR IGNORE INTO shipsite_purchases (id, user_sub, tier_id, amount_usd, provider, provider_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          )
            .bind(randomId("pur_"), null, tier.id, amount, "waffo", order, new Date().toISOString())
            .run();
        } catch (error) {
          console.error("return-purchase-insert-failed", error?.message ?? error);
        }
        if ((inserted?.meta?.changes ?? 0) > 0) {
          // The offer the buy press named (carried through the provider's return
          // URL), so the press and the paid order read as one funnel step.
          const props = { plan_id: tier.id, offer_id: offerParam || tier.id, amount_usd: amount };
          await recordEventOnce(env, path, "purchase", props, `purchase:paid:${tier.id}:${order}`);
          await recordEventOnce(env, path, "checkout_completed", { plan: tier.id, amount_usd: amount }, `checkout_completed:paid:${tier.id}:${order}`);
        }
      }
    } catch (error) {
      console.error("return-record-failed", error?.message ?? error);
    }
    return redirect("/?paid=1", 302);
  }

  if (path === "/api/pay/portal") {
    return redirect("/contact/", 302);
  }

  if (path === "/api/pay/status") {
    const keys = paymentKeys(env);
    return json({ keysBound: Boolean(keys), mode: keys?.mode ?? "test" });
  }

  if (path === "/api/pay/webhook" && request.method === "POST") {
    // Nothing is granted from a call the site cannot verify.
    const keys = paymentKeys(env);
    const mode = keys?.mode ?? "live";
    const raw = await request.text();
    const signature =
      request.headers.get("x-waffo-signature") ??
      request.headers.get("x-pancake-signature") ??
      request.headers.get("X-Waffo-Signature");
    if (!(await verifyWebhook(raw, signature, webhookPublicKey(env, mode)))) {
      return json({ error: "bad_signature" }, 401);
    }
    let event = null;
    try {
      event = JSON.parse(raw);
    } catch {
      return json({ error: "bad_body" }, 400);
    }
    const type = event?.eventType ?? event?.type;
    const data = event?.data ?? {};
    const deliveryId = event?.id ?? null;
    if (!env.DB) return json({ ok: false, error: "db_not_configured" }, 503);
    if (deliveryId) {
      // The de-duplication log is analytics, not the payment: if it is missing
      // the delivery is still handled (the purchase insert is idempotent).
      let seen = null;
      try {
        seen = await env.DB.prepare("SELECT id FROM shipsite_webhook_deliveries WHERE id = ?").bind(deliveryId).first();
      } catch (error) {
        console.error("delivery-lookup-failed", error?.message ?? error);
      }
      if (seen) return json({ ok: true, duplicate: true });
    }
    const email = data?.buyerEmail ?? null;
    const userSub = data?.merchantProvidedBuyerIdentity ?? data?.orderMetadata?.user_sub ?? null;
    const tierId = tierForOrder(data, mode);
    const now = new Date().toISOString();
    let handled = "ignored";
    if (type === "order.completed" && tierId) {
      const credits = TIERS.find((entry) => entry.id === tierId)?.credits ?? 0;
      const paid = amountUsd(data?.chargedAmount ?? data?.listPrice ?? data?.amount) ?? TIERS.find((entry) => entry.id === tierId)?.price_usd ?? 0;
      let stored = false;
      let fresh = true;
      try {
        const inserted = await env.DB.prepare(
          "INSERT OR IGNORE INTO shipsite_purchases (id, user_sub, tier_id, amount_usd, provider, provider_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
          .bind(randomId("pur_"), userSub ?? email, tierId, paid, "waffo", data?.orderId ?? deliveryId, now)
          .run();
        stored = true;
        fresh = (inserted?.meta?.changes ?? 0) > 0;
        if (userSub) {
          await env.DB.prepare(
            "INSERT INTO shipsite_note_credits (user_sub, remaining, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_sub) DO UPDATE SET remaining = remaining + excluded.remaining, updated_at = excluded.updated_at",
          )
            .bind(userSub, credits, now)
            .run();
        }
      } catch (error) {
        // The plan grant must not be lost when the analytics tables (or the
        // credit table) are missing: the row write is retried once the events
        // accounting below has run, and the funnel is recorded either way.
        console.error("purchase-store-failed", error?.message ?? error);
      }
      // The funnel's last step: the provider reported this checkout paid, once
      // per checkout. Only the plan id and the amount travel, never a name, an
      // email or a code. A failed event write is swallowed like every other one,
      // so it never fails the payment. When the buyer's return already filed this
      // order (same provider ref), the row is a duplicate and nothing is written
      // twice: one paid order is one purchase, however many messages report it.
      const orderOffer = String(data?.orderMetadata?.offer_id ?? "").slice(0, 40);
      if (fresh) {
        // Both paid rows are de-duplicated by the order itself, not by which of
        // the two messages (the buyer's return or this delivery) arrives first:
        // one paid order is one purchase.
        const orderKey = `paid:${tierId}:${data?.orderId ?? deliveryId ?? ""}`;
        await recordEventOnce(env, "/api/pay/webhook", "checkout_completed", { plan: tierId, amount_usd: paid }, `checkout_completed:${orderKey}`);
        // The funnel's paid-order step, written beside the row above (never
        // instead of it): the plan, the offer the press named and what was paid.
        await recordEventOnce(env, "/api/pay/webhook", "purchase", { plan_id: tierId, offer_id: orderOffer || tierId, amount_usd: paid }, `purchase:${orderKey}`);
      }
      if (!stored) {
        try {
          await env.DB.prepare(
            "INSERT OR IGNORE INTO shipsite_purchases (id, user_sub, tier_id, amount_usd, provider, provider_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          )
            .bind(randomId("pur_"), userSub ?? email, tierId, paid, "waffo", data?.orderId ?? deliveryId, now)
            .run();
        } catch (error) {
          console.error("purchase-store-failed", error?.message ?? error);
        }
      }
      handled = "purchase";
    } else if (type === "refund.succeeded" && tierId) {
      const refunded = amountUsd(data?.refundedAmount ?? data?.chargedAmount ?? data?.amount) ?? 0;
      if (userSub) {
        const credits = Math.max(0, Math.round((refunded / (TIERS.find((entry) => entry.id === tierId)?.price_usd || 1)) * (TIERS.find((entry) => entry.id === tierId)?.credits ?? 0)));
        if (credits > 0) {
          await env.DB.prepare("UPDATE shipsite_note_credits SET remaining = MAX(0, remaining - ?), updated_at = ? WHERE user_sub = ?").bind(credits, now, userSub).run();
        }
      }
      await recordEventAt(env, "/api/pay/webhook", "refund", { tier: tierId, amount_usd: refunded });
      handled = "refund";
    }
    if (deliveryId) {
      // INSERT OR IGNORE is idempotent; the claim runs after the purchase so a
      // failed purchase write never marks the delivery done, and a redelivery
      // found above never reaches here. A missing ledger table must not turn a
      // payment we already granted into a 500 the provider retries forever.
      try {
        await env.DB.prepare("INSERT OR IGNORE INTO shipsite_webhook_deliveries (id, event_type, received_at) VALUES (?, ?, ?)")
          .bind(deliveryId, String(type ?? ""), now)
          .run();
      } catch (error) {
        console.error("delivery-store-failed", error?.message ?? error);
      }
    }
    return json({ ok: true, handled });
  }

  return null;
}

// Which optional contact columns this database has; cached per DB binding so a
// message insert costs one statement, not a schema read on every send.
const contactColumnCache = new WeakMap();

async function contactColumns(db) {
  const cached = contactColumnCache.get(db);
  if (cached) return cached;
  const columns = new Set();
  try {
    const info = await db.prepare("PRAGMA table_info(shipsite_contact_messages)").all();
    for (const row of info?.results ?? []) columns.add(String(row.name));
  } catch {
    // Unknown schema: write only the columns every version has.
  }
  // The insert below reads columns.size to pick its fields; an empty set means
  // the pragma could not answer, so cache that too and write the core columns.
  contactColumnCache.set(db, columns);
  return columns;
}

async function handleSite(request, env, url) {
  if (url.pathname === "/api/_site/contact" || url.pathname === "/api/contact") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    // A form posted by a client that sends its body as text/plain (or without a
    // JSON content type) is still this form's message: read the text as JSON
    // before refusing it, so a frame or a browser quirk never drops a message.
    const data = (await body(request)) ?? {};
    const email = String(data.email ?? "").trim().slice(0, 200);
    const message = String(data.message ?? "").trim().slice(0, 4000);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ ok: false, error: "email_invalid" }, 400);
    if (message.length < 5) return json({ ok: false, error: "message_missing" }, 400);
    if (!env.DB) return json({ ok: false, error: "db_not_configured" }, 503);
    const name = String(data.name ?? "").trim().slice(0, 200);
    const payload = JSON.stringify({ name, email, message });
    const record = {
      id: randomId("msg_"),
      email,
      message,
      name,
      path: String(data.path ?? "").slice(0, 200),
      payload,
      created_at: new Date().toISOString(),
    };
    const insert = (fieldNames) =>
      env.DB.prepare(`INSERT INTO shipsite_contact_messages (${fieldNames.join(", ")}) VALUES (${fieldNames.map(() => "?").join(", ")})`)
        .bind(...fieldNames.map((field) => record[field] ?? null))
        .run();
    const optional = ["name", "payload"];
    // The row keeps the message as the owner's inbox reads it: the columns every
    // version of the table has, plus name and the JSON payload. A database made
    // before those columns existed gets them (our own table, a column each),
    // never a message dropped or stored without its payload; each field binds
    // its own value, so a missing column never shifts a value to the wrong one.
    try {
      const columns = await contactColumns(env.DB);
      for (const column of optional) {
        if (columns.has(column)) continue;
        try {
          await env.DB.prepare(`ALTER TABLE shipsite_contact_messages ADD COLUMN ${column} TEXT`).run();
          columns.add(column);
        } catch (alterError) {
          console.error("contact-column-missing", column, alterError?.message ?? alterError);
        }
      }
      await insert(Object.keys(record).filter((field) => field !== "payload" || columns.has("payload")));
    } catch (firstError) {
      console.error("contact-insert-retry", firstError?.message ?? firstError);
      contactColumnCache.delete(env.DB);
      try {
        await env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, email TEXT NOT NULL, message TEXT NOT NULL, name TEXT, path TEXT, payload TEXT, created_at TEXT NOT NULL)",
        ).run();
        const columns = await contactColumns(env.DB);
        const fields = Object.keys(record).filter((field) => field !== "payload" || columns.has("payload"));
        await insert(fields);
      } catch (secondError) {
        console.error("contact-insert-failed", secondError?.message ?? secondError);
        return json({ ok: false, error: "message_not_stored" }, 500);
      }
    }
    return json({ ok: true, stored: true });
  }

  if (url.pathname === "/api/_site/events") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
    // Analytics is never in the visitor's way: an unparseable body is answered
    // quietly and a page that posts with sendBeacon (which may send a JSON
    // string as text/plain) is still read.
    // Read the JSON body however the browser sent it: sendBeacon posts a Blob
    // whose type some browsers rewrite to text/plain, so a body parser that
    // only accepts application/json dropped exactly the two events sent at a
    // navigation (export, checkout_started). The text fallback keeps them.
    const data = await body(request);
    if (!data || typeof data !== "object") return new Response(null, { status: 204 });
    const name = String(data.name ?? "");
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(name)) return json({ error: "bad_name" }, 400);
    // checkout_started and cta_click are the page's reports of the buy press
    // (analytics-events' trackCheckoutClick), and the Worker adds its own row for
    // each from /api/pay/checkout. purchase, refund and checkout_completed — the
    // paid-order steps the webhook and the return write — stay the Worker's
    // alone, so no page can report money that was never paid.
    if (["purchase", "refund", "checkout_completed"].includes(name)) {
      return json({ error: "reserved_name" }, 400);
    }
    if (!env.DB) return new Response(null, { status: 204 });
    const props = data.props && typeof data.props === "object" ? JSON.stringify(data.props).slice(0, 2000) : null;
    // Why a step was left undone (a cancelled checkout, an abandoned tool run):
    // its own column so the funnel reads as one query, and the same word in the
    // props for the platforms the log is relayed to.
    const reason =
      (typeof data.reason === "string" && reasonOf({ reason: data.reason })) || reasonOf(data.props);
    const id = randomId("evs_");
    const insert = () =>
      env.DB.prepare("INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid, reason) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(id, name, String(data.path ?? "").slice(0, 200), props, new Date().toISOString(), String(data.sid ?? "").slice(0, 40) || null, reason)
        .run();
    // A key event the visitor's page reported and the site's own table kept is
    // not lost when the page navigated away: hand it on to the analytics
    // platforms from here, after the row is committed, so the record and the
    // report always agree. Fixed words only — the same props the page sends.
    const relay = async () => {
      try {
        console.log(
          "shipsite-event",
          JSON.stringify({ id, name, path: String(data.path ?? "").slice(0, 200), props: props ? JSON.parse(props) : {} }),
        );
      } catch {
        /* reporting never fails the request */
      }
    };
    try {
      await insert();
    } catch (error) {
      // A page's analytics must never fail it: if the table is missing (a
      // database whose migration has not run), create it once and retry.
      console.error("events-insert-retry", error?.message ?? error);
      try {
        await env.DB.prepare(
          "CREATE TABLE IF NOT EXISTS shipsite_events (id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT, props TEXT, occurred_at TEXT NOT NULL, sid TEXT, reason TEXT)",
        ).run();
        await insert();
      } catch (retryError) {
        // A write that cannot be kept is dropped: the click it described is
        // still counted by the server-side checkout route, and the page goes on.
        console.error("events-insert-dropped", retryError?.message ?? retryError);
      }
    }
    await relay();
    return new Response(null, { status: 204 });
  }

  return null;
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return null;
  try {
    const auth = await handleAuth(request, env, url);
    if (auth) return auth;
    const note = await handleNotePrompt(request, env, url);
    if (note) return note;
    const pay = await handlePay(request, env, url);
    if (pay) return pay;
    const site = await handleSite(request, env, url);
    if (site) return site;
    return json({ error: "not_found" }, 404);
  } catch (error) {
    console.error("api-error", url.pathname, error?.stack ?? error);
    return json({ error: "server_error" }, 500);
  }
}
