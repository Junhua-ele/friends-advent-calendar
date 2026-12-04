// Product events for the calendar builder: task_start, task_complete and
// export. Each goes to Microsoft Clarity and GA4 only when the analytics tags
// actually loaded those globals, and nothing throws when they are absent or
// blocked. Event names and parameters are fixed strings — a visitor's calendar
// name, notes, door text or code never reaches an analytics call.

type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[] };

type AnalyticsWindow = Window & {
  clarity?: ClarityFunction;
  gtag?: (...args: unknown[]) => void;
};

export type ProductEvent = "task_start" | "task_complete" | "export";

function emit(name: ProductEvent, params?: Record<string, string | number | boolean>): void {
  if (typeof window === "undefined") return;
  const win = window as AnalyticsWindow;
  try {
    if (typeof win.clarity === "function") {
      if (params) win.clarity("event", name, params);
      else win.clarity("event", name);
    }
  } catch {
    /* analytics blocked or broken: the tool keeps working */
  }
  try {
    if (typeof win.gtag === "function") {
      if (params) win.gtag("event", name, params);
      else win.gtag("event", name);
    }
  } catch {
    /* analytics blocked or broken: the tool keeps working */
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
