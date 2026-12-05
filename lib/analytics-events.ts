// Product events for the calendar builder, sent the way the site's plan asks
// (owner-accounts.md, "Events"): a guarded push onto window.__shipsiteEvents,
// the analytics platforms the page loads (Clarity, GA4, Plausible) when they are
// there, and a POST to the site's own Worker. Every call is guarded, so a
// blocked tag, a refused request or a missing route never breaks the tool.
// Only fixed product words travel: never the calendar's name, a note, a door's
// text or a code. The site counts in "aggregate" mode, so no visit id is kept
// anywhere and none is sent.

type Props = Record<string, string | number | boolean>;

interface QueuedEvent {
  name: string;
  path: string;
  at: string;
}

declare global {
  interface Window {
    clarity?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
    plausible?: (...args: unknown[]) => void;
    __shipsiteEvents?: QueuedEvent[];
  }
}

const EVENT_ROUTE = "/api/_site/events";

function time(): string {
  try {
    return new Date().toISOString();
  } catch {
    return "";
  }
}

function pagePath(): string {
  try {
    return window.location.pathname;
  } catch {
    return "";
  }
}

function fetchPage(body: string): Promise<Response> | null {
  try {
    if (typeof fetch !== "function") return null;
    return fetch(EVENT_ROUTE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
  } catch {
    return null;
  }
}

function emit(name: string, props: Props, extra?: Record<string, string | number | boolean>): void {
  const path = pagePath();

  // 1. The page's own queue, readable in the browser and in tests.
  try {
    const queue = (window.__shipsiteEvents ??= []);
    queue.push({ name, path, at: time() });
  } catch {
    /* no window (build, a script): nothing to queue */
  }

  // 2. The analytics platforms the page loads, each only when it is there.
  try {
    if (typeof window.clarity === "function") window.clarity("event", name, props);
  } catch {
    /* analytics blocked or broken: the tool keeps working */
  }
  try {
    if (typeof window.gtag === "function") window.gtag("event", name, props);
  } catch {
    /* analytics blocked or broken: the tool keeps working */
  }
  try {
    if (typeof window.plausible === "function") window.plausible(name, { props });
  } catch {
    /* analytics blocked or broken: the tool keeps working */
  }

  // 3. The site's own table. The response body is always cancelled (or the
  // beacon sent) so the page still goes network-idle.
  try {
    const body = JSON.stringify({ name, path, props: { ...extra, ...props } });
    const beacon = typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function"
      ? navigator.sendBeacon(EVENT_ROUTE, new Blob([body], { type: "application/json" }))
      : false;
    if (!beacon) {
      const request = fetchPage(body);
      if (request) void request.then((r) => r.body?.cancel()).then(() => null, () => null);
    }
  } catch {
    /* serialisation or the network refused: the tool keeps working */
  }
}

export function trackPageView(): void {
  let entrance = false;
  try {
    let referrer = "";
    try {
      referrer = typeof document !== "undefined" ? document.referrer : "";
    } catch {
      referrer = "";
    }
    let otherHost = true;
    try {
      const host = window.location.host;
      otherHost = !referrer || (() => {
        const url = new URL(referrer);
        return url.host !== host;
      })();
    } catch {
      otherHost = false;
    }
    let reload = false;
    try {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      reload = nav?.type === "reload";
    } catch {
      reload = false;
    }
    entrance = otherHost && !reload;
  } catch {
    entrance = false;
  }
  if (entrance) emit("page_view", { entrance: true });
  else emit("page_view", {});
}

// The visitor has given a calendar a name and pressed the build button.
export function trackTaskStart(): void {
  emit("task_start", {});
}

// The 24-door calendar exists and is on screen.
export function trackTaskComplete(): void {
  emit("task_complete", { calendar_created: true });
}

// The build stopped before a calendar existed.
export function trackTaskError(reason: string): void {
  emit("task_error", { reason: reason.slice(0, 40) });
}

// The visitor's first action after the result was shown.
export function trackToolJob(next: "play" | "download" | "adjust" | "retry" | "another" | "leave", ms: number): void {
  emit("tool_job", { next, outcome: "ok", lane: "device", ms: Math.max(0, Math.round(ms)) });
}

// The calendar file was saved to the visitor's device.
export function trackExport(): void {
  emit("export", { format: "json" });
}

// The visitor pressed a buy, upgrade or price call to action, on the home or
// the pricing page. One fixed event name and one fixed word for the page it sits
// on: never a plan name, an amount, a note or a code.
export function trackBuyIntent(where: "home" | "pricing"): void {
  emit("buy_intent", { where });
}

// A card sells instead of showing the result. The card says which moment it
// answers with data-shipsite-moment (wait, limit, result, export, return or page)
// and which offer with data-shipsite-offer; only those two fixed words and the
// path travel.
export function trackPaywallShown(moment: string, offer: string): void {
  emit("paywall_shown", { moment: offer ? moment : moment, where: moment });
}

// The pricing page (or an offer card) put its prices in front of the visitor.
export function trackPriceView(where: string): void {
  emit("price_view", { where });
}

let delegateInstalled = false;

// One listener for every paywall card on the page: a card that appears later is
// reported too, once per card per page view.
export function installFunnelDelegate(): void {
  if (delegateInstalled) return;
  try {
    if (typeof document === "undefined") return;
    delegateInstalled = true;
    const seen = new WeakSet<Element>();
    const report = (node: Element) => {
      const card = node.closest("[data-shipsite-paywall]");
      if (!card || seen.has(card)) return;
      seen.add(card);
      const moment = (card.getAttribute("data-shipsite-moment") || "page").slice(0, 24);
      const offer = (card.getAttribute("data-shipsite-offer") || "").slice(0, 40);
      emit("paywall_shown", offer ? { moment, offer } : { moment });
    };
    const scan = () => {
      try {
        document.querySelectorAll("[data-shipsite-paywall]").forEach(report);
      } catch {
        /* nothing to report */
      }
    };
    document.addEventListener(
      "click",
      (event) => {
        try {
          const target = event.target as Element | null;
          if (target && typeof target.closest === "function") report(target);
        } catch {
          /* the click still works */
        }
      },
      { capture: true },
    );
    new MutationObserver(() => scan()).observe(document.documentElement, { childList: true, subtree: true });
    scan();
  } catch {
    /* a page without observers keeps working */
  }
}
