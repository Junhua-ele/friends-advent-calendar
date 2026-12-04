"use client";

// The home tool: one calendar object on the page, and the four things a visitor
// does with it. The builder, the door a friend fills, the door the owner opens
// and the saved file all read and write the same calendar, so the door wall is
// the result of every one of them rather than a picture beside them.

import type { CSSProperties } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DOOR_COUNT,
  DOOR_STYLES,
  NAME_LIMIT,
  NOTE_LIMIT,
  STICKERS,
  calendarCode,
  calendarFile,
  calendarFileName,
  decodeIdentity,
  decodeReply,
  doorIsOpen,
  identityOf,
  parseCalendarFile,
  replyUrl,
  shareUrl,
  type Calendar,
  type DoorStyle,
  type Reply,
  type Sticker,
} from "../../lib/advent";
import { formatMessage } from "../../lib/ui-strings";

type Strings = Record<string, string>;

const STORAGE_KEY = "friends-advent-calendar.v1";

const STICKER_STRING: Record<Sticker, string> = {
  star: "stickerStar",
  heart: "stickerHeart",
  snow: "stickerSnow",
  candle: "stickerCandle",
  spruce: "stickerSpruce",
  mug: "stickerMug",
};

const STYLE_STRING: Record<DoorStyle, string> = {
  paper: "stylePaper",
  midnight: "styleMidnight",
  spruce: "styleSpruce",
};

/** One small sticker, drawn here rather than loaded: a shape on a door. */
function StickerGlyph({ kind }: { kind: Sticker }) {
  const common = { fill: "currentColor" } as const;
  return (
    <svg className="sticker" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {kind === "star" && (
        <path d="M12 2.4l2.9 6.1 6.7.9-4.9 4.7 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6-4.9-4.7 6.7-.9z" {...common} />
      )}
      {kind === "heart" && (
        <path d="M12 21s-7.6-4.7-9.3-9.1C1.4 8.2 3.6 4.6 7.1 4.6c2 0 3.6 1.1 4.9 2.9 1.3-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.6 4.4 7.3C19.6 16.3 12 21 12 21z" {...common} />
      )}
      {kind === "snow" && (
        <path d="M11 2h2v4.2l2.6-1.9 1.1 1.7L13 8.6v2.3l2-1.2 1.6-3.6 1.8.8-1.1 2.5 3.6-1 .5 1.9-3.6 1 2.4 1.5-1 1.7-3.2-1.9-2 1.2 2 1.2 3.2-1.9 1 1.7-2.4 1.5 3.6 1-.5 1.9-3.6-1 1.1 2.5-1.8.8-1.6-3.6-2-1.2v2.3l3.7 2.6-1.1 1.7L13 17.8V22h-2v-4.2l-2.6 1.9-1.1-1.7L11 15.4v-2.3l-2 1.2-1.6 3.6-1.8-.8 1.1-2.5-3.6 1-.5-1.9 3.6-1L3.8 11l1-1.7 3.2 1.9 2-1.2-2-1.2L4.8 10l-1-1.7L6.2 6.8l-3.6-1 .5-1.9 3.6 1L5.6 2.4l1.8-.8 1.6 3.6 2 1.2V4.1z" {...common} />
      )}
      {kind === "candle" && (
        <>
          <rect x="7" y="10" width="10" height="12" rx="1.4" {...common} />
          <path d="M12 2c1.6 2.2 2.6 3.9 2.6 5.2A2.6 2.6 0 0112 9.8a2.6 2.6 0 01-2.6-2.6C9.4 5.9 10.4 4.2 12 2z" {...common} />
        </>
      )}
      {kind === "spruce" && (
        <path d="M12 2l3.4 5h-2.1l3.6 5h-2.7l4.3 5.6H15V22h-2v-4.4H5.5L9.8 12H7.1l3.6-5H8.6z" {...common} />
      )}
      {kind === "mug" && (
        <>
          <path d="M3 7h13v9a4 4 0 01-4 4H7a4 4 0 01-4-4z" {...common} />
          <path d="M17.5 8H20a3 3 0 010 6h-2.5v-2H20a1 1 0 000-2h-2.5z" {...common} />
        </>
      )}
    </svg>
  );
}

