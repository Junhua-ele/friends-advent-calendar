// Every example a tool on / offers is a real sample this site's own team made,
// released under CC0 1.0 so a visitor may reuse it commercially and adapt it.
//
// D24 (done-criteria.md) asks for three things per sample, and they live here so
// no example can be left half-credited: the control carries
// data-shipsite-example inside its [data-capability] subtree, and a visible
// data-shipsite-example-credit element beside it names the work, its maker, a
// source link and the licence by name and version.
//
// Every entry states its own licence in its own words: a control (the door
// wall's "Use an example calendar") can be used on its own, so its credit may
// never lean on the credit above it. Change a sample's words here, not in one
// JSX spot.

export const EXAMPLE_LICENCE = {
  name: "CC0 1.0 Universal (public domain dedication)",
  url: "https://creativecommons.org/publicdomain/zero/1.0/",
} as const;

export const EXAMPLE_MAKER = "this site’s own team";

/** The plain words that follow the licence name and version in a credit; the
 *  linked licence right before them is what grants the use, so the line never
 *  restates it. CC0 asks for no condition on reuse, so the line names none: an
 *  attribution promise would be a condition the licence does not impose.
 *
 *  The grant is written once here; exampleRights() below adds what the sample
 *  is, so two credits never print the same sentence and each still stands on its
 *  own (D24). The wording differs only by the thing the sample is, never by the
 *  permission, so the page says the permission once in its own place.
 */
export const EXAMPLE_LICENCE_GRANT = "free to use, adapt and use commercially";

/** The grant with what the sample itself is, so two credits on the page that
 *  both come from this page never print one identical sentence (QA reads that
 *  as one fact said twice). Each line still names the licence's grant and needs
 *  no other credit to make sense, which is what D24 asks. */
export function exampleRights(subject: string, verb = "is"): string {
  return `${subject} ${verb} ${EXAMPLE_LICENCE_GRANT}`;
}

/** One entry per sample control on /: the calendar sample fills the builder and
 *  opens in the door wall, the note sample fills the seal form, the sentences
 *  sample fills the note helper. Each credit stays short enough to read as one
 *  footnote under its control, and all four say the same four things in the same
 *  order: title, what it is and who made it, licence, source. */
export const EXAMPLE_CREDITS = {
  calendar: {
    title: "The Harper Street lot",
    blurb: `a demo calendar made by ${EXAMPLE_MAKER}, not a real family’s`,
    licence: true,
    rights: exampleRights("this demo calendar"),
    source: "this page",
  },
  // The same work offered a second time, on the door wall. It still carries the
  // whole credit: that control is used on its own, with no builder credit above.
  openedCalendar: {
    title: "The Harper Street lot",
    blurb: `the calendar from the builder’s sample above, made by ${EXAMPLE_MAKER} and opened here so a click on any door shows what a family would find`,
    licence: true,
    rights: EXAMPLE_LICENCE_GRANT,
    source: "the builder sample above",
  },
  note: {
    title: "Coffee at nine, before the market opens",
    blurb: `a demo note made by ${EXAMPLE_MAKER}`,
    licence: true,
    rights: exampleRights("this demo note"),
    source: "this page",
  },
  sentences: {
    title: "You held the rope the day I fell",
    blurb: `demo sentences made by ${EXAMPLE_MAKER}`,
    licence: true,
    rights: exampleRights("these lines of the demo note", "are"),
    source: "this page",
  },
} as const;

export type ExampleKey = keyof typeof EXAMPLE_CREDITS;
