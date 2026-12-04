// Sealing a reply note to the calendar's owner.
//
// A friend writes a note for one door and gets a reply link back. That link
// travels through a group chat, so it must never carry the note itself: the
// note is encrypted in the friend's browser to the owner's public key (P-256
// ECDH, one fresh ephemeral key per note, AES-GCM), and only the owner's saved
// calendar file — which keeps the private key — can open it.

export type OwnerKeys = {
  /** The P-256 public point, compressed, base64url: 44 characters in a link. */
  publicKey: string;
  /** The private key, kept only in the owner's saved calendar file. */
  privateKey: JsonWebKey;
};

export type SealedFields = {
  door: number;
  code: string;
  note: string;
  sticker: string;
  from?: string;
};

const P = BigInt("0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff");
const B = BigInt("0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b");
const A = (P - BigInt(3)) % P;

const HEADER_BYTES = 11; // one door byte + the ten characters of the code
const POINT_BYTES = 33; // 0x02/0x03 + the 32-byte x coordinate
const IV_BYTES = 12;

export function b64urlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(text: string): Uint8Array | null {
  try {
    const padded = text.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let value = BigInt(0);
  for (let i = 0; i < bytes.length; i += 1) value = (value << BigInt(8)) | BigInt(bytes[i]!);
  return value;
}

function bigIntToBytes(value: bigint, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let rest = value;
  for (let i = length - 1; i >= 0; i -= 1) {
    out[i] = Number(rest & BigInt("0xff"));
    rest >>= BigInt(8);
  }
  return out;
}

function mod(value: bigint, m: bigint): bigint {
  const r = value % m;
  return r < BigInt(0) ? r + m : r;
}

function powMod(base: bigint, exponent: bigint, m: bigint): bigint {
  let result = BigInt(1);
  let b = mod(base, m);
  let e = exponent;
  while (e > BigInt(0)) {
    if (e & BigInt(1)) result = (result * b) % m;
    b = (b * b) % m;
    e >>= BigInt(1);
  }
  return result;
}

/** Keep only the x coordinate and the parity of y: 33 bytes instead of 65. */
export function compressPoint(x: Uint8Array, y: Uint8Array): Uint8Array {
  const out = new Uint8Array(POINT_BYTES);
  out[0] = (y[31]! & 1) === 1 ? 0x03 : 0x02;
  out.set(x.slice(0, 32), 1);
  return out;
}

/** The full (x, y) of a compressed P-256 point, or null when it is not one. */
export function decompressPoint(point: Uint8Array): { x: Uint8Array; y: Uint8Array } | null {
  if (point.length !== POINT_BYTES || (point[0] !== 0x02 && point[0] !== 0x03)) return null;
  const x = bytesToBigInt(point.slice(1));
  if (x >= P) return null;
  const right = mod(x * x * x + A * x + B, P);
  // P = 3 (mod 4), so a square root is right^((P+1)/4) when one exists.
  let y = powMod(right, (P + BigInt(1)) / BigInt(4), P);
  if (mod(y * y, P) !== right) return null;
  const wantOdd = point[0] === 0x03;
  if ((y & BigInt(1)) !== (wantOdd ? BigInt(1) : BigInt(0))) y = P - y;
  return { x: bigIntToBytes(x, 32), y: bigIntToBytes(y, 32) };
}

async function importOwnerPublic(publicKey: string): Promise<CryptoKey> {
  const point = b64urlDecode(publicKey.trim());
  const pair = point ? decompressPoint(point) : null;
  if (!pair) throw new Error("seal_bad_key");
  return crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: b64urlEncode(pair.x), y: b64urlEncode(pair.y), ext: true },
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
}

/** A fresh key pair for one calendar, made in the owner's browser at build. */
export async function generateOwnerKeys(): Promise<OwnerKeys> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const x = publicJwk.x ? b64urlDecode(publicJwk.x) : null;
  const y = publicJwk.y ? b64urlDecode(publicJwk.y) : null;
  if (!x || !y) throw new Error("seal_key_export");
  return {
    publicKey: b64urlEncode(compressPoint(x, y)),
    privateKey: privateJwk,
  };
}

