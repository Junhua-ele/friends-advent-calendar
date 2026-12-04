"use client";

// The home tool: one calendar and the four things a visitor does with it —
// build 24 doors, seal a note behind one, send its sealed reply link, and open
// a saved calendar on its dates. One frame holds the whole loop: the start on
// the left, the doors with their share link and saved file in the middle, the
// seal form and the note helper on the right.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  DOOR_COUNT,
  DOOR_STYLES,
  NAME_LIMIT,
  NOTE_LIMIT,
  STICKERS,
  calendarCode,
  calendarFile,
  calendarFileName,
  doorIsOpen,
  doorLabel,
  identityOf,
  normalizeStyle,
  isSticker,
  parseCalendarFile,
  replyUrl,
  shareUrl,
  sharesFor,
  type Calendar,
  type DoorStyle,
  type Sticker,
} from "../../lib/advent";
import { composeNoteFromSentences, wordCount } from "../../lib/note-writer";
import { ExampleCredit } from "./ExampleCredit";
import { generateOwnerKeys, sealReply as sealToOwner, unsealReply } from "../../lib/seal";
import { trackExport, trackTaskComplete, trackTaskStart } from "../../lib/analytics-events";
import { trackFirstPaidUse } from "../../lib/events";

type Strings = Record<string, string>;
type Owner = NonNullable<Calendar["owner"]>;
type SealProblem = "" | "door" | "empty" | "long" | "seal";

const STORAGE_KEY = "friends-advent-calendar";

const STYLE_TEXT: Record<DoorStyle, string> = {
  "paper-star": "Paper star",
  "frosted-window": "Frosted window",
  "warm-light": "Warm light",
};

const STICKER_TEXT: Record<Sticker, string> = {
  "paper-star": "Paper star",
  "snowflake": "Snowflake",
  "coffee-cup": "Coffee cup",
  "mitten": "Mitten",
  "candle": "Candle",
  "bell": "Bell",
};

const SEAL_MESSAGE: Record<SealProblem, string> = {
  "": "",
  door: "Pick a door between 1 and 24",
  empty: "Write a note before you seal the door",
  long: `A note can be ${NOTE_LIMIT} characters at most`,
  seal: "This browser could not seal the note. Try again.",
};

const EXAMPLE = {
  name: "The Harper Street lot",
  style: "paper-star" as DoorStyle,
  sentences: "We met at the climbing gym in 2019 and you still hold my rope.",
  door: "7",
  sticker: "star" as Sticker,
  note: "You held the rope the day I fell, so door 7 is yours. Coffee at nine, before the market opens.",
};

function readStored(): Calendar | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return readCalendarText(raw);
  } catch {
    return null;
  }
}

function writeStored(calendar: Calendar | null): void {
  try {
    if (!calendar) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, calendarFile(calendar));
  } catch {
    /* A full or blocked storage changes nothing on screen. */
  }
}

/** A calendar file this site saved, including the small first-year {name, doors}. */
function readCalendarText(text: string): Calendar | null {
  const parsed = parseCalendarFile(text);
  if (parsed) return parsed;
  try {
    const raw = JSON.parse(text) as { name?: unknown; style?: unknown; doors?: unknown };
    if (!raw || typeof raw.name !== "string" || !raw.name.trim()) return null;
    const style: DoorStyle = normalizeStyle(raw.style);
    const doors: Calendar["doors"] = {};
    if (Array.isArray(raw.doors)) {
      raw.doors.forEach((item, index) => {
        const entry = item as { note?: unknown; sticker?: unknown } | null;
        if (entry && typeof entry.note === "string" && entry.note.trim()) {
          doors[String(index + 1)] = {
            note: entry.note.trim().slice(0, NOTE_LIMIT),
            sticker: isSticker(entry.sticker) ? entry.sticker : "star",
            sealedAt: new Date().toISOString(),
          };
        }
      });
    } else if (raw.doors && typeof raw.doors === "object") {
      Object.assign(doors, raw.doors as Calendar["doors"]);
    }
    const name = raw.name.trim().slice(0, NAME_LIMIT);
    return { name, style, code: calendarCode(name, style), doors };
  } catch {
    return null;
  }
}

