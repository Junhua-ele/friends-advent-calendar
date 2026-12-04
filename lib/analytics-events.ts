// Product events for the calendar builder: task_start, task_complete and
// export. Each goes out three ways, so the site's own event route sees it even
// when a visitor blocks the analytics tags: pushed onto
// window.__shipsiteEvents, sent to Microsoft Clarity and GA4 only when the tags
// actually loaded those globals, and POSTed once as JSON to
// /api/_site/events. Nothing throws when the tag, the network or the route is
// absent or blocked. Event names and parameters are fixed strings — a
// visitor's calendar name, notes, door text or code never reaches an event.

type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[] };

type AnalyticsWindow = Window & {
  clarity?: ClarityFunction;
  gtag?: (...args: unknown[]) => void;
  __shipsiteEvents?: unknown[];
};

export type ProductEvent = "task_start" | "task_complete" | "export";

type EventProps = Record<string, string | number | boolean>;

const EVENT_ROUTE = "/api/_site/events";

function emit(name: ProductEvent, params?: EventProps): void {
  if (typeof window === "undefined") return;
  const win = window as AnalyticsWindow;
  try {
    const queue = win.__shipsiteEvents ?? (win.__shipsiteEvents = []);
    queue.push(params ? { name, props: params } : { name });
  } catch {
    /* a page that cannot hold the queue still reports through the tags */
  }
  if (params) {
    try {
      if (typeof win.clarity === "function") win.clarity("event", name, params);
    } catch {
      /* analytics blocked or broken: the tool keeps working */
    }
    try {
      if (typeof win.gtag === "function") win.gtag("event", name, params);
    } catch {
      /* analytics blocked or broken: the tool keeps working */
    }
  } else {
    try {
      if (typeof win.clarity === "function") win.clarity("event", name);
    } catch {
      /* analytics blocked or broken: the tool keeps working */
    }
    try {
      if (typeof win.gtag === "function") win.gtag("event", name);
    } catch {
      /* analytics blocked or broken: the tool keeps working */
    }
  }
  try {
    const body = JSON.stringify({
      name,
      path: window.location.pathname,
      props: params ?? {},
    });
    void fetch(EVENT_ROUTE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      /* the route is optional: a failed report never reaches the visitor */
    });
  } catch {
    /* serialisation or fetch refused: the tool keeps working */
  }
}

// The visitor started building: the primary start or the example that fills it.
export function trackTaskStart(): void {
  emit("task_start");
}

// The 24 doors exist: the builder's result (calendar) was created.
export function trackTaskComplete(): void {
  emit("task_complete", { calendar_created: true });
}

// The calendar file was saved to the visitor's device.
export function trackExport(): void {
  emit("export", { format: "json" });
}
