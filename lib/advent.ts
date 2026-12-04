// The calendar's own data and its two link formats. Pure, client-safe, and
// shared by every tool on the home page: the builder, the door a friend
// fills, the door the owner opens and the saved file that carries all of it.
//
// A calendar's owner holds an encryption keypair: the public half rides in the
// share link so a friend can seal a note to it, the private half stays in the
// owner's own browser and in the file they save, and never in a reply link.

export const DOOR_COUNT = 24;

export type DoorStyle = "paper-star" | "frosted-window" | "warm-light";
export const DOOR_STYLES: DoorStyle[] = ["paper-star", "frosted-window", "warm-light"];

/** Styles this site used before the plan named its three: an old saved file or
 * link still opens on the style it asked for. */
const LEGACY_STYLES: Record<string, DoorStyle> = {
  paper: "paper-star",
  midnight: "frosted-window",
  spruce: "warm-light",
};

export function normalizeStyle(value: unknown, fallback: DoorStyle = "paper-star"): DoorStyle {
  if (typeof value !== "string") return fallback;
  if ((DOOR_STYLES as string[]).includes(value)) return value as DoorStyle;
  return LEGACY_STYLES[value] ?? fallback;
}

export type Sticker =
  | "paper-star"
  | "snowflake"
  | "coffee-cup"
  | "mitten"
  | "candle"
  | "bell";
export const STICKERS: Sticker[] = [
  "paper-star",
  "snowflake",
  "coffee-cup",
  "mitten",
  "candle",
  "bell",
];

export type DoorNote = {
  note: string;
  sticker: Sticker;
  sealedAt?: string;
  /** The name of the friend who filled the door, when it came in a reply link. */
  from?: string;
};

/** The owner's keypair. The public half travels in the share link; the private
 * half is kept only in the owner's browser and in the file they save. */
export type Owner = {
  publicKey: string;
  privateKey?: JsonWebKey;
};

export type Calendar = {
  name: string;
  style: DoorStyle;
  code: string;
  doors: Record<number, DoorNote>;
  owner?: Owner;
};

export const NOTE_LIMIT = 600;
export const NAME_LIMIT = 40;
export const SHARE_LINK_LIMIT = 300;
export const REPLY_LINK_LIMIT = 2000;

/** Ten characters a person can read out loud: no 0/O, 1/I/L. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** A stable ten-character code for one calendar, so the same name and style
 * always give back the same code. */
export function calendarCode(name: string, style: DoorStyle): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const seed = `${name.trim().toLowerCase()}|${style}`;
  for (let i = 0; i < seed.length; i += 1) {
    const c = seed.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (Math.imul(h2 ^ c, 0x85ebca6b) + i) >>> 0;
  }
  let code = "";
  let a = h1;
  let b = h2;
  for (let i = 0; i < 10; i += 1) {
    const n = (i % 2 === 0 ? a : b) >>> 0;
    code += CODE_ALPHABET[n % CODE_ALPHABET.length];
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    b = (Math.imul(b, 22695477) + 1) >>> 0;
  }
  return code;
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(payload: string): string | null {
  try {
    const padded = payload.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function isStyled(value: unknown): value is DoorStyle {
  return typeof value === "string" && (DOOR_STYLES as string[]).includes(value);
}

export function isSticker(value: unknown): value is Sticker {
  return typeof value === "string" && (STICKERS as string[]).includes(value);
}

const LEGACY_STICKERS: Record<string, Sticker> = {
  star: "paper-star",
  heart: "mitten",
  snow: "snowflake",
  spruce: "snowflake",
  mug: "coffee-cup",
};

export function stickerFrom(value: unknown): Sticker {
  if (isSticker(value)) return value;
  if (typeof value === "string" && LEGACY_STICKERS[value]) return LEGACY_STICKERS[value];
  return "paper-star";
}

/** The identity of a calendar: what one link has to carry. Notes travel in
 * their own replies, so the share link stays short: the owner's public key is
 * a compressed P-256 point, 44 characters. */
export type CalendarIdentity = { name: string; style: DoorStyle; code: string; pkey?: string };

export function identityOf(calendar: { name: string; style: DoorStyle; owner?: Owner }): CalendarIdentity {
  const name = calendar.name.trim().slice(0, NAME_LIMIT);
  const identity: CalendarIdentity = { name, style: calendar.style, code: calendarCode(name, calendar.style) };
  if (calendar.owner?.publicKey) identity.pkey = calendar.owner.publicKey;
  return identity;
}

export function encodeIdentity(identity: CalendarIdentity): string {
  const raw: Record<string, string> = { n: identity.name, s: identity.style, k: identity.code };
  if (identity.pkey) raw.p = identity.pkey;
  return toBase64Url(JSON.stringify(raw));
}

export function decodeIdentity(payload: string): CalendarIdentity | null {
  const text = fromBase64Url(payload);
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as { n?: unknown; s?: unknown; k?: unknown; p?: unknown };
    if (typeof raw.n !== "string" || !raw.n.trim() || typeof raw.s !== "string" || typeof raw.k !== "string") return null;
    const identity: CalendarIdentity = {
      name: raw.n.trim().slice(0, NAME_LIMIT),
      style: normalizeStyle(raw.s),
      code: raw.k.slice(0, 10),
    };
    if (typeof raw.p === "string" && raw.p.length === 44) identity.pkey = raw.p;
    return identity;
  } catch {
    return null;
  }
}

/** The link a calendar's owner sends to the group chat. */
export function shareUrl(origin: string, identity: CalendarIdentity): string {
  return `${origin.replace(/\/$/, "")}/#c=${encodeIdentity(identity)}`;
}

/** The link a friend sends back after sealing a door. It carries the sealed
 * note (ciphertext) and nothing a reader could open on its own. */
export function replyUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/#r=${token}`;
}

