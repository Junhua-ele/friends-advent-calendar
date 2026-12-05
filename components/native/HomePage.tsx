// The home page: the calendar builder is the first screen's subject. The
// headline and one sentence introduce it, the four tools of the calendar sit
// in one card, and the sections below answer what the calendar does, how it
// works, what it leaves out and how to start — in the copy's own order.

import * as ToolModule from "./AdventToolkit";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { BuyIntent } from "../site/BuyIntent";
import { Faq, RichText, Sections } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

const CalendarTool =
  ((ToolModule as AnyProps).default as React.ComponentType<{ strings: unknown }> | undefined) ??
  ((ToolModule as AnyProps).AdventToolkit as React.ComponentType<{ strings: unknown }>);

export function HomePage({ content, config }: { route?: unknown; content?: AnyProps; config?: SiteConfig }) {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const strings = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");
  const sections: AnyProps[] = Array.isArray(page.sections) ? page.sections : [];
  const ctas: AnyProps[] = Array.isArray(page.ctas) ? page.ctas : [];
  const primary = ctas.find((cta) => cta.primary) ?? ctas[0];
  const secondary = ctas.filter((cta) => cta !== primary);
  const closing = sections.find((section) => section.id === "close");
  const routes: AnyProps[] = Array.isArray((cfg as AnyProps).routes) ? (cfg as AnyProps).routes : [];
  const updated: string = routes.find((route) => route.path === "/")?.lastModified ?? "";
  const updatedLabel = updated
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${updated}T12:00:00Z`))
    : "";

  return (
    <BuyIntent where="home">
      <SiteHeader config={cfg} currentPath="/" />
      <main id="main">
        <div className="wrap">
          <section className="hero">
            <div className="hero__head">
              <h1>{page.h1}</h1>
              <p className="hero__lede">{page.description}</p>
              <div className="hero__ctas">
                <a className="cta-link" href="#tool">
                  {primary?.label ?? strings.buildAction}
                </a>
                {secondary.map((cta) => (
                  <a className="cta-link" key={cta.href} href={cta.href}>
                    {cta.label}
                  </a>
                ))}
              </div>
            </div>
          </section>
        </div>

        <div className="wrap" id="tool">
          <CalendarTool strings={strings} />
          {page.heroText ? <p className="tool-lede">{page.heroText}</p> : null}
        </div>

        <div className="wrap">
          <Sections sections={sections} skip={["tool", "close"]} />
          <Faq items={page.faq} title={strings.faqTitle} />
          {closing ? (
            <section className="close-band" id="close">
              <h2>{closing.title}</h2>
              <RichText text={closing.body} />
              <a className="btn btn-primary" href="#tool">
                {closing.cta?.label ?? strings.buildAction}
              </a>
            </section>
          ) : null}
          {updated ? (
            <p className="page-updated">
              {strings.pageUpdated} <time dateTime={updated}>{updatedLabel}</time>
            </p>
          ) : null}
        </div>
      </main>
      <SiteFooter config={cfg} />
    </BuyIntent>
  );
}
