"use client";

// The site's chrome: one header and one footer, shared by every page.
//
// The header keeps the brand on the left, the page links grouped close in the
// middle, and the menu button on the right for a phone. The footer carries the
// site's own groups from lib/site-config.json plus the smallprint line, so
// every page the site publishes is reachable without a link the platform adds.

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";
import { AccountArea } from "../AccountArea";
import { installFunnel, track } from "../../lib/events";

type NavLink = { label: string; href: string };
type FooterGroup = { title: string; links: NavLink[] };

function trail(path: string | null | undefined): string {
  if (!path) return "/";
  const clean = path.split("?")[0].split("#")[0];
  return clean.endsWith("/") ? clean : `${clean}/`;
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const t = uiStringsFor((config as unknown as { language?: string })?.language ?? "en");
  const pathname = usePathname();
  const here = trail(pathname ?? currentPath ?? "/");
  const nav = config.nav ?? [];
  const brandLogo = config.brandLogo || "/brand/logo.svg";
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [here]);

  // The site's own analytics: one entrance event per visit, the selling
  // funnel's delegate, and one price_view when a page shows prices.
  useEffect(() => {
    installFunnel();
    track("page_view", { path: here });
    const priced = document.querySelector("[data-shipsite-checkout], .price-figure");
    if (priced) track("price_view", { path: here });
  }, [here]);

  return (
    <header className="site-head">
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <div className="site-head__bar wrap">
        <a className="brand" href="/" aria-label={t.brandHome}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-logo" src={brandLogo} alt="" width={32} height={32} />
          <span>{t.brandName}</span>
        </a>
        <div className="site-head__right">
          <nav
            className="site-nav"
            id="site-nav"
            aria-label={t.mainNav}
            ref={navRef}
            data-open={open ? "true" : "false"}
          >
            {nav.map((item: NavLink) => (
              <a key={item.href} href={item.href} aria-current={trail(item.href) === here ? "page" : undefined}>
                {item.label}
              </a>
            ))}
            <div className="site-nav__account">
              <AccountArea layout="list" />
            </div>
          </nav>
          <div className="site-head__account">
            <AccountArea />
          </div>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? t.closeMenu : t.openMenu}
          </button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const t = uiStringsFor((config as unknown as { language?: string })?.language ?? "en");
  const groups = config.footerGroups ?? [];
  const note = (config as unknown as { footerNote?: string })?.footerNote ?? "";
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div className="site-foot__grid">
          <div className="site-foot__brand">
            <p className="site-foot__title">{t.brandName}</p>
            <p>{note}</p>
          </div>
          {groups.map((group: FooterGroup) => (
            <div key={group.title}>
              <h2>{group.title}</h2>
              <ul className="site-foot__links">
                {group.links.map((link: NavLink) => (
                  <li key={link.href + link.label}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="site-foot__bottom">
          <span>© {t.year} {t.brandName}</span>
          <span>
            {t.doorCountLabel} · {t.monthName}
          </span>
        </div>
      </div>
    </footer>
  );
}