function headerFor(door: number, code: string): Uint8Array {
  const header = new Uint8Array(HEADER_BYTES);
  header[0] = Math.min(Math.max(Math.round(door), 0), 255);
  const ascii = new TextEncoder().encode(code.trim().slice(0, 10).toUpperCase().padEnd(10, "0"));
  header.set(ascii.slice(0, 10), 1);
  return header;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** One note, encrypted to the owner's public key. The token carries the door
 * and the calendar's code in its clear header (so the note lands in the right
 * door) and nothing else but ciphertext. */
export async function sealReply(publicKey: string, fields: SealedFields): Promise<string> {
  const ownerKey = await importOwnerPublic(publicKey);
  const ephemeral = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: ownerKey }, ephemeral.privateKey, 256);
  const aes = await crypto.subtle.importKey("raw", shared, { name: "AES-GCM" }, false, ["encrypt"]);
  const ephemeralRaw = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const ephemeralPoint = compressPoint(ephemeralRaw.slice(1, 33), ephemeralRaw.slice(33, 65));
  const header = headerFor(fields.door, fields.code);
  const iv = new Uint8Array(new ArrayBuffer(IV_BYTES));
  crypto.getRandomValues(iv);
  const body = {
    t: fields.note.trim().slice(0, 600),
    s: fields.sticker,
    ...(fields.from ? { f: fields.from.trim().slice(0, 40) } : {}),
  };
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as unknown as BufferSource, additionalData: header as unknown as BufferSource },
    aes,
    new TextEncoder().encode(JSON.stringify(body)),
  );
  return b64urlEncode(concat([header, ephemeralPoint, iv, new Uint8Array(ciphertext)]));
}

/** Read one sealed reply with the owner's private key. Anything that is not a
 * sealed reply from this site comes back null. */
export async function unsealReply(
  privateKey: JsonWebKey,
  token: string,
): Promise<SealedFields | null> {
  const bytes = b64urlDecode(token.trim());
  if (!bytes || bytes.length < HEADER_BYTES + POINT_BYTES + IV_BYTES + 17) return null;
  const header = bytes.slice(0, HEADER_BYTES);
  const point = bytes.slice(HEADER_BYTES, HEADER_BYTES + POINT_BYTES);
  const iv = bytes.slice(HEADER_BYTES + POINT_BYTES, HEADER_BYTES + POINT_BYTES + IV_BYTES);
  const ciphertext = bytes.slice(HEADER_BYTES + POINT_BYTES + IV_BYTES);
  const pair = decompressPoint(point);
  if (!pair) return null;
  try {
    const ephemeralKey = await crypto.subtle.importKey(
      "jwk",
      { kty: "EC", crv: "P-256", x: b64urlEncode(pair.x), y: b64urlEncode(pair.y), ext: true },
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    );
    const own = await crypto.subtle.importKey(
      "jwk",
      privateKey,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: ephemeralKey }, own, 256);
    const aes = await crypto.subtle.importKey("raw", shared, { name: "AES-GCM" }, false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as unknown as BufferSource, additionalData: header as unknown as BufferSource }, aes, ciphertext);
    const body = JSON.parse(new TextDecoder().decode(plain)) as { t?: unknown; s?: unknown; f?: unknown };
    if (typeof body.t !== "string" || !body.t.trim()) return null;
    const code = new TextDecoder().decode(header.slice(1)).replace(/0+$/, "");
    return {
      door: header[0]!,
      code,
      note: body.t.trim().slice(0, 600),
      sticker: typeof body.s === "string" ? body.s : "star",
      ...(typeof body.f === "string" && body.f.trim() ? { from: body.f.trim().slice(0, 40) } : {}),
    };
  } catch {
    return null;
  }
}
