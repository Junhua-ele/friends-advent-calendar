// The guide page: what to write behind each door and how long it should be.
// Three sentence skeletons, a length rule and the habits that keep twenty-four
// notes from reading alike — then a way back to the calendar and its packs.

import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Faq, RichText, Sections } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

export function WhatToWritePage({ content, config }: { route?: unknown; content?: AnyProps; config?: SiteConfig }) {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const t = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");
  const sections: AnyProps[] = Array.isArray(page.sections) ? page.sections : [];
  const ctas: AnyProps[] = Array.isArray(page.ctas) ? page.ctas : [];
  const primary = ctas.find((cta) => cta.primary) ?? ctas[0];
  const secondary = ctas.find((cta) => cta !== primary);

  return (
    <>
      <SiteHeader config={cfg} currentPath="/what-to-write/" />
      <main id="main">
        <div className="wrap">
          <section className="hero">
            <div className="hero__head">
              <h1>{page.h1}</h1>
              <p className="hero__lede">{page.heroText}</p>
              {primary || secondary ? (
                <div className="hero__ctas">
                  {primary ? (
                    <a className="btn btn-primary" href={primary.href}>
                      {primary.label}
                    </a>
                  ) : null}
                  {secondary ? (
                    <a className="cta-link" href={secondary.href}>
                      {secondary.label}
                    </a>
                  ) : null}
                </div>
              ) : null}
              {/* When the guide was last read end to end: the skeletons, the
                  length rule and the door habits above are checked as one text. */}
              {typeof page.lastUpdated === "string" ? (
                <p className="hero__updated">
                  Last updated{" "}
                  <time dateTime={page.lastUpdated}>
                    {new Date(`${page.lastUpdated}T12:00:00Z`).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                  </time>
                </p>
              ) : null}
            </div>
          </section>

          <Sections sections={sections} />

          <Faq items={page.faq} title={t.faqTitle} />

          <section className="close-band" id="build">
            <h2>{t.aboutCloseTitle}</h2>
            <p>{t.aboutCloseBody}</p>
            <a className="btn btn-primary" href="/#tool">
              {t.buildAction}
            </a>
            <RichText text={`[${t.seePacks}](/pricing/) or [go back to the calendar tool](/).`} />
          </section>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
