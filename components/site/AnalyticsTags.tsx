"use client";

// The owner's analytics tags, and nothing else: one client component mounted
// once by the layout, rendering nothing, which appends the tags that
// lib/site-config.json records under `analyticsTags` to <head> on the
// production build only. A preview loads none of them (a preview must never
// write into the owner's analytics accounts). Every id comes from the config
// so a later id change needs no code, and every address named below is one of
// the four vendor endpoints — no other URL belongs in this file.

import { useEffect } from "react";

import type { SiteConfig } from "../../lib/site-config";

type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[] };

const PRODUCTION = process.env.NEXT_PUBLIC_BUILD_ENV === "production";

export function AnalyticsTags({ tags }: { tags?: SiteConfig["analyticsTags"] }) {
  useEffect(() => {
    if (!PRODUCTION || !tags) return;
    if (document.querySelector("script[data-shipsite-analytics]")) return;

    const head = document.head;
    const append = (src: string, attributes: Record<string, string> = {}, options: { async?: boolean; defer?: boolean } = {}) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = options.async ?? true;
      script.defer = options.defer ?? false;
      script.setAttribute("data-shipsite-analytics", "");
      for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
      head.appendChild(script);
    };

    const win = window as Window & typeof globalThis & {
      dataLayer?: unknown[];
      gtag?: (...args: unknown[]) => void;
      clarity?: ClarityFunction;
    };

    if (tags.ga4) {
      win.dataLayer = win.dataLayer || [];
      win.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        win.dataLayer!.push(arguments as unknown as unknown[]);
      } as (...args: unknown[]) => void;
      win.gtag("js", new Date());
      win.gtag("config", tags.ga4);
      append(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
    }

    if (tags.clarity) {
      const clarity: ClarityFunction = win.clarity || function clarityQueue(...args: unknown[]) {
        (clarity.q = clarity.q || []).push(args);
      };
      win.clarity = clarity;
      append(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
    }

    if (tags.gtm) {
      win.dataLayer = win.dataLayer || [];
      win.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      append(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
    }

    if (tags.cloudflare) {
      append("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
      });
    }

    if (tags.plausible?.src) {
      append(
        tags.plausible.src,
        tags.plausible.domain ? { "data-domain": tags.plausible.domain } : {},
        { defer: true },
      );
    }
  }, [tags]);

  return null;
}
