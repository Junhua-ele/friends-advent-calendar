// The about page: who runs the site, what the calendar reads and returns,
// where a friend's words go, and what it leaves out by choice.

import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Faq, RichText, Sections } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

export function AboutPage({ content, config }: { route?: unknown; content?: AnyProps; config?: SiteConfig }) {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const t = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");
  const sections: AnyProps[] = Array.isArray(page.sections) ? page.sections : [];

  return (
    <>
      <SiteHeader config={cfg} currentPath="/about/" />
      <main id="main">
        <div className="wrap">
          <section className="hero">
            <div className="hero__head">
              <h1>{page.h1}</h1>
              <p className="hero__lede">{page.heroText}</p>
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
            <RichText text={`[${t.seePacks}](/pricing/)`} />
          </section>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
