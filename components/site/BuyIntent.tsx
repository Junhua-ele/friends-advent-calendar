"use client";

// Reports the selling funnel from the one place every page that sells mounts:
// the price being shown (price_view) and the visitor pressing a buy control
// (checkout_started, sent to the site's own Worker before the browser follows
// the link to /api/pay/checkout). The event carries fixed words only — which
// page it sits on and which plan the control names — never a note, a code or a
// buyer's details. lib/analytics-events.ts holds the one guarded emit path.

import { useEffect, type ReactNode } from "react";
import { trackCheckoutClick, trackPriceView, installFunnelDelegate } from "../../lib/analytics-events";

function buyControl(node: Element): { plan: string; offer: string } | null {
  const control = node.closest("a, button");
  if (!control) return null;
  const href = control.getAttribute("href") ?? "";
  const path = href.split("?")[0].split("#")[0];
  const isCheckout =
    control.hasAttribute("data-shipsite-checkout") ||
    control.hasAttribute("data-buy-intent") ||
    path === "/api/pay/checkout";
  if (!isCheckout) return null;
  const plan = (control.getAttribute("data-shipsite-plan") ?? "").slice(0, 40);
  const offer = (control.getAttribute("data-shipsite-offer") ?? "").slice(0, 40);
  return { plan, offer };
}

export function BuyIntent({ where, children }: { where: "home" | "pricing"; children: ReactNode }) {
  useEffect(() => {
    // The click is reported before the browser follows the link. The report is
    // on its way, so the navigation cannot cancel it.
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      const ctl = buyControl(target);
      if (!ctl) return;
      try {
        trackCheckoutClick(where, ctl.plan, ctl.offer);
      } catch {
        /* the buy link still works */
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [where]);
  // The site's whole selling funnel (price shown, buy pressed) is reported from
  // this one place; the paywall delegate is shared with the tool's cards.
  useEffect(() => {
    installFunnelDelegate();
  }, [where]);
  useEffect(() => {
    trackPriceView(where);
  }, [where]);
  return <>{children}</>;
}
