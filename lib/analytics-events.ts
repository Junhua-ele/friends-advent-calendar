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

// The site's own table, sent two ways so a report that matters is not lost:
// sendBeacon survives a click that leaves the page (a link to a checkout) and
// runs after the page unloads; a keepalive fetch hands the event over while the
// page is still here. Either way the request is started synchronously, before
// the browser acts on the click, and never blocks the tool.
function sendToWorker(body: string): void {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const queued = navigator.sendBeacon(EVENT_ROUTE, new Blob([body], { type: "application/json" }));
      if (queued) return;
    }
  } catch {
    /* a beacon refused: the fetch below is the fallback */
  }
  try {
    if (typeof fetch !== "function") return;
    const request = fetch(EVENT_ROUTE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
    void request.then((r) => r.body?.cancel()).then(() => null, () => null);
  } catch {
    /* offline or refused: the tool keeps working */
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

  // 3. The site's own table, started before the browser can navigate away. The
  // Worker keeps each event in D1 and hands it on to the analytics platforms
  // from there, so a click that leaves the page is never lost.
  try {
    sendToWorker(JSON.stringify({ name, path, props: { ...extra, ...props } }));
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

// The visitor has given a calendar a name and pressed the build button. The
// page path travels with it so the funnel reads which page the tool ran on;
// task_start keeps being written beside it, so the older rows still count.
export function trackTaskStart(): void {
  const path = typeof window !== "undefined" ? window.location.pathname : "/";
  emit("tool_start", { page_path: path });
  emit("task_start", { page_path: path });
}

// The 24-door calendar exists and is on screen.
export function trackTaskComplete(): void {
  emit("result_created", { calendar_created: true, result: "calendar" });
  emit("task_complete", { calendar_created: true });
}

// The build stopped before a calendar existed; `reason` is the fixed word for
// where the visitor abandoned the step (build_failed, invalid_name, ...).
export function trackTaskError(reason: string): void {
  emit("tool_abandoned", { reason: reason.slice(0, 40) });
  emit("task_error", { reason: reason.slice(0, 40) });
}

// A visitor left a step of the funnel before it finished: a door opened and
// closed without a note, a share message left uncopied. The reason is a fixed
// word, written the same way trackTaskError writes one.
export function trackAbandon(step: "door_note" | "share" | "export" | "checkout", reason: string): void {
  emit("step_abandoned", { step, reason: reason.slice(0, 40) });
}

// The checkout the page opened belongs to the visitor: it reached the payment
// provider and came back to this site's return route. The Worker writes the
// paid step itself from the provider's webhook; this row only records that the
// visitor completed their side, so neither depends on the other.
export function trackCheckoutReturn(outcome: "return" | "cancelled"): void {
  let query = "";
  try {
    query = window.location.search;
  } catch {
    query = "";
  }
  emit("checkout_returned", { outcome });
  // checkout_completed is the Worker's own row (the return route writes it when
  // the provider sends the buyer back): the event table refuses that name from a
  // browser, so the client records the buyer's side only.
  if (outcome === "cancelled") emit("checkout_abandoned", { reason: "cancelled_at_provider" });
  else emit("checkout_return", { page_path: window.location.pathname, source: "return", has_session: /[?&](session_id|checkout_id|token|order_id)=/.test(query) });
}

// The visitor's first action after the result was shown.
export function trackToolJob(next: "play" | "download" | "adjust" | "retry" | "another" | "leave", ms: number): void {
  emit("tool_job", { next, outcome: "ok", lane: "device", ms: Math.max(0, Math.round(ms)) });
}

// The calendar file was saved to the visitor's device.
export function trackExport(): void {
  emit("export", { format: "json" });
}

// The visitor pressed a buy control and checkout is being opened (the pricing
// page's pack button or the home page's upgrade link). The event name the site's
// own event table records is the checkout one, so a press is never lost: the
// props carry only the page it sat on and the plan id the control names, never
// an amount, a note or a code.
export function trackCheckoutClick(where: "home" | "pricing", plan?: string, offer?: string): void {
  const planId = plan || "";
  // What the buy control sells: the pack it names, or the page it sits on.
  const offerId = (offer || planId || where).slice(0, 40);
  // The ids the funnel reads by name (cta_click, checkout_started): a control
  // that names no plan reports the page it sits on, so neither prop is empty.
  const funnelPlan = (planId || where).slice(0, 40);
  // Keep the event the site's table already records, untouched...
  emit("checkout_started", { where, plan: planId, source: "click", plan_id: funnelPlan, offer_id: offerId });
  // ...and count the step the funnel reads by name: the moment (the buy press),
  // the offer and the plan, fixed words only.
  emit("cta_click", { moment: "buy", offer_id: offerId, plan_id: funnelPlan });
  // The "opened checkout" step, by the name the site's funnel reads (its funnel
  // name for the checkout click): the page, the moment and the plan travel, so a
  // buy press on any selling page is one step in the funnel, never unlabelled.
  emit("checkout_click", { where, moment: "buy", plan_id: funnelPlan, offer_id: offerId });
}

// A card sells instead of showing the result. The card says which moment it
// answers with data-shipsite-moment (wait, limit, result, export, return or page)
// and which offer with data-shipsite-offer; only those two fixed words and the
// path travel.
export function trackPaywallShown(moment: string, offer: string): void {
  // Used by a paid prompt that knows its own moment and offer up front; the
  // delegate below does the same for every card marked in the page.
  emit("paywall_shown", offer ? { moment, offer } : { moment });
}

// The paid feature ran for the first time after the visitor bought: once per
// visitor and feature, so a page view alone never reports it.
export function notePaidFirstUse(): void {
  try {
    if (typeof window === "undefined") return;
    const plan = document.querySelector("[data-shipsite-plan]")?.getAttribute("data-shipsite-plan") || "";
    if (!plan || plan === "free") return;
    const key = "shipsite:first_paid_use";
    if (window.localStorage.getItem(key)) return;
    window.localStorage.setItem(key, "1");
    emit("first_paid_use", { plan: plan.slice(0, 40) });
  } catch {
    /* never in the way of the save */
  }
}

// The pricing page (or an offer card) put its prices in front of the visitor.
export function trackPriceView(where: string): void {
  emit("price_view", { where });
}

let delegateInstalled = false;

// One listener for every paywall card on the page: a card is reported once, when
// it actually reaches the visitor's screen (a card below the fold is not shown
// yet), and a card added later — the tool's limit prompt — is watched the moment
// it appears. A press on a card reports it too, so a card can never be missed.
export function installFunnelDelegate(): void {
  if (delegateInstalled) return;
  try {
    if (typeof document === "undefined") return;
    delegateInstalled = true;
    const seen = new WeakSet<Element>();
    const watched = new WeakSet<Element>();
    const report = (node: Element) => {
      const card = node.closest("[data-shipsite-paywall]");
      if (!card || seen.has(card)) return;
      seen.add(card);
      const moment = (card.getAttribute("data-shipsite-moment") || "page").slice(0, 24);
      const offer = (card.getAttribute("data-shipsite-offer") || "").slice(0, 40);
      emit("paywall_shown", offer ? { moment, offer } : { moment });
    };
    // Visible means on the screen the visitor is looking at, so the count is of
    // the prompt being put in front of them — not of the card being in the DOM.
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            try {
              observer?.unobserve(entry.target);
            } catch {
              /* the card is reported either way */
            }
            report(entry.target);
          });
        },
        { threshold: 0.2 },
      );
    }
    const scan = () => {
      try {
        document.querySelectorAll("[data-shipsite-paywall]").forEach((card) => {
          if (seen.has(card) || watched.has(card)) return;
          if (!observer) {
            report(card);
            return;
          }
          watched.add(card);
          observer.observe(card);
        });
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
