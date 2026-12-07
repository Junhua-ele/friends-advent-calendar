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

type NavLink = { label: string; href: string };
type FooterGroup = { title: string; links: NavLink[] };

function trail(path: string | null | undefined): string {
  if (!path) return "/";
  const clean = path.split("?")[0].split("#")[0];
  return clean.endsWith("/") ? clean : `${clean}/`;
}

type Session = { name: string; email?: string; plan?: string };

// The visitor's session as /api/auth/me answers it: who is signed in, and the
// plan their purchase granted. Until the answer arrives the header shows the
// quiet sign-in link, so a page with the backend missing still reads right.
function useSession(config: SiteConfig) {
  // The site sells a paid plan and keeps visitor accounts (pricing.md), so the
  // sign-in control is part of the header on every page whatever the config
  // says: a visitor who cannot see it cannot sign in or reach their plan. The
  // /api/auth/me call just tells it who is signed in.
  const enabled = true;
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!enabled);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    fetch("/api/auth/me", { credentials: "same-origin", headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: any) => {
        if (!live) return;
        // /api/auth/me answers { signed_in, email, name, sign_in_ready, ... }.
        if (body && body.signed_in && (body.email || body.name || body.user)) {
          const user = body.user ?? {};
          setSession({
            name: body.name || user.name || body.email || user.email || "",
            email: body.email ?? user.email,
            plan: body.plan ?? body.entitlement?.tier_id ?? undefined,
          });
        }
        setReady(true);
      })
      .catch(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, [enabled]);
  return { enabled, ready, session, setSession };
}

// One sign-in control, mounted once, in the header itself: on a desktop it
// sits in the header row after the page links; on a phone it takes its own
// full-width row directly under the header row, so a visitor sees it without
// opening the menu. There is no second copy of the Google link on any page.
function SignInControl({ config }: { config: SiteConfig }) {
  const t = uiStringsFor((config as unknown as { language?: string })?.language ?? "en");
  const { enabled, ready, session, setSession } = useSession(config);
  if (!enabled) return null;
  if (session) {
    const who = session.name || session.email || "";
    // The signed-in line sits beside the Menu button on a phone and in the
    // header row on a desktop; the sign-out button must never depend on the
    // menu being open.
    return (
    <div className="site-signin site-signin--in" data-shipsite-plan={session.plan ?? "free"}>
        <span className="site-signin__who" title={session.email}>
          {t.signedInAs.replace("{name}", who)}
        </span>
        <button
          type="button"
          className="site-signin__out"
          onClick={() => {
            fetch("/api/auth/signout", { method: "POST", credentials: "same-origin" }).then(() => {
              setSession(null);
              window.location.reload();
            });
          }}
        >
          {t.signOut}
        </button>
      </div>
    );
  }
  return (
    <a
      className="site-signin"
      href="/api/auth/google/start"
      data-shipsite-google-login="true"
      aria-busy={ready ? undefined : "false"}
    >
      <span className="site-signin__full">{t.signInWithGoogle}</span>
      {/* The phone header keeps the control in the row at every width, so the
          compact label is what it shows there instead of hiding it. */}
      <span className="site-signin__short">Sign in</span>
    </a>
  );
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
          </nav>
          {/* The sign-in control sits in the header row itself, outside the nav
              panel, so it is visible on every page at every width without
              opening the menu. */}
          <div className="site-signin-slot">
            <SignInControl config={config} />
          </div>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? t.closeMenu : t.menu}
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
          <a href="https://shipsite.ai" rel="noopener">
            Made with ShipSite.ai
          </a>
        </div>
      </div>
    </footer>
  );
}
