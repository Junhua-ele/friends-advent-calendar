"use client";

// The site's chrome: one header and one footer, shared by every page.
//
// The header keeps the brand on the left, the page links in one short row in
// the middle, and the one action on the right; on a phone the row folds into
// a menu button. The footer carries the site's own groups from
// lib/site-config.json plus the smallprint line, so every page the site
// publishes is reachable without the platform adding a link of its own.

import { useEffect, useRef, useState } from "react";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";

type NavLink = { label: string; href: string };
type FooterGroup = { title: string; links: NavLink[] };

function trail(path: string): string {
  if (!path) return "/";
  const clean = path.split("?")[0].split("#")[0];
  return clean.endsWith("/") ? clean : `${clean}/`;
}

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const t = uiStringsFor((config as unknown as { language?: string })?.language ?? "en");
  const nav = ((config as unknown as { nav?: NavLink[] })?.nav ?? []) as NavLink[];
  const logo = (config as unknown as { brandLogo?: string })?.brandLogo || "/brand/logo.svg";
  const [open, setOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const here = trail(currentPath ?? "/");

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

  return (
    <header className="site-head">
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <div className="site-head__bar">
        <a className="brand" href="/" aria-label={t.brandHome}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="" width={32} height={32} />
          <span>Friends Advent Calendar</span>
        </a>
        <div className="site-head__right">
          <nav className="site-nav" aria-label={t.mainNav} ref={navRef} data-open={open ? "true" : "false"}>
            {nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={trail(item.href) === here ? "page" : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>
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
  const groups = ((config as unknown as { footerGroups?: FooterGroup[] })?.footerGroups ?? []) as FooterGroup[];
  const note = (config as unknown as { footerNote?: string })?.footerNote ?? "";
  return (
    <footer className="site-foot">
      <div className="site-foot__grid">
        <div className="site-foot__brand">
          <p className="site-foot__title">Friends Advent Calendar</p>
          <p>{note}</p>
        </div>
        {groups.map((group) => (
          <div key={group.title}>
            <h2>{group.title}</h2>
            <ul className="site-foot__links">
              {group.links.map((link) => (
                <li key={link.href + link.label}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="site-foot__bottom">
        <span>© {new Date().getFullYear()} Friends Advent Calendar</span>
        <span>{t.doorCountLabel} · {t.monthName}</span>
      </div>
    </footer>
  );
}
