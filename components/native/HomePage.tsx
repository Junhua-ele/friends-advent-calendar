// The home page: the calendar builder is the first screen's subject. The
// headline and one sentence introduce it, the four tools of the calendar sit
// in one card, and the sections below answer what the calendar does, how it
// works, what it leaves out and how to start — in the copy's own order.

import * as ToolModule from "./AdventToolkit";
import { HeroCta } from "./HeroCta";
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
  const closing = sections.find((section) => section.id === "close");
  const routes: AnyProps[] = Array.isArray((cfg as AnyProps).routes) ? (cfg as AnyProps).routes : [];
  const updated: string = routes.find((route) => route.path === "/")?.lastModified ?? "";
  const heroCta = (page.heroCta as AnyProps | undefined) ?? { label: strings.buildAction, href: "#tool" };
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
              {/* The phrase stays whole; on a phone it breaks after the name
                  (h1Lead) so the headline holds two lines. */}
              <h1>
                {page.h1Lead && page.h1Tail ? (
                  <>
                    <span className="h1-lead">{page.h1Lead}</span>{" "}
                    <span className="h1-tail">{page.h1Tail}</span>
                  </>
                ) : (
                  page.h1
                )}
              </h1>
              <p className="hero__lede hero__benefit">{page.heroBenefit || page.description}</p>
              <HeroCta label={heroCta.label ?? strings.buildAction} href={heroCta.href ?? "#tool"} />
              <p className="hero__reassure">{strings.heroReassure}</p>
            </div>
          </section>
        </div>

        {/* The tool sits directly under the headline, so the builder is the first screen's subject. */}
        <div className="tool-band">
          <div className="wrap">
            <div id="tool">
              <CalendarTool strings={strings} />
            </div>
          </div>
        </div>

        {page.heroText ? (
          <div className="wrap">
            <details className="hero__more">
              <summary>More about the calendar</summary>
              <p className="hero__more-text">{page.heroText}</p>
            </details>
          </div>
        ) : null}

        <div className="wrap">
          <Sections sections={sections} skip={["tool", "close"]} />
          <Faq items={page.faq} title={strings.faqTitle} />
          {closing ? (
            <section className="close-band wrap" id="close">
              <div className="close-band__card">
                <h2>{closing.title}</h2>
                <RichText text={closing.body} />
                <a className="btn btn-primary" href="#tool">
                  {closing.cta?.label ?? strings.buildAction}
                </a>
              </div>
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