/** December date of one door, written the way the page writes dates. */
export function doorLabel(door: number): string {
  return `December ${door}`;
}

/** A door opens on or after its December date; earlier in the year every
 * door is still shut, and in January or later every door has passed. */
export function doorIsOpen(door: number, now: Date = new Date()): boolean {
  const month = now.getMonth() + 1;
  if (month === 12) return now.getDate() >= door;
  return month > 12 || month === 1;
}

export type CalendarFile = {
  app: "friends-advent-calendar";
  version: 2;
  name: string;
  style: DoorStyle;
  code: string;
  savedAt: string;
  owner?: { publicKey: string; privateKey?: JsonWebKey };
  doors: Record<string, DoorNote>;
};

/** The file the owner downloads and reopens offline. It carries the calendar,
 * every note that has come in, and the owner's private key, which is the only
 * way back into a sealed reply. */
export function calendarFile(calendar: Calendar, now: Date = new Date()): string {
  const doors: Record<string, DoorNote> = {};
  for (let door = 1; door <= DOOR_COUNT; door += 1) {
    const entry = calendar.doors[door];
    if (entry && entry.note.trim()) {
      doors[String(door)] = {
        note: entry.note.trim().slice(0, NOTE_LIMIT),
        sticker: entry.sticker,
        sealedAt: entry.sealedAt ?? now.toISOString(),
        ...(entry.from ? { from: entry.from } : {}),
      };
    }
  }
  const file: CalendarFile = {
    app: "friends-advent-calendar",
    version: 2,
    name: calendar.name.trim().slice(0, NAME_LIMIT),
    style: calendar.style,
    code: calendar.code,
    savedAt: now.toISOString(),
    doors,
  };
  if (calendar.owner?.publicKey) {
    file.owner = {
      publicKey: calendar.owner.publicKey,
      ...(calendar.owner.privateKey ? { privateKey: calendar.owner.privateKey } : {}),
    };
  }
  return JSON.stringify(file, null, 2);
}

export function calendarFileName(code: string): string {
  return `friends-advent-calendar-${code.toLowerCase()}.json`;
}

function readOwner(value: unknown): Owner | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as { publicKey?: unknown; privateKey?: unknown };
  if (typeof raw.publicKey !== "string" || raw.publicKey.length !== 44) return undefined;
  const owner: Owner = { publicKey: raw.publicKey };
  if (raw.privateKey && typeof raw.privateKey === "object") owner.privateKey = raw.privateKey as JsonWebKey;
  return owner;
}

/** A saved file read back. Anything that is not one of this site's saved
 * calendars comes back null, so the page can say so rather than guess. */
