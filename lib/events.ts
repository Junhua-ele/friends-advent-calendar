// The site's one event helper. Every event the site reports goes through
// track() here: it is kept on window.__shipsiteEvents, sent to the analytics
// platforms the page loaded (production only), and posted to the site's own
// Worker at /api/_site/events. Names and props are fixed short scalars — a
// calendar's name, a friend's note or a door's words never reach an event.

export type EventProps = Record<string, string | number | boolean | null>;

type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[] };

type ShipsiteWindow = Window & {
  clarity?: ClarityFunction;
  gtag?: (...args: unknown[]) => void;
  plausible?: (name: string, opts?: { props?: EventProps }) => void;
  __shipsiteEvents?: Array<{ name: string; path: string; at: string }>;
  __shipsiteFunnel?: unknown;
  __shipsiteToolJob?: (next: string) => void;
};

function root(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.documentElement;
}

function mode(): string {
  return root()?.dataset.analyticsMode || "counts";
}

function liveAnalytics(): boolean {
  return root()?.dataset.analyticsLive === "true";
}

// The visit's id, kept in sessionStorage so a page's events join up; it is
// sent only in the consented "session" mode and is empty otherwise.
const VISIT_KEY = "shipsite_visit";
function visit(): string {
  if (typeof sessionStorage === "undefined") return "";
  try {
    let id = sessionStorage.getItem(VISIT_KEY);
    if (!id) {
      const buf = new Uint8Array(8);
      crypto.getRandomValues(buf);
      id = Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
      sessionStorage.setItem(VISIT_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

export function track(name: string, props: EventProps = {}): void {
  if (typeof window === "undefined") return;
  const win = window as ShipsiteWindow;
  const path = location.pathname + location.search;
  try {
    if (!win.__shipsiteEvents) win.__shipsiteEvents = [];
    win.__shipsiteEvents.push({ name, path, at: new Date().toISOString() });
  } catch {
    /* a blocked window object must not break the tool */
  }
  if (liveAnalytics()) {
    try {
      if (typeof win.gtag === "function") win.gtag("event", name, props);
    } catch {
      /* an analytics platform that is blocked or broken changes nothing */
    }
    try {
      if (typeof win.plausible === "function") win.plausible(name, { props });
    } catch {
      /* as above */
    }
    try {
      if (typeof win.clarity === "function") {
        win.clarity("event", name);
        win.clarity("set", "funnel_step", name);
      }
    } catch {
      /* as above */
    }
  }
  const body = JSON.stringify({ name, path, props, sid: mode() === "session" ? visit() : "" });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const queued = navigator.sendBeacon("/api/_site/events", new Blob([body], { type: "application/json" }));
      if (queued) return;
    }
  } catch {
    /* fall through to fetch */
  }
  try {
    void fetch("/api/_site/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    })
      .then((r) => r.body?.cancel())
      .catch(() => undefined);
  } catch {
    /* the page keeps working without its own counts */
  }
}

// ---------------------------------------------------------------------------
// The selling funnel: one delegate, installed once on the client.
// Copied unchanged from the platform contract (selling-funnel.v1).

function installShipsiteFunnel(trackFn: (name: string, props: EventProps) => void): unknown {
  if (typeof window === "undefined" || typeof document === "undefined") return null;
  const win = window as ShipsiteWindow & { __shipsiteFunnel?: unknown };
  if (win.__shipsiteFunnel) return win.__shipsiteFunnel;
  const MOMENTS = ["wait", "limit", "result", "export", "return", "page"];
  const TAG = /^[a-z0-9][a-z0-9_.-]{0,39}$/i;
  const VARIANT = /^(?:[a-z0-9][a-z0-9_.-]{0,39}|[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7}(?:,[a-z][a-z0-9_]{2,15}:[a-z][a-z0-9_]{0,7})*)$/;
  const ref = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("");
  const state = { version: "selling-funnel.v1", ref: ref, events: [] as unknown[] };
  win.__shipsiteFunnel = state;

  function own(el: Element): Record<string, string> {
    const out: Record<string, string> = {};
    const moment = el.getAttribute("data-shipsite-moment");
    if (moment && MOMENTS.indexOf(moment) >= 0) out.moment = moment;
    const offer = el.getAttribute("data-shipsite-offer");
    if (offer && TAG.test(offer)) out.offer_id = offer;
    const variant = el.getAttribute("data-shipsite-variant");
    if (variant && variant.length <= 80 && VARIANT.test(variant)) out.variant = variant;
    return out;
  }

  function tagsOf(el: Element): Record<string, string> {
    const out = own(el);
    const wall = el.closest("[data-shipsite-paywall]");
    if (wall && wall !== el) {
      const w = own(wall);
      for (const key in w) if (!(key in out)) out[key] = w[key];
    }
    return out;
  }

  function report(name: string, props: Record<string, string>): void {
    const body = Object.assign({}, props, { ref: ref });
    state.events.push({ name: name, props: body, at: new Date().toISOString() });
    try {
      trackFn(name, body);
    } catch {
      /* nothing a blocked analytics call can undo */
    }
  }

  function decorate(a: HTMLAnchorElement | null): void {
    if (!a || !a.getAttribute || !a.getAttribute("href")) return;
    try {
      const url = new URL(a.getAttribute("href") as string, location.href);
      if (url.origin !== location.origin) return;
      const t = tagsOf(a);
      url.searchParams.set("sfr", ref);
      if (t.offer_id) url.searchParams.set("offer", t.offer_id);
      if (t.variant) url.searchParams.set("variant", t.variant);
      if (t.moment) url.searchParams.set("moment", t.moment);
      const next = url.pathname + url.search + url.hash;
      if (a.getAttribute("href") !== next) a.setAttribute("href", next);
    } catch {
      /* a malformed address keeps its own href */
    }
  }

  function shown(el: Element): boolean {
    if (el.closest("[hidden]") || el.closest("[aria-hidden=true]")) return false;
    const r = el.getBoundingClientRect();
    if (!(r.width > 0 && r.height > 0)) return false;
    const s = getComputedStyle(el);
    return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity || 1) > 0;
  }

  const showing = new WeakSet<Element>();

  function scan(): void {
    document.querySelectorAll("[data-shipsite-paywall]").forEach((el) => {
      const now = shown(el);
      if (now && !showing.has(el)) {
        showing.add(el);
        report("paywall_shown", tagsOf(el));
      } else if (!now && showing.has(el)) showing.delete(el);
    });
    document.querySelectorAll<HTMLAnchorElement>("a[data-shipsite-cta]").forEach(decorate);
  }

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element | null;
      const el = target && target.closest ? target.closest("[data-shipsite-cta]") : null;
      if (!el) return;
      const a = el.closest("a[href]") as HTMLAnchorElement | null;
      if (a) decorate(a);
      report("cta_click", tagsOf(el));
    },
    true,
  );

  let pending = false;
  function later(): void {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      scan();
    });
  }

  new MutationObserver(later).observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["hidden", "class", "style", "open", "data-state", "aria-hidden"],
  });
  document.addEventListener("transitionend", later, true);
  document.addEventListener("animationend", later, true);
  window.addEventListener("load", later);
  scan();
  return state;
}