export function AdventToolkit({ strings }: { strings?: Strings }) {
  const S = useCallback((key: string, fallback: string) => strings?.[key] || fallback, [strings]);

  const [origin, setOrigin] = useState("");
  const [today, setToday] = useState<Date | null>(null);
  const [name, setName] = useState("");
  const [style, setStyle] = useState<DoorStyle>("paper-star");
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [built, setBuilt] = useState(false);
  const [exampleUsed, setExampleUsed] = useState(false);
  const [nameError, setNameError] = useState("");
  const [keys, setKeys] = useState<Owner | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [copied, setCopied] = useState<"none" | "ok" | "fail">("none");
  const [fileName, setFileName] = useState("");
  const [openError, setOpenError] = useState("");
  const [pendingToken, setPendingToken] = useState("");
  const [replyNotice, setReplyNotice] = useState("");

  const [doorInput, setDoorInput] = useState("");
  const [note, setNote] = useState("");
  const [sticker, setSticker] = useState<Sticker>("paper-star");
  const [sealProblem, setSealProblem] = useState<SealProblem>("");
  const [replyLink, setReplyLink] = useState("");
  const [sealing, setSealing] = useState(false);

  const [sentences, setSentences] = useState("");
  const [helperNote, setHelperNote] = useState("");
  const [helperMessage, setHelperMessage] = useState("");
  const [helperBusy, setHelperBusy] = useState(false);
  const [helperFailed, setHelperFailed] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    setToday(new Date());
    const stored = readStored();
    if (stored) {
      setCalendar(stored);
      setName(stored.name);
      setStyle(stored.style);
      setBuilt(true);
    }
    const hash = window.location.hash.replace(/^#/, "");
    const token = new URLSearchParams(hash).get("r");
    if (!token) return;
    const priv = stored?.owner?.privateKey;
    if (!priv) {
      setPendingToken(token);
      setReplyNotice(
        "This note is sealed to the calendar's owner. Open the calendar file you saved and it appears behind its door.",
      );
      return;
    }
    void unsealReply(priv, token).then((fields) => {
      if (!fields) {
        setReplyNotice("This reply was not sealed to the calendar on this device.");
        return;
      }
      setReplyNotice("");
      setSelected(fields.door);
      setCalendar((previous) => {
        const base: Calendar =
          previous ?? stored ?? { name: "Your calendar", style: "paper", code: fields.code, doors: {} };
        return {
          ...base,
          doors: {
            ...base.doors,
            [String(fields.door)]: {
              note: fields.note,
              sticker: isSticker(fields.sticker) ? fields.sticker : "star",
              sealedAt: new Date().toISOString(),
              ...(fields.from ? { from: fields.from } : {}),
            },
          },
        };
      });
    });
  }, []);

  useEffect(() => {
    void generateOwnerKeys()
      .then((pair) => setKeys(pair))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void fetch("/api/tools/note-prompt/status", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { connected?: boolean } | null) => {
        if (data && typeof data.connected === "boolean") setConnected(data.connected);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (calendar && built) writeStored(calendar);
  }, [calendar, built]);

  const identity = calendar ? identityOf(calendar) : null;
  const share = useMemo(() => (identity && origin ? shareUrl(origin, identity) : ""), [identity, origin]);
  const door = Number(doorInput);
  const doorSafe = Number.isInteger(door) && door >= 1 && door <= DOOR_COUNT;
  const now = today ?? new Date();
  const selectedNote = selected != null ? calendar?.doors[String(selected)] : undefined;
  const selectedOpen = selected != null && doorIsOpen(selected, now);

  const ownerOf = useCallback(async (): Promise<Owner | null> => {
    if (calendar?.owner?.publicKey && calendar.owner.privateKey) return calendar.owner;
    if (keys) return keys;
    try {
      const pair = await generateOwnerKeys();
      setKeys(pair);
      return pair;
    } catch {
      return null;
    }
  }, [calendar, keys]);

  const build = useCallback(
    async (givenName?: string, givenStyle?: DoorStyle) => {
      const trimmed = (givenName ?? name).trim();
      const chosen = givenStyle ?? style;
      if (!trimmed) {
        setNameError("Add a name for your calendar");
        return;
      }
      setNameError("");
      trackTaskStart();
      const owner = await ownerOf();
      const code = calendarCode(trimmed, chosen);
      const doors = calendar && calendar.code === code ? calendar.doors : {};
      const next: Calendar = {
        name: trimmed.slice(0, NAME_LIMIT),
        style: chosen,
        code,
        doors,
        ...(owner ? { owner } : {}),
      };
      setCalendar(next);
      setBuilt(true);
      writeStored(next);
      trackTaskComplete();
    },
    [calendar, name, ownerOf, style],
  );

  const useExample = useCallback(() => {
    setExampleUsed(true);
    setName(EXAMPLE.name);
    setStyle(EXAMPLE.style);
    setSentences(EXAMPLE.sentences);
    setDoorInput(EXAMPLE.door);
    setSticker(EXAMPLE.sticker);
    setNote(EXAMPLE.note);
    setHelperNote("");
    setHelperMessage("");
    setHelperFailed(false);
    setNameError("");
    void build(EXAMPLE.name, EXAMPLE.style);
  }, [build]);

  const useNoteExample = useCallback(() => {
    setDoorInput(EXAMPLE.door);
    setSticker(EXAMPLE.sticker);
    setNote(EXAMPLE.note);
    setSealProblem("");
    setReplyLink("");
    if (!built) {
      setName(EXAMPLE.name);
      setStyle(EXAMPLE.style);
      setNameError("");
      void build(EXAMPLE.name, EXAMPLE.style);
    }
  }, [build, built]);

  const useSplitExample = useCallback(() => {
    setGroupSize("4");
    setDeckExtra("riddle");
    setDeckText("What has keys but opens no locks? A piano.");
  }, []);

  const copy = useCallback(async () => {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    window.setTimeout(() => setCopied("none"), 2600);
  }, [share]);

  const save = useCallback(async () => {
    let source: Calendar =
      calendar ??
      (() => {
        const label = name.trim() || "Your calendar";
        return { name: label, style, code: calendarCode(label, style), doors: {} };
      })();
    /* A saved file has to be a file that works: it carries the owner key pair,
       so a friend's sealed reply opens it. Without one, saving would hand the
       visitor a file no reply link can use. */
    if (!source.owner?.publicKey || !source.owner.privateKey) {
      const owner = await ownerOf();
      if (owner) source = { ...source, owner };
    }
    if (source !== calendar) {
      setCalendar(source);
      setName(source.name);
      setBuilt(true);
      writeStored(source);
    }
    const blob = new Blob([calendarFile(source)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = calendarFileName(source.code);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    trackExport();
  }, [calendar, name, ownerOf, style]);

  const onFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      setOpenError("");
      setFileName(file.name);
      let text = "";
      try {
        text = await file.text();
      } catch {
        setOpenError("That file could not be read. Choose the .json file this site saved.");
        return;
      }
      const parsed = readCalendarText(text);
      if (!parsed) {
        setOpenError("That is not a calendar file from this site. Choose the .json file it saved.");
        return;
      }
      setCalendar(parsed);
      setName(parsed.name);
      setStyle(parsed.style);
      setBuilt(true);
      setSelected(null);
      setReplyLink("");
      writeStored(parsed);
      const priv = parsed.owner?.privateKey;
      if (!priv || !pendingToken) return;
      const fields = await unsealReply(priv, pendingToken);
      if (!fields) return;
      setPendingToken("");
      setReplyNotice("");
      setSelected(fields.door);
      setCalendar((previous) => {
        const base = previous ?? parsed;
        return {
          ...base,
          doors: {
            ...base.doors,
            [String(fields.door)]: {
              note: fields.note,
              sticker: isSticker(fields.sticker) ? fields.sticker : "star",
              sealedAt: new Date().toISOString(),
              ...(fields.from ? { from: fields.from } : {}),
            },
          },
        };
      });
    },
    [pendingToken],
  );

  const seal = useCallback(
    async (event?: FormEvent) => {
      event?.preventDefault();
      const target = Number(doorInput);
      if (!Number.isInteger(target) || target < 1 || target > DOOR_COUNT) {
        setReplyLink("");
        setSealProblem("door");
        return;
      }
      const text = note.trim();
      if (!text) {
        setReplyLink("");
        setSealProblem("empty");
        return;
      }
      if (text.length > NOTE_LIMIT) {
        setReplyLink("");
        setSealProblem("long");
        return;
      }
      setSealProblem("");
      setSealing(true);
      const owner = await ownerOf();
      if (!owner) {
        setSealing(false);
        setSealProblem("seal");
        return;
      }
      const label = (calendar?.name ?? name.trim()) || "Your calendar";
      const code = calendar?.code ?? calendarCode(label, style);
      try {
        const token = await sealToOwner(owner.publicKey, { door: target, code, note: text, sticker });
        setReplyLink(origin ? replyUrl(origin, token) : token);
      } catch {
        setSealing(false);
        setSealProblem("seal");
        return;
      }
      setCalendar((previous) => {
        const base: Calendar = previous ?? { name: label, style, code, doors: {}, owner };
        return {
          ...base,
          owner: base.owner ?? owner,
          doors: {
            ...base.doors,
            [String(target)]: { note: text, sticker, sealedAt: new Date().toISOString() },
          },
        };
      });
      setSelected(target);
      setSealing(false);
    },
    [calendar, doorInput, name, note, origin, ownerOf, sticker, style],
  );

  const [groupSize, setGroupSize] = useState("");
  const [deckExtra, setDeckExtra] = useState("none");
  const [deckText, setDeckText] = useState("");
  const [openToday, setOpenToday] = useState("");
  const [openDoorNumber, setOpenDoorNumber] = useState("12");

  const runHelper = useCallback(
    async (event?: FormEvent) => {
      event?.preventDefault();
      const text = sentences.trim();
      if (wordCount(text) < 6) {
        setHelperNote("");
        setHelperFailed(true);
        setHelperMessage("Add the sentences for the note first — the helper works from your own words.");
        return;
      }
      setHelperBusy(true);
      setHelperFailed(false);
      setHelperMessage("");
      setHelperNote("");
      let written = "";
      let notice = "";
      if (connected !== false) {
        try {
          const res = await fetch("/api/tools/note-prompt", {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({ sentences: text }),
          });
          if (res.ok) {
            const data = (await res.json()) as { note?: unknown };
            if (typeof data.note === "string" && data.note.trim()) {
              written = data.note.trim().slice(0, NOTE_LIMIT);
              trackFirstPaidUse();
            }
          }
        } catch {
          written = "";
        }
      }
      if (!written) {
        written = composeNoteFromSentences(text);
        notice = "Written on this device from your own words — the model helper is not connected yet.";
      }
      setHelperNote(written);
      setHelperMessage(notice);
      setHelperBusy(false);
    },
    [connected, sentences],
  );

  const groupNumber = Number(groupSize);
  const splitProblem =
    !groupSize || (Number.isInteger(groupNumber) && groupNumber >= 1 && groupNumber <= DOOR_COUNT)
      ? ""
      : "A group is between 1 and 24 friends — the calendar has 24 doors.";
  const splitShares = groupSize && !splitProblem ? sharesFor(groupNumber) : null;
  const splitRows: { friend: number; doors: number[] }[] = [];
  if (splitShares) {
    let next = 1;
    splitShares.forEach((share, index) => {
      splitRows.push({ friend: index + 1, doors: Array.from({ length: share }, (_, k) => next + k) });
      next += share;
    });
  }
  const openNumber = Number(openDoorNumber);
  let openLine = "";
  if (openToday && Number.isInteger(openNumber) && openNumber >= 1 && openNumber <= DOOR_COUNT) {
    const [, month, day] = openToday.split("-").map(Number);
    if (month === 12 && day === openNumber) openLine = `Door ${openNumber} opens today.`;
    else if (month > 12 || (month === 12 && day > openNumber)) openLine = `Door ${openNumber} is open.`;
    else openLine = `Door ${openNumber}: sealed until Dec ${openNumber}.`;
  }

  return (
    <section className="fab" data-built={built ? "true" : "false"} aria-label="Friends Advent Calendar">
      <div className="fab__grid">
        {/* The start: a name, a style, one Build control. */}
        <div className="fab__col fab__col--start">
          <div
            className="capability fab__start"
            data-capability="calendar-builder"
            data-operation="tool-spec"
            data-state={nameError ? "error" : built ? "success" : "idle"}
          >
            <div className="field-group">
              <label className="field-label" htmlFor="calendar-name">
                {S("nameLabel", "Your name")}
              </label>
              <input
                id="calendar-name"
                name="name"
                data-tool-input="name"
                className="field"
                type="text"
                autoComplete="off"
                placeholder="Your name or your group's"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (nameError) setNameError("");
                }}
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="door-style">
                {S("styleLabel", "Door style")}
              </label>
              <div className="select-wrap">
                <select
                  id="door-style"
                  name="door-style"
                  data-tool-input="door-style"
                  className="field field--select"
                  value={style}
                  onChange={(event) => setStyle(event.target.value as DoorStyle)}
                >
                  {DOOR_STYLES.map((value) => (
                    <option key={value} value={value}>
                      {STYLE_TEXT[value]}
                    </option>
                  ))}
                </select>
                <span className="select-arrow" aria-hidden="true">
                  ▾
                </span>
              </div>
            </div>
            <button type="button" className="btn btn-primary fab__build build" data-jtbd-action="build" onClick={() => void build()}>
              {S("buildAction", "Build my 24 doors")}
            </button>
            <button type="button" className="link-quiet fab__example" data-shipsite-example="calendar-builder" onClick={useExample}>
              {S("exampleLabel", "Use an example")}
            </button>
            {exampleUsed ? <ExampleCredit sample="calendar" /> : null}
            <p className="field-error" role="alert" data-tool-error>
              {nameError}
            </p>
            <div className="capability-output fab__summary" data-tool-output>
              {built && calendar ? (
                <p>
                  {calendar.name} · {DOOR_COUNT} doors, Dec 1 – Dec 24 · {STYLE_TEXT[calendar.style]} · Short code {calendar.code} · Share link ready
                </p>
              ) : null}
            </div>
            {replyNotice ? <p className="field-hint fab__reply-notice">{replyNotice}</p> : null}
          </div>
        </div>

        {/* The doors: the result, its share link, its file and the save control. */}
        <div className="fab__col fab__col--wall">
          <div
            className="capability wall"
            data-capability="open-door"
            data-operation="tool-spec"
            data-state={openLine ? "success" : openError ? "error" : selected != null ? "success" : "idle"}
          >
            <div className="wall__body" data-tool-output>
              <div className="open-when">
                <div className="field-group">
                  <label className="field-label" htmlFor="open-today">
                    {S("openTodayLabel", "Read the doors as if today were")}
                  </label>
                  <input
                    id="open-today"
                    name="today"
                    data-tool-input="today"
                    className="field"
                    type="date"
                    value={openToday}
                    onChange={(event) => setOpenToday(event.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="open-door-number">
                    {S("openDoorLabel", "Which door")}
                  </label>
                  <input
                    id="open-door-number"
                    name="door-number"
                    data-tool-input="door-number"
                    className="field"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={DOOR_COUNT}
                    value={openDoorNumber}
                    onChange={(event) => setOpenDoorNumber(event.target.value)}
                  />
                </div>
                <p className="open-when__out" role="status" data-open-line>
                  {openLine}
                </p>
              </div>
              <div className="wall__head">
                <p className="wall__name">{calendar ? calendar.name : "Your 24 doors"}</p>
                <p className="wall__meta">{built ? "December 1–24" : "Not built yet"}</p>
                <label className="file-btn wall__open">
                  <input
                    id="open-file"
                    className="file-input"
                    type="file"
                    data-tool-input="calendar"
                    accept="application/json,.json"
                    onChange={(event) => void onFileChange(event)}
                  />
                  {fileName || "Open a calendar you saved"}
                </label>
                <button
                  type="button"
                  className="link-quiet wall__example"
                  data-shipsite-example="open-door"
                  onClick={useExample}
                >
                  {S("doorExampleLabel", "Use an example calendar")}
                </button>
              </div>
              {exampleUsed ? <ExampleCredit sample="openedCalendar" /> : null}
              {openError ? (
                <p className="field-error" role="alert">
                  {openError}
                </p>
              ) : null}
              {built ? (
                <>
              <div className="doors" role="group" aria-label="The 24 doors">
                {Array.from({ length: DOOR_COUNT }, (_, index) => index + 1).map((n) => {
                  const entry = calendar?.doors[String(n)];
                  const open = doorIsOpen(n, now);
                  return (
                    <button
                      key={n}
                      type="button"
                      className={
                        `door${open ? " door--open" : ""}${entry ? " door--filled" : ""}` +
                        `${selected === n ? " door--selected" : ""}`
                      }
                      data-door={n}
                      aria-pressed={selected === n}
                      aria-label={`Door ${n}, ${doorLabel(n)}${entry ? ", has a note" : ""}${open ? "" : ", sealed"}`}
                      onClick={() => {
                        setSelected(n);
                        setOpenError("");
                      }}
                    >
                      <span className="door__num">{n}</span>
                      {entry ? <span className="door__sticker">{STICKER_TEXT[entry.sticker]}</span> : null}
                    </button>
                  );
                })}
              </div>
              <div className="door-panel" data-door-panel>
                {selected == null ? (
                  <p className="door-panel__hint">
                    Pick a door to see what is behind it. {doorLabel(1)} is the first.
                  </p>
                ) : (
                  <>
                    <p className="door-panel__title">{doorLabel(selected)}</p>
                    {selectedOpen ? (
                      selectedNote ? (
                        <>
                          <p className="door-panel__sticker">{STICKER_TEXT[selectedNote.sticker]}</p>
                          <p className="door-panel__note">{selectedNote.note}</p>
                          {selectedNote.from ? <p className="door-panel__from">From {selectedNote.from}</p> : null}
                        </>
                      ) : (
                        <p className="door-panel__note">Nothing behind this door yet. Write one in the seal form.</p>
                      )
                    ) : (
                      <p className="door-panel__note">
                        {selectedNote ? "A note is waiting here" : "Nothing here yet"} — sealed until{" "}
                        {doorLabel(selected)}.
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="share">
                <div className="share__fields">
                  <div className="field-group share__link">
                    <label className="field-label" htmlFor="share-link">
                      Share link
                    </label>
                    <input
                      id="share-link"
                      className="field field--share"
                      type="text"
                      readOnly
                      value={share}
                      placeholder="Build the calendar first"
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </div>
                  <div className="field-group share__code">
                    <label className="field-label" htmlFor="share-code">
                      Short code
                    </label>
                    <input
                      id="share-code"
                      className="field field--code"
                      type="text"
                      readOnly
                      value={calendar?.code ?? ""}
                      placeholder="—"
                      onFocus={(event) => event.currentTarget.select()}
                    />
                  </div>
                </div>
                <div className="share__actions">
                  <button type="button" className="btn btn-quiet" onClick={() => void copy()}>
                    {copied === "ok" ? "Link copied" : copied === "fail" ? "Select the link to copy" : "Copy link"}
                  </button>
                  <button type="button" className="btn btn-quiet share__save" data-tool-primary="open-door" data-jtbd-action="save" onClick={save}>
                    Save the calendar file
                  </button>
                </div>
              </div>
                </>
              ) : (
                <>
                  <div className="fab__preview" aria-hidden="true">
                    {Array.from({ length: DOOR_COUNT }, (_, index) => (
                      <span className="fab__preview-door" key={index + 1}>
                        {index + 1}
                      </span>
                    ))}
                  </div>
                  <p className="fab__preview-note">
                    Your wall fills in as soon as you build it.
                  </p>
                  <div className="share__actions share__actions--empty">
                    <button
                      type="button"
                      className="btn btn-quiet share__save"
                      data-tool-primary="open-door"
                      data-jtbd-action="save"
                      onClick={save}
                    >
                      Save the calendar file
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* How the 24 doors divide between the friends, and the deck extra. */}
        <div className="fab__col fab__col--split">
          <div
            className="capability split"
            data-capability="door-split"
            data-operation="tool-spec"
            data-state={splitProblem ? "error" : splitShares ? "success" : "idle"}
          >
            <p className="fab__col-title">{S("splitTitle", "Divide the 24 doors")}</p>
            <div className="seal__row">
              <div className="field-group seal__door">
                <label className="field-label" htmlFor="group-size">
                  {S("groupSizeLabel", "Friends in the group")}
                </label>
                <input
                  id="group-size"
                  name="group-size"
                  data-tool-input="group-size"
                  className="field"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={DOOR_COUNT}
                  placeholder="1 to 24"
                  value={groupSize}
                  onChange={(event) => setGroupSize(event.target.value)}
                />
              </div>
              <div className="field-group seal__sticker">
                <label className="field-label" htmlFor="deck-extra">
                  {S("deckExtraLabel", "Free deck extra")}
                </label>
                <div className="select-wrap">
                  <select
                    id="deck-extra"
                    name="deck-extra"
                    data-tool-input="deck-extra"
                    className="field field--select"
                    value={deckExtra}
                    onChange={(event) => setDeckExtra(event.target.value)}
                  >
                    <option value="none">{S("deckNone", "None")}</option>
                    <option value="riddle">{S("deckRiddle", "Riddle")}</option>
                    <option value="dare">{S("deckDare", "Dare")}</option>
                    <option value="coupon">{S("deckCoupon", "Coupon")}</option>
                  </select>
                  <span className="select-arrow" aria-hidden="true">
                    ▾
                  </span>
                </div>
              </div>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="deck-text">
                {S("deckTextLabel", "Your riddle, dare or coupon")}
              </label>
              <input
                id="deck-text"
                name="deck-text"
                data-tool-input="deck-text"
                className="field"
                type="text"
                autoComplete="off"
                placeholder={S("deckTextPlaceholder", "One coffee on me, any Saturday")}
                value={deckText}
                onChange={(event) => setDeckText(event.target.value)}
              />
            </div>
            <button type="button" className="btn btn-quiet split__btn" data-jtbd-action="split">
              {S("splitAction", "Divide the doors")}
            </button>
            <button type="button" className="link-quiet split__example" data-shipsite-example="door-split" onClick={useSplitExample}>
              {S("splitExampleLabel", "Use an example split")}
            </button>
            <ExampleCredit sample="split" />
            <div className="capability-output split__out" data-tool-output>
              {splitProblem ? (
                <p className="field-error" role="alert">
                  {splitProblem}
                </p>
              ) : null}
              {splitShares ? (
                <>
                  <p className="split__shares">
                    {splitShares.join(", ")} — 24 doors
                  </p>
                  <ul className="split__rows">
                    {splitRows.map((row) => (
                      <li key={row.friend}>
                        {S("friendRow", "Friend {n}").replace("{n}", String(row.friend))}: {row.doors.join(", ")}
                      </li>
                    ))}
                  </ul>
                  {deckExtra !== "none" ? (
                    <p className="split__deck">
                      {S(`deck${deckExtra[0].toUpperCase()}${deckExtra.slice(1)}`, "Extra")} behind every door{deckText.trim() ? `: ${deckText.trim()}` : "."}
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* The note: seal one behind a door, or write one from your own sentences. */}
        <div className="fab__col fab__col--seal">
          <form
            className="capability seal"
            data-capability="seal-note"
            data-operation="tool-spec"
            data-state={sealProblem ? "error" : replyLink ? "success" : "idle"}
            noValidate
            onSubmit={(event) => void seal(event)}
          >
            <p className="fab__col-title">{S("sealTitle", "Seal a note behind a door")}</p>
            <div className="seal__row">
              <div className="field-group seal__door">
                <label className="field-label" htmlFor="seal-door">
                  {S("doorInputLabel", "Which door")}
                </label>
                <input
                  id="seal-door"
                  name="door"
                  data-tool-input="door-number"
                  className="field"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={DOOR_COUNT}
                  placeholder="1 to 24"
                  value={doorInput}
                  onChange={(event) => {
                    setDoorInput(event.target.value);
                    if (sealProblem) setSealProblem("");
                  }}
                />
              </div>
              <div className="field-group seal__sticker">
                <label className="field-label" htmlFor="seal-sticker">
                  {S("stickerLabel", "One sticker")}
                </label>
                <div className="select-wrap">
                  <select
                    id="seal-sticker"
                    name="sticker"
                    data-tool-input="sticker"
                    className="field field--select"
                    value={sticker}
                    onChange={(event) => setSticker(event.target.value as Sticker)}
                  >
                    {STICKERS.map((value) => (
                      <option key={value} value={value}>
                        {STICKER_TEXT[value]}
                      </option>
                    ))}
                  </select>
                  <span className="select-arrow" aria-hidden="true">
                    ▾
                  </span>
                </div>
              </div>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="seal-note">
                {S("noteLabel", "Your note")}
              </label>
              <textarea
                id="seal-note"
                name="note"
                data-tool-input="note"
                className="field field--area"
                rows={3}
                maxLength={NOTE_LIMIT}
                placeholder="Up to 600 characters, sealed until its December date"
                value={note}
                onChange={(event) => {
                  setNote(event.target.value);
                  if (sealProblem) setSealProblem("");
                }}
              />
            </div>
            <button
              type="submit"
              className="btn btn-quiet seal__btn"
              data-jtbd-action="seal"
              aria-busy={sealing || undefined}
            >
              {sealing
                ? S("sealing", "Sealing…")
                : doorSafe
                  ? S("sealAction", "Seal door {door}").replace("{door}", String(door))
                  : S("sealActionIdle", "Seal the door")}
            </button>
            <button type="button" className="link-quiet seal__example" data-shipsite-example="seal-note" onClick={useNoteExample}>
              {S("sealExampleLabel", "Use an example note")}
            </button>
            <ExampleCredit sample="note" />
            <p className="field-error" role="alert" data-tool-error>
              {SEAL_MESSAGE[sealProblem]}
            </p>
            <div className="capability-output seal__out" data-tool-output>
              {replyLink ? (
                <>
                  <p className="seal__title">Door {door} is sealed with a {STICKER_TEXT[sticker]}</p>
                  <label className="field-label" htmlFor="reply-link">
                    {S("replyLabel", "Reply link to send your friend")}
                  </label>
                  <input
                    id="reply-link"
                    name="reply"
                    className="field field--share"
                    type="text"
                    readOnly
                    value={replyLink}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <p className="field-hint">
                    Only the calendar file you saved opens this note: the link carries it sealed, never the words.
                  </p>
                </>
              ) : null}
            </div>
          </form>

          <form
            className="capability helper"
            data-capability="note-prompt"
            data-operation="tool-spec"
            data-state={helperFailed ? "error" : helperNote ? "success" : "idle"}
            noValidate
            onSubmit={(event) => void runHelper(event)}
          >
            <p className="fab__col-title">{S("helperTitle", "Need a hand writing?")}</p>
            <div className="field-group">
              <label className="field-label" htmlFor="helper-sentences">
                {S("helperLabel", "The sentences you already wrote")}
              </label>
              <textarea
                id="helper-sentences"
                name="sentences"
                data-tool-input="draft-sentences"
                className="field field--area"
                rows={2}
                placeholder={S("helperPlaceholder", "One to three sentences, in your own words")}
                value={sentences}
                onChange={(event) => setSentences(event.target.value)}
              />
            </div>
            <button
              type="button"
              className="link-quiet helper__example"
              data-shipsite-example="note-prompt"
              onClick={() => {
                setSentences(
                  S(
                    "helperExample",
                    "You held the rope the day I fell. You always turn up with coffee before the market opens. You never make me explain myself twice."
                  )
                );
                setHelperFailed(false);
                setHelperMessage("");
              }}
            >
              {S("helperExampleLabel", "Use an example")}
            </button>
            <ExampleCredit sample="sentences" />
            <button type="submit" className="btn btn-quiet helper__btn" data-jtbd-action="write-note" aria-busy={helperBusy || undefined}>
              {helperBusy ? S("helperWorking", "Writing your note…") : S("helperAction", "Add the sentences")}
            </button>
            <div className="capability-output helper__out" data-tool-output>
              {helperNote ? (
                <>
                  <p className="helper__title">One note prompt</p>
                  <p className="helper__text">{helperNote}</p>
                  <button
                    type="button"
                    className="link-quiet"
                    onClick={() => {
                      setNote(helperNote);
                      setSealProblem("");
                    }}
                  >
                    {S("helperUse", "Use this note in the door")}
                  </button>
                </>
              ) : null}
              <p className="field-hint" role="status">
                {helperMessage}
              </p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}

export default AdventToolkit;
