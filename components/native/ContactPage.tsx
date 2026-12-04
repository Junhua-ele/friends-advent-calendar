// The contact page: the form is the first thing on the page, and the sections
// below say what to include in a message, so a visitor can send one without
// reading first.

import { ContactForm } from "./ContactForm";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Faq, Sections, inlineNodes } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

export function ContactPage({ content, config }: { route?: unknown; content?: AnyProps; config?: SiteConfig }) {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const t = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");

  return (
    <>
      <SiteHeader config={cfg} currentPath="/contact/" />
      <main id="main">
        <div className="wrap">
          <section className="hero">
            <div className="hero__head">
              <h1>{page.h1}</h1>
              <p className="hero__lede">{page.heroText}</p>
            </div>
          </section>

          <div className="contact-grid">
            <ContactForm labels={t} />
            <div className="contact-aside">
              <h2>{t.contactAsideTitle}</h2>
              <p>{inlineNodes(t.contactAsideBody)}</p>
            </div>
          </div>

          <Sections sections={page.sections} />

          <Faq items={page.faq} title={t.faqTitle} />
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
