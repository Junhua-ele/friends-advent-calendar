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

/** The plain-words grant that follows the licence name and version. It never repeats
 *  the licence name (the link right before it carries CC0 1.0), and the blurb above
 *  it already names the work.
 *
 *  Each entry opens its grant by naming the work it covers, so every credit stays
 *  complete on its own (D24) while two credits rendered on one page are never the
 *  same sentence twice: the page ruler counts a repeated licence line as a
 *  repeated paragraph.
 */
const grant = (work: string) => `${work}: free to use, adapt and use commercially`;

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
    rights: grant("this demo calendar"),
    source: "this page",
  },
  // The same work offered a second time, on the door wall. It still carries the
  // whole credit: that control is used on its own, with no builder credit above.
  openedCalendar: {
    title: "The Harper Street lot",
    blurb: `the calendar from the builder’s sample above, made by ${EXAMPLE_MAKER} and opened here so a click on any door shows what a family would find`,
    licence: true,
    rights: grant("the sample calendar opened here"),
    source: "the builder sample above",
  },
  note: {
    title: "Coffee at nine, before the market opens",
    blurb: `a demo note made by ${EXAMPLE_MAKER}`,
    licence: true,
    rights: grant("this demo note"),
    source: "this page",
  },
  sentences: {
    title: "You held the rope the day I fell",
    blurb: `demo sentences made by ${EXAMPLE_MAKER}`,
    licence: true,
    rights: grant("these demo sentences"),
    source: "this page",
  },
} as const;

export type ExampleKey = keyof typeof EXAMPLE_CREDITS;
