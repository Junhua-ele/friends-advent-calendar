"use client";

// Marks the buy / upgrade / price call to action with the product's one
// buy-intent event, fired through the guarded emit path in
// lib/analytics-events.ts. It wraps the page's content and listens for a click
// on a buy control: a data-shipsite-checkout link (a pack's checkout) or a link
// whose address is the pricing page (a price button, an upgrade link). One
// fixed-word event and one fixed word for which page it sits on: never a plan
// name, a price, a note or a code.

import { useEffect, type ReactNode } from "react";
import { trackBuyIntent, trackPriceView, installFunnelDelegate } from "../../lib/analytics-events";

function isBuyControl(node: Element): boolean {
  const control = node.closest("a, button");
  if (!control) return false;
  if (control.hasAttribute("data-shipsite-checkout") || control.hasAttribute("data-buy-intent")) return true;
  const href = control.getAttribute("href") ?? "";
  if (!href || href.startsWith("#")) return false;
  const path = href.split("?")[0].split("#")[0];
  return path === "/pricing" || path === "/pricing/" || path === "/api/pay/checkout";
}

export function BuyIntent({ where, children }: { where: "home" | "pricing"; children: ReactNode }) {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      if (!isBuyControl(target)) return;
      trackBuyIntent(where);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [where]);
  // The site's whole selling funnel (price shown, buy clicked, checkout reached)
  // is reported from this one place, which every page that sells mounts.
  useEffect(() => {
    installFunnelDelegate();
  }, [where]);
  useEffect(() => {
    trackPriceView(where);
  }, [where]);
  return <>{children}</>;
}
