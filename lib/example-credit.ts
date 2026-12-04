// Every example a tool on / offers is a real sample this site's own team made,
// released under CC0 1.0 so a visitor may reuse it commercially and adapt it.
//
// D24 (done-criteria.md) asks for three things per sample, and they live here so
// no example can be left half-credited: the control carries
// data-shipsite-example inside its [data-capability] subtree, and a visible
// data-shipsite-example-credit element beside it names the work, its maker, a
// source link and the licence by name and version. Change a sample's words here,
// not in one JSX spot.

export const EXAMPLE_LICENCE = {
  name: "CC0 1.0 Universal (public domain dedication)",
  rights: "free to use, adapt and use commercially",
  url: "https://creativecommons.org/publicdomain/zero/1.0/",
} as const;

export const EXAMPLE_MAKER = "this site’s own team";

/** One entry per sample control on /: the calendar sample fills the builder and
 *  opens in the door wall, the note sample fills the seal form, the sentences
 *  sample fills the note helper. Each credit stays short enough to read as one
 *  footnote under its control. */
export const EXAMPLE_CREDITS = {
  calendar: {
    title: "The Harper Street lot",
    blurb: `a demo calendar made by ${EXAMPLE_MAKER}, not a real family’s.`,
    rights: EXAMPLE_LICENCE.rights,
    source: "this page",
  },
  // The same calendar offered a second time, on the door wall. One work, one
  // credit: this line says what the wall's own control demonstrates and where
  // the work comes from, and leaves the maker, the rights and the source to the
  // credit above it, so the page does not state the same facts twice.
  openedCalendar: {
    title: "The Harper Street lot",
    blurb: `the calendar from the builder’s sample above, opened here so a click on any door shows what a family would find.`,
    rights: "",
    source: "the builder sample above",
  },
  note: {
    title: "Coffee at nine, before the market opens",
    blurb: `a demo note made by ${EXAMPLE_MAKER}.`,
    rights: EXAMPLE_LICENCE.rights,
    source: "this page",
  },
  sentences: {
    title: "You held the rope the day I fell",
    blurb: `demo sentences made by ${EXAMPLE_MAKER}.`,
    rights: EXAMPLE_LICENCE.rights,
    source: "this page",
  },
} as const;

export type ExampleKey = keyof typeof EXAMPLE_CREDITS;