let funnelInstalled = false;

// Called once from the client analytics component, after the helper exists.
export function installFunnel(): void {
  if (funnelInstalled || typeof window === "undefined") return;
  funnelInstalled = true;
  installShipsiteFunnel(track);
  window.addEventListener("pagehide", () => {
    const win = window as ShipsiteWindow;
    win.__shipsiteToolJob?.("leave");
  });
}

// ---------------------------------------------------------------------------
// Task events: one attempt id per page load, in memory only.

let attemptId = "";
function attempt(): string {
  if (!attemptId) {
    const buf = new Uint8Array(8);
    crypto.getRandomValues(buf);
    attemptId = Array.from(buf, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return attemptId;
}

let started = false;
let completed = false;
let failed = false;

export function trackTaskStart(retry = false): void {
  if (started && !retry) return;
  started = true;
  track("task_start", retry ? { attempt_id: attempt(), retry: true } : { attempt_id: attempt() });
}

export function trackTaskComplete(): void {
  if (completed) return;
  completed = true;
  track("task_complete", { attempt_id: attempt(), calendar_created: true });
}

export function trackTaskError(reason: string): void {
  if (failed) return;
  failed = true;
  track("task_error", { attempt_id: attempt(), reason });
}

export function trackExport(format = "json"): void {
  track("export", { attempt_id: attempt(), format });
}

export function trackUpgrade(): void {
  track("upgrade_clicked", {});
}

// The paid helper used for real: a model-written note, bought with a pack
// prompt. Once per visit, so a second note is not a second first use.
let paidUsed = false;
export function trackFirstPaidUse(via = "note-prompt"): void {
  if (paidUsed) return;
  paidUsed = true;
  track("first_paid_use", { via });
}
