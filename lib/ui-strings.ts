// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // Chrome
  skipToContent: "Skip to content",
  mainNav: "Main",
  openMenu: "Open menu",
  closeMenu: "Close menu",
  // The phone's one header toggle.
  menu: "Menu",
  // Under the hero button on a phone: only what the page already promises.
  heroReassure: "Free · No sign-up · One share link",
  brandHome: "Friends Advent Calendar home",
  footerGroupsLabel: "Site links",
  // Calendar builder
  nameLabel: "Your name",
  namePlaceholder: "Your name or your group's",
  doorStyleLabel: "Door style",
  stylePaper: "Paper",
  styleMidnight: "Midnight",
  styleSpruce: "Spruce",
  buildAction: "Build my 24 doors",
  buildMissingName: "Add a name for your calendar",
  building: "Building your calendar…",
  wallsLabel: "Your 24 doors",
  calendarUntitled: "Your calendar",
  doorAria: "Door {door}, December {door}",
  doorLocked: "This door opens on December {door}.",
  doorEmpty: "Nothing behind this door yet.",
  doorFrom: "A note for you",
  closeDoor: "Close this door",
  fillDoor: "Fill door {door} for a friend",
  shareLabel: "Share link",
  shareHint: "Send this link to the group chat so friends can pick a door.",
  codeLabel: "Ten-character code",
  copyLink: "Copy link",
  copied: "Copied",
  copyFailed: "Select the link in the box and copy it.",
  saveFile: "Save the calendar file",
  saveHint: "Keep this file: it holds every note and reopens offline.",
  exampleTry: "Use an example",
  exampleCreditName: "Invented for this page \u2014 rename it to your own family.",
  exampleCreditNote: "Our own words: keep them, or write yours before sealing.",
  exampleCreditSentences: "Our own words; the helper turns them into a new note.",
  // Sealing a door
  sealTitle: "Fill one door for a friend",
  sealIntro: "Pick a door, write a few lines, choose one sticker, then send the reply link back.",
  doorLabel: "Door (1–24)",
  noteLabel: "Your note",
  notePlaceholder: "Write the thing you would say in person.",
  noteCount: "{count} of 600 characters",
  stickerLabel: "Sticker",
  stickerStar: "Star",
  stickerHeart: "Heart",
  stickerSnow: "Snowflake",
  stickerCandle: "Candle",
  stickerSpruce: "Spruce sprig",
  stickerMug: "Mug",
  sealAction: "Seal door {door}",
  sealDone: "Door {door} is sealed",
  sealDoorError: "Pick a door between 1 and 24",
  sealNoteError: "Write a note before you seal the door",
  replyLinkLabel: "Reply link",
  openLoaded: "{name} · {count} doors · December 1–24",
  sealNotReady: "Write a note before you seal the door",
  sealing: "Sealing this door…",
  errDoor: "Pick a door between 1 and 24",
  errNoteEmpty: "Write a note before you seal the door",
  errNoteLong: "Keep the note to 600 characters or fewer",
  replyLabel: "Reply link",
  replyHint: "Send this reply link back to the calendar's owner. Opening it fills door {door}.",
  sealedIn: "Door {door} is sealed.",
  incomingLabel: "A sealed note that arrived",
  incomingFrom: "From {name}.",
  incomingHint: "Type your name and build the calendar: the note waits behind its door.",
  incomingKept: "Kept in your calendar: door {door} opens on its day, as every door does.",
  promptsTitle: "Three openers for this door",
  promptsHint: "Tap one to start your note, then make it yours.",
  // Note prompt helper (the paid cloud helper)
  helperLabel: "A sentence or two about your friend",
  helperPlaceholder: "What you remember about them this year…",
  helperAction: "Write a note from my sentences",
  helperNotReady: "Write a sentence or two first",
  helperWorking: "Writing your note…",
  helperResultTitle: "One note",
  helperUse: "Use this note",
  helperNotConnected: "The note prompt helper is not connected yet. Write your note by hand below.",
  helperNoPrompts: "Note prompts are not on sale yet. Write the note yourself: the seal works the same.",
  helperOut: "No prompts left in your balance. A pack of 20 covers 20 notes.",
  helperBalance: "{count} prompts left in your balance.",
  helperFailed: "The helper could not write a note just now. Write it by hand below, or try again.",
  helperPlan: "20 note prompts for $4.99, paid once.",
  // Opening a saved calendar
  openTitle: "Open a calendar you saved",
  openIntro: "Choose the .json file this site saved for you. Nothing is uploaded.",
  chooseFile: "Choose file",
  noFile: "No file chosen",
  errFile: "That file is not a calendar saved from this site.",
  openHint: "A .json calendar file",
  // Contact form
  contactEmail: "Your email",
  contactMessage: "Message",
  contactMessagePlaceholder: "What you need, and the calendar or payment it is about.",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactSent: "Your message was stored. I reply by email.",
  contactFailed: "That did not send. Try again in a moment.",
  // Misc
  brandName: "Friends Advent Calendar",
  year: "2026",
  monthName: "December",
  doorCountLabel: "24 doors",
  // Shared page pieces
  faqTitle: "Questions",
  tableChecked: "Checked {date}.",
  // Pricing page
  packsTitle: "Note prompt packs",
  bestValue: "Best value",
  paidOnce: "one-time",
  packName: "{count} note prompts",
  perNote: "{price} per note",
  packBulletNotes: "{count} notes written from sentences you bring",
  packBulletOnce: "Paid once, with no renewal",
  packBulletFile: "The notes you make stay in your calendar file",
  buyPack: "Buy {count} prompts",
  signInWithGoogle: "Sign in with Google",
  signOut: "Sign out",
  signedInAs: "Signed in as {name}",
  checkoutNote: "Paid once and never renews. Sign in with Google first: you buy your prompts on our payment page and come back here.",
  freeCalendarTitle: "The calendar itself is free.",
  freeCalendarBody: "Twenty-four doors, the share link, your friends' notes and stickers, and every morning's opening cost nothing and need no account.",
  freePriceName: "Free",
  freePriceAmount: "$0",
  pageUpdated: "Page updated",
  pricingCloseTitle: "Build the calendar first",
  pricingCloseBody: "The packs only write a note when you are stuck for words. The calendar, the doors and the mornings are free either way.",
  // About page
  aboutCloseTitle: "Make one for this December",
  aboutCloseBody: "It takes a minute in your browser, and the file you save is yours to keep.",
  seePacks: "See the note prompt packs",
  // Contact page
  contactAsideTitle: "What to include",
  contactAsideBody: "The calendar's share link or ten-character code, the door number, and what you expected to see. A note prompt order needs its date and how many prompts were in it.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