function readStored(): Calendar | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return parseCalendarFile(raw);
  } catch {
    return null;
  }
}

async function writeStored(calendar: Calendar | null): Promise<void> {
  try {
    if (!calendar) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, calendarFile(calendar));
  } catch {
    /* A full or blocked storage changes nothing on screen. */
  }
}

export function AdventToolkit({ strings }: { strings: Strings }) {
  const [origin, setOrigin] = useState("");
  const [name, setName] = useState("");
  const [style, setStyle] = useState<DoorStyle>("paper");
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [built, setBuilt] = useState(false);
  const [building, setBuilding] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [copied, setCopied] = useState<"none" | "ok" | "fail">("none");
  const nameRef = useRef<HTMLInputElement>(null);

  const [doorInput, setDoorInput] = useState("");
  const [note, setNote] = useState("");
  const [sticker, setSticker] = useState<Sticker>("star");
  const [sealError, setSealError] = useState<"" | "door" | "empty" | "long">("");
  const [sealReply, setSealReply] = useState("");

  const [sentences, setSentences] = useState("");
  const [helperNote, setHelperNote] = useState("");
  const [helperBusy, setHelperBusy] = useState(false);
  const [helperMessage, setHelperMessage] = useState("");
  const [helperGate, setHelperGate] = useState(false);
  const [helperOut, setHelperOut] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [incoming, setIncoming] = useState<Reply | null>(null);

  const [fileName, setFileName] = useState("");
  const [openError, setOpenError] = useState("");
  const [today, setToday] = useState<Date | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
    setToday(new Date());
    const stored = readStored();
    const hash = window.location.hash.replace(/^#/, "");
    const params = new URLSearchParams(hash);
    const identityPayload = params.get("c");
    const replyPayload = params.get("r");
    if (identityPayload) {
      const identity = decodeIdentity(identityPayload);
      if (identity) {
        setCalendar({
          ...identity,
          doors: stored && stored.code === identity.code ? stored.doors : {},
        });
        setName(identity.name);
        setStyle(identity.style);
        setBuilt(true);
        return;
      }
    }
    if (replyPayload) {
      const reply = decodeReply(replyPayload);
      if (reply) {
        setIncoming(reply);
        const base: Calendar =
          stored ?? { name: "", style: "paper", code: reply.code, doors: {} };
        const next: Calendar = {
          ...base,
          doors: {
            ...base.doors,
            [reply.door]: {
              note: reply.note,
              sticker: reply.sticker,
              sealedAt: new Date().toISOString(),
              from: reply.from,
            },
          },
        };
        if (next.name) {
          setCalendar(next);
          setName(next.name);
          setStyle(next.style);
          setBuilt(true);
        } else {
          setCalendar(next);
        }
        setSelected(reply.door);
        return;
      }
    }
    if (stored) {
      setCalendar(stored);
      setName(stored.name);
      setStyle(stored.style);
      setBuilt(true);
    }
  }, []);

  useEffect(() => {
    void fetch("/api/tools/note-prompt/status", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { prompts_remaining?: number; signed_in?: boolean } | null) => {
        if (data && typeof data.prompts_remaining === "number") setBalance(data.prompts_remaining);
        if (data && typeof data.signed_in === "boolean") setSignedIn(data.signed_in);
        setHelperGate(!(data && data.signed_in === true));
      })
      .catch(() => undefined);
  }, []);

  const identity = calendar ? identityOf(calendar) : null;
  const share = useMemo(
    () => (identity && origin ? shareUrl(origin, identity) : ""),
    [identity, origin],
  );
  const door = Number(doorInput);
  const doorSafe = Number.isInteger(door) && door >= 1 && door <= DOOR_COUNT;

  const build = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(true);
      nameRef.current?.focus();
      return;
    }
    setNameError(false);
    setBuilding(true);
    const id = identityOf({ name: trimmed, style });
    const kept = calendar && calendar.code === id.code ? calendar.doors : {};
    const doors = incoming && incoming.code === id.code
      ? {
          ...kept,
          [incoming.door]: {
            note: incoming.note,
            sticker: incoming.sticker,
            sealedAt: new Date().toISOString(),
            from: incoming.from,
          },
        }
      : kept;
    setCalendar({ name: id.name, style: id.style, code: id.code, doors });
    setBuilt(true);
    if (incoming && incoming.code === id.code) {
      setSelected(incoming.door);
      setIncoming(null);
    }
    void writeStored({ name: id.name, style: id.style, code: id.code, doors });
    window.setTimeout(() => setBuilding(false), 480);
  }, [calendar, incoming, name, style]);

  useEffect(() => {
    if (calendar && built) void writeStored(calendar);
  }, [calendar, built]);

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

  const save = useCallback(() => {
    const source: Calendar = calendar ?? {
      name: strings.calendarUntitled,
      style,
      code: calendarCode(strings.calendarUntitled, style),
      doors: {},
    };
    const blob = new Blob([calendarFile(source)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = calendarFileName(source.code);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [calendar, style, strings.calendarUntitled]);

  const openSaved = useCallback(
    async (file: File) => {
      setOpenError("");
      setFileName(file.name);
      let text = "";
      try {
        text = await file.text();
      } catch {
        setOpenError(strings.errFile);
        return;
      }
      const parsed = parseCalendarFile(text);
      if (!parsed) {
        setOpenError(strings.errFile);
        return;
      }
      setCalendar(parsed);
      setName(parsed.name);
      setStyle(parsed.style);
      setBuilt(true);
      setSelected(null);
      setSealReply("");
    },
    [strings.errFile],
  );

  const seal = useCallback(() => {
    if (!doorSafe) {
      setSealError("door");
      return;
    }
    const text = note.trim();
    if (!text) {
      setSealError("empty");
      return;
    }
    if (text.length > NOTE_LIMIT) {
      setSealError("long");
      return;
    }
    setSealError("");
    const reply: Reply = {
      door,
      note: text,
      sticker,
      code: calendar?.code ?? calendarCode("", "paper"),
    };
    setSealReply(origin ? replyUrl(origin, reply) : "");
    setCalendar((previous) => {
      const base = previous ?? {
        name: name.trim() || strings.calendarUntitled,
        style,
        code: reply.code,
        doors: {},
      };
      return {
        ...base,
        doors: {
          ...base.doors,
          [door]: { note: text, sticker, sealedAt: new Date().toISOString() },
        },
      };
    });
    setSelected(door);
  }, [calendar?.code, door, doorSafe, name, note, origin, sticker, strings.calendarUntitled, style]);

  const runHelper = useCallback(async () => {
    if (sentences.trim().split(/\s+/).filter(Boolean).length < 6) {
      setHelperGate(true);
      setHelperMessage(strings.helperNotReady);
      setHelperOut(false);
      setHelperNote("");
      return;
    }
    if (signedIn === false) {
      setHelperGate(true);
      setHelperMessage(strings.helperNoPrompts);
      setHelperOut(false);
      setHelperNote("");
      return;
    }
    setHelperBusy(true);
    setHelperMessage("");
    setHelperOut(false);
    setHelperNote("");
    try {
      const res = await fetch("/api/tools/note-prompt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sentences }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        note?: string;
        prompts_remaining?: number;
        error?: string;
      };
      if (res.status === 503) setHelperMessage(strings.helperNotConnected);
      else if (res.status === 401) setHelperMessage(strings.helperNoPrompts);
      else if (res.status === 402) {
        setHelperGate(true);
        setHelperMessage(strings.helperOut);
        setHelperOut(true);
      } else if (!res.ok || !data.note) setHelperMessage(strings.helperFailed);
      else {
        setHelperGate(false);
        setHelperNote(data.note);
        if (typeof data.prompts_remaining === "number") {
          setBalance(data.prompts_remaining);
          setHelperMessage(
            formatMessage(strings.helperBalance, { count: data.prompts_remaining }),
          );
        }
      }
    } catch {
      setHelperGate(true);
      setHelperMessage(strings.helperFailed);
    } finally {
      setHelperBusy(false);
    }
  }, [sentences, signedIn, strings]);

  const selectedNote = selected !== null ? calendar?.doors[selected] : undefined;
  const selectedOpen = selected !== null && today !== null && doorIsOpen(selected, today);

  const doorList = Array.from({ length: DOOR_COUNT }, (_, index) => index + 1);
  return (
    <div className="toolkit" data-built={built ? "true" : "false"}>
      <div
        className="tk"
        data-capability="calendar-builder"
        data-operation="build"
        data-tool="calendar-builder"
       data-state={nameError ? "error" : built ? "success" : "idle"}>
        <div className="tk__grid">
          {/* The start: the calendar's name, its paper, and the one button. */}
          <div className="tk__start">
            {incoming ? (
              <div className="incoming" data-incoming-reply role="group" aria-label={strings.incomingLabel}>
                <p className="incoming__title">{formatMessage(strings.sealedIn, { door: incoming.door })}</p>
                <p className="incoming__note">{incoming.note}</p>
                {incoming.from ? (
                  <p className="incoming__from">{formatMessage(strings.incomingFrom, { name: incoming.from })}</p>
                ) : null}
                <p className="incoming__hint">
                  {built ? formatMessage(strings.incomingKept, { door: incoming.door }) : strings.incomingHint}
                </p>
              </div>
            ) : null}
            <div className="tk__fields">
            <div className="field-group">
              <label className="field-label" htmlFor="calendar-name">
                {strings.nameLabel}
              </label>
              <input
                id="calendar-name" data-tool-input="name"
                name="name"
                className="field"
                type="text"
                autoComplete="given-name"
                maxLength={NAME_LIMIT}
                placeholder={strings.namePlaceholder}
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (nameError) setNameError(false);
                }}
                ref={nameRef}
                aria-invalid={nameError || undefined}
                aria-describedby={nameError ? "calendar-name-error" : undefined}
              />
              <p className="field-error" id="calendar-name-error" role="alert">
                {nameError ? strings.buildMissingName : ""}
              </p>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="door-style">
                {strings.doorStyleLabel}
              </label>
              <div className="select-wrap">
                <select
                  id="door-style" data-tool-input="doorstyle"
                  name="doorstyle"
                  className="field field--select"
                  value={style}
                  onChange={(event) => setStyle(event.target.value as DoorStyle)}
                >
                  {DOOR_STYLES.map((option) => (
                    <option key={option} value={option}>
                      {strings[STYLE_STRING[option]]}
                    </option>
                  ))}
                </select>
                <span className="select-arrow" aria-hidden="true" />
              </div>
            </div>
            </div>

            <button data-jtbd-action
              type="button"
              className="btn btn-primary build"
              data-tool-primary
              data-ready={name.trim() ? "true" : "false"}
              aria-busy={building || undefined}
              onClick={build}
            >
              {building
                ? strings.building
                : name.trim()
                  ? strings.buildAction
                  : strings.buildMissingName}
            </button>
            <p className="field-hint tk__hint">{strings.saveHint}</p>
            {!built ? (
              <p className="tk__example">
                <button
                  type="button"
                  className="link-quiet"
                  data-shipsite-example
                  onClick={() => {
                    setName("The Halloway family");
                    setStyle("paper");
                    setNameError(false);
                  }}
                >
                  {strings.exampleTry}
                </button>
                <span className="tk__credit" data-shipsite-example-credit>
                  {strings.exampleCreditName}
                </span>
              </p>
            ) : null}

            {built && calendar ? (
              <div className="share" data-tool-output>
                <p className="share__meta">
                  <strong>{calendar?.name}</strong> · {strings.doorCountLabel} · {strings.codeLabel}:{" "}
                  <strong>{calendar?.code}</strong>
                </p>
                <label className="share__label" htmlFor="share-link">
                  {strings.shareLabel}
                </label>
                <div className="share__row">
                  <input
                    id="share-link"
                    className="share__input"
                    type="text"
                    readOnly
                    value={share}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <button type="button" className="btn btn-quiet" onClick={copy}>
                    {copied === "ok" ? strings.copied : strings.copyLink}
                  </button>
                </div>
                <p className="share__hint">{strings.shareHint}</p>
                <p className="share__hint">{strings.saveHint}</p>
              </div>
            ) : null}
          </div>

          {/* The result: the 24 doors, and the note behind the one you open. */}
          {built && calendar ? (
          <div
            className="tk__wall"
            data-capability="door-open"
            data-operation="open"
            data-tool="door-open"
            data-state={openError && selected === null ? "error" : calendar || selected !== null ? "success" : "idle"}
          >
            <div className="wall__head" data-tool-output>
              <h2 className="wall__name" data-empty={calendar ? "false" : "true"}>
                {calendar && calendar.name ? calendar.name : strings.calendarUntitled}
              </h2>
              <p className="wall__meta">
                {strings.doorCountLabel} · {strings.monthName} 1–24
              </p>
            </div>
            <div className="doors">
              {doorList.map((day) => {
                const entry = calendar?.doors[day];
                return (
                  <button
                    key={day}
                    type="button"
                    className="door"
                    data-door={day}
                    data-sealed={entry ? "true" : "false"}
                    data-selected={selected === day ? "true" : "false"}
                    aria-pressed={selected === day}
                    aria-label={formatMessage(strings.doorAria, { door: day })}
                    onClick={() => {
                      setOpenError("");
                      setSelected(selected === day ? null : day);
                    }}
                  >
                    <span className="door__num">{day}</span>
                  </button>
                );
              })}
            </div>
            <div className="door-panel" data-door-panel>
              {selected === null ? (
                <p className="hint">{strings.wallsLabel}</p>
              ) : (
                <>
                  <p className="door-panel__title">
                    {strings.monthName} {selected}
                  </p>
                  {selectedOpen && selectedNote ? (
                    <>
                      <p className="door-panel__sticker"><StickerGlyph kind={selectedNote.sticker} /></p>
                      <p className="door-panel__note">{selectedNote.note}</p>
                      {selectedNote.from ? (
                        <p className="door-panel__from">{selectedNote.from}</p>
                      ) : null}
                    </>
                  ) : null}
                  {selectedOpen && !selectedNote ? <p className="hint">{strings.doorEmpty}</p> : null}
                  {!selectedOpen ? (
                    <p className="hint">{formatMessage(strings.doorLocked, { door: selected })}</p>
                  ) : null}
                  <button type="button" className="btn btn-quiet" onClick={() => setSelected(null)}>
                    {strings.closeDoor}
                  </button>
                </>
              )}
            </div>
            <div className="wall__foot">
              <div className="wall__row">
                <button type="button" className="btn btn-quiet wall__save" data-jtbd-action onClick={save}>
                  {strings.saveFile}
                </button>
              </div>
              <details className="fold fold--slim" data-fold="open">
                <summary className="fold__summary">{strings.openTitle}</summary>
              <div className="wall__row">
                <label className="btn btn-quiet file-btn" htmlFor="open-file">
                  {strings.chooseFile}
                </label>
                <input
                  id="open-file"
                  className="file-input"
                  type="file"
                  accept="application/json,.json"
                  data-tool-input="calendar"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void openSaved(file);
                  }}
                />
              </div>
              <p className="field-hint">{fileName || strings.openHint}</p>
              </details>
              {openError ? (
                <p className="field-error" role="alert" data-tool-error>
                  {openError}
                </p>
              ) : null}
            </div>
          </div>
          ) : null}

          {/* A friend fills one door: the note, its sticker, and the reply link. */}
          <div className="tk__seal" data-capability="note-seal" data-operation="seal" data-tool="note-seal" data-state={sealError ? "error" : sealReply ? "success" : "idle"}>
            <h2 className="tk__title">{strings.sealTitle}</h2>

            <div className="seal__row">
              <div className="field-group field-group--door">
                <label className="field-label" htmlFor="seal-door">
                  {strings.doorLabel}
                </label>
                <input
                  id="seal-door" data-tool-input="door"
                  name="door"
                  className="field"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={DOOR_COUNT}
                  placeholder="1 to 24"
                  value={doorInput}
                  onChange={(event) => setDoorInput(event.target.value)}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="seal-sticker">
                  {strings.stickerLabel}
                </label>
                <div className="select-wrap">
                  <select
                    id="seal-sticker" data-tool-input="sticker"
                    name="sticker"
                    className="field field--select"
                    value={sticker}
                    onChange={(event) => setSticker(event.target.value as Sticker)}
                  >
                    {STICKERS.map((option) => (
                      <option key={option} value={option}>
                        {strings[STICKER_STRING[option]]}
                      </option>
                    ))}
                  </select>
                  <span className="select-arrow" aria-hidden="true" />
                </div>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="seal-note">
                {strings.noteLabel}
              </label>
              <textarea
                id="seal-note" data-tool-input="note"
                name="note"
                className="field field--area"
                rows={3}
                placeholder={strings.notePlaceholder}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
              <p className="field-hint">{formatMessage(strings.noteCount, { count: note.trim().length })}</p>
            </div>

            <p className="tk__example">
              <button
                type="button"
                className="link-quiet"
                data-shipsite-example
                onClick={() => {
                  setDoorInput("12");
                  setSticker("star");
                  setNote("Coffee at nine, before the market opens. Bring the blue scarf and the tin of biscuits.");
                  setSealError("");
                }}
              >
                {strings.exampleTry}
              </button>
              <span className="tk__credit" data-shipsite-example-credit>
                {strings.exampleCreditNote}
              </span>
            </p>
            <button data-jtbd-action type="button" className="btn btn-primary" onClick={seal}>
              {formatMessage(strings.sealAction, { door: doorSafe ? door : "—" })}
            </button>
            <p className="field-error" role="alert">
              {sealError === "door"
                ? strings.errDoor
                : sealError === "long"
                  ? strings.errNoteLong
                  : sealError === "empty"
                    ? strings.errNoteEmpty
                    : ""}
            </p>

            {sealReply ? (
              <div className="reply" data-tool-output>
                <p className="reply__title">{formatMessage(strings.sealedIn, { door })}</p>
                <label className="field-label" htmlFor="reply-link">
                  {strings.replyLabel}
                </label>
                <input
                  id="reply-link"
                  name="reply"
                  className="field field--share"
                  type="text"
                  readOnly
                  value={sealReply}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <p className="field-hint">{formatMessage(strings.replyHint, { door })}</p>
              </div>
            ) : null}

            {/* The helper writes the note from sentences the visitor already wrote. */}
            <div
              className="helper"
              data-capability="note-prompt"
              data-operation="write"
              data-tool="note-prompt"
             data-state={helperNote ? "success" : helperMessage ? "error" : "idle"}
            data-tool-blocker={helperGate && !helperNote ? "payments_not_ready" : undefined}>
              <p className="helper__lead">{strings.promptsHint}</p>
              <div className="field-group">
                <label className="field-label" htmlFor="helper-sentences">
                  {strings.helperLabel}
                </label>
                <textarea
                  id="helper-sentences" data-tool-input="sentences"
                  name="sentences"
                  className="field field--area"
                  rows={2}
                  placeholder={strings.helperPlaceholder}
                  value={sentences}
                  onChange={(event) => setSentences(event.target.value)}
                />
              </div>
              <p className="tk__example">
                <button
                  type="button"
                  className="link-quiet"
                  data-shipsite-example
                  onClick={() => {
                    setSentences(
                      "We met at the climbing gym in 2019 and you still hold my rope. You bring the good coffee and the worse jokes.",
                    );
                    setHelperMessage("");
                    setHelperNote("");
                  }}
                >
                  {strings.exampleTry}
                </button>
                <span className="tk__credit" data-shipsite-example-credit>
                  {strings.exampleCreditSentences}
                </span>
              </p>
              <button data-jtbd-action
                type="button"
                className="btn btn-quiet"
                onClick={runHelper}
                aria-busy={helperBusy || undefined}
              >
                {helperBusy ? strings.helperWorking : strings.helperAction}
              </button>
              <p className="field-error" role="status">
                {helperMessage}
              </p>
              {helperNote ? (
                <div className="helper__note">
                  <p className="helper__title">{strings.helperResultTitle}</p>
                  <p className="helper__text">{helperNote}</p>
                  <button type="button" className="btn btn-quiet" onClick={() => setNote(helperNote)}>
                    {strings.helperUse}
                  </button>
                </div>
              ) : null}
              {helperOut ? (
                <a className="inline-link" href="/pricing/">
                  {strings.helperPlan}
                </a>
              ) : null}
              {balance !== null && signedIn === true ? (
                <p className="field-hint">{formatMessage(strings.helperBalance, { count: balance })}</p>
              ) : null}
            </div>
          </div>
        </div>

        {/* A calendar kept from last year reopens from its own file. */}
      </div>
    </div>
  );
}
