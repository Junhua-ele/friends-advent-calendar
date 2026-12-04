// Writing one note out of the sentences a friend already typed.
//
// The metered helper sends those sentences to the site's model. Until that
// model is connected the page still answers with a note: it puts the visitor's
// own sentences together on the device, a sentence at a time, and says so.
// Nothing here invents facts about the friend.

const LIMIT = 600;

/** The sentences of what someone typed, longest first kept in order. */
function splitSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]!;
    if (ch === "." || ch === "!" || ch === "?" || ch === "…") {
      const piece = clean.slice(start, i + 1).trim();
      if (piece) out.push(piece);
      start = i + 1;
    }
  }
  const rest = clean.slice(start).trim();
  if (rest) out.push(/[.!?…]$/.test(rest) ? rest : `${rest}.`);
  return out;
}

/** One note, at most 600 characters, in the visitor's own words. */
export function composeNoteFromSentences(input: string): string {
  const sentences = splitSentences(input).slice(0, 4);
  if (!sentences.length) return "";
  let note = sentences.join(" ");
  if (note.length > LIMIT) {
    note = note.slice(0, LIMIT);
    const cut = Math.max(note.lastIndexOf(". "), note.lastIndexOf("! "), note.lastIndexOf("? "));
    if (cut > 120) note = note.slice(0, cut + 1);
    else {
      note = note.slice(0, LIMIT - 1);
      const space = note.lastIndexOf(" ");
      if (space > 120) note = note.slice(0, space);
      note += "…";
    }
  }
  return note.trim();
}

/** How many words a visitor has written: the helper needs a sentence or two. */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export const NOTE_WRITER_LIMIT = LIMIT;
