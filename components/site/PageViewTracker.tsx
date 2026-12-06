"use client";

// One page_view per page a visitor lands on. Mounted once by the shared
// renderer (PageRenderer), so every route — the home page, the guide, pricing,
// about, contact, the legal pages — reports its own view, and a client-side
// navigation to another path reports a second one. Rendering nothing and
// guarded throughout: no analytics, no problem.

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { trackPageView } from "../../lib/analytics-events";

export function PageViewTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    const path = pathname || "/";
    // The strict-mode double mount and a layout re-render must not double count.
    if (last.current === path) return;
    last.current = path;
    try {
      trackPageView();
    } catch {
      /* analytics is never allowed to break the page */
    }
  }, [pathname]);

  return null;
}