export function parseCalendarFile(text: string): Calendar | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const file = raw as Partial<CalendarFile>;
  // A file this site wrote carries its app name; a hand-kept calendar that holds
  // only a name and its doors still opens, on the default style.
  if (typeof file.app === "string" && file.app !== "friends-advent-calendar") return null;
  if (typeof file.name !== "string" || !file.name.trim()) return null;
  const name = file.name.trim().slice(0, NAME_LIMIT);
  const style = normalizeStyle(file.style);
  const code =
    typeof file.code === "string" && file.code.length >= 6
      ? file.code.slice(0, 10)
      : calendarCode(name, style);
  const doors: Record<number, DoorNote> = {};
  const stored = (file.doors ?? {}) as unknown;
  const entries: Array<[string, unknown]> = Array.isArray(stored)
    ? stored.map((value, index) => [String(index + 1), value])
    : Object.entries(stored as Record<string, unknown>);
  for (const [key, value] of entries) {
    const door = Number(key);
    if (!Number.isInteger(door) || door < 1 || door > DOOR_COUNT) continue;
    if (!value || typeof value !== "object") continue;
    const entry = value as Partial<DoorNote>;
    if (typeof entry.note !== "string" || !entry.note.trim()) continue;
    doors[door] = {
      note: entry.note.slice(0, NOTE_LIMIT),
      sticker: stickerFrom(entry.sticker),
      sealedAt: typeof entry.sealedAt === "string" ? entry.sealedAt : undefined,
      ...(typeof entry.from === "string" && entry.from.trim() ? { from: entry.from.trim().slice(0, NAME_LIMIT) } : {}),
    };
  }
  const calendar: Calendar = { name, style, code, doors };
  const owner = readOwner(file.owner);
  if (owner) calendar.owner = owner;
  return calendar;
}

/** Three openers for each door, so a friend who freezes has somewhere to
 * start. They are questions about the day, not filler: the writer answers
 * one in their own words and the note is theirs. */
export const DOOR_PROMPTS: string[][] = [
  ["What do you hope December brings them?", "One thing they did this year that you still think about.", "A small thing you would do together if you lived closer."],
  ["What is their best quality in a group chat?", "Something they always bring to a table.", "A song or a smell that reminds you of them."],
  ["What would you say if you met for coffee today?", "One thing you are grateful they said, ever.", "What you wish for their year ahead."],
  ["A memory of the two of you in winter.", "What they taught you without meaning to.", "The first thing you would show them in your town."],
  ["What did they get right this year?", "A sentence you would put on their fridge.", "Something small you noticed and never mentioned."],
  ["What makes them easy to be around?", "A plan you would make for next summer.", "The kindest thing you saw them do."],
  ["What would they find funny right now?", "One thing you miss about them.", "A promise you can actually keep this year."],
  ["What do you want them to know before the year ends?", "A thing they once said that stayed with you.", "What a good morning looks like, for them."],
  ["What is their most useful skill?", "The last time you thought of them unexpectedly.", "Something you would lend them without asking why."],
  ["Where would you meet if distance were nothing?", "One thing you are glad they did not give up on.", "What you hope is easier for them next year."],
  ["A place they would love, and why.", "What they are better at than they think.", "The smallest thing that would make their week."],
  ["What do you remember about the first time you met?", "One thing you would cook for them.", "A habit of theirs you have quietly adopted."],
  ["What have they forgiven you for?", "Something they do that nobody thanks them for.", "What you would say if you only had one line."],
  ["The best thing they ever recommended.", "What you see for them in five years.", "A sound that means them to you."],
  ["What did you two laugh about that nobody else would get?", "One thing they should stop apologising for.", "A small adventure you still owe them."],
  ["What would you put in a parcel for them?", "A thing they always notice before anyone else.", "What you hope they finally do this year."],
  ["What is their best unsent message?", "A memory only the two of you share.", "Something you would say to their younger self."],
  ["What do they always make time for?", "The moment you knew you would be friends.", "What you would ask them if you had an hour."],
  ["What does home mean when you say it to them?", "One word you would use for this year of theirs.", "A thing you are looking forward to together."],
  ["What would you hand them through the door today?", "A piece of advice they actually took.", "What you noticed about them last time you met."],
  ["What do they do that makes a room easier?", "Something you never thanked them for.", "The next thing you want to do together."],
  ["What are they secretly good at?", "A winter evening you would plan for them.", "What you hope they are proud of by spring."],
  ["What would you want them to read on a hard morning?", "The thing that makes them recognisable anywhere.", "A reason this year was better because of them."],
  ["What are you glad survived the year?", "One sentence about the morning of December 24.", "What you would say at the door if you were there."],
];

export function doorPrompts(door: number): string[] {
  const index = Math.min(Math.max(door, 1), DOOR_COUNT) - 1;
  return DOOR_PROMPTS[index] ?? DOOR_PROMPTS[0]!;
}


// 24 doors split between a group of friends: the leftovers go one each to the
// first friends, so nobody is short and every door has an owner.
export function sharesFor(groupSize: number): number[] {
  const size = Math.max(1, Math.min(DOOR_COUNT, Math.floor(groupSize)));
  const base = Math.floor(DOOR_COUNT / size);
  const extra = DOOR_COUNT - base * size;
  return Array.from({ length: size }, (_, index) => base + (index < extra ? 1 : 0));
}
