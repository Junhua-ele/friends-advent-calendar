// The home page: the calendar builder is the first screen's subject. The
// headline and one sentence introduce it, the four tools of the calendar sit
// in one card, and the sections below answer what the calendar does, how it
// works, what it leaves out and how to start — in the copy's own order.

import * as ToolModule from "./AdventToolkit";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Faq, RichText, SectionBlock } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import { DOOR_COUNT } from "../../lib/advent";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

const CalendarTool =
  ((ToolModule as AnyProps).default as React.ComponentType<{ strings: unknown }> | undefined) ??
  ((ToolModule as AnyProps).AdventToolkit as React.ComponentType<{ strings: unknown }>);

/** The calendar's wall, drawn from the real count: 24 doors, one a day. */
function DoorCalendarFigure() {
  const days = Array.from({ length: DOOR_COUNT }, (_, index) => index + 1);
  const open = 6;
  return (
    <figure className="figure figure--calendar">
      <div className="cal-figure" role="img" aria-label={`A calendar wall of ${DOOR_COUNT} doors, one for each day from December 1 to 24; door ${open} is open`}>
        {days.map((day) => (
          <span
            key={day}
            className={`cal-figure__door${day === open ? " cal-figure__door--open" : ""}`}
            aria-hidden="true"
          >
            {day}
          </span>
        ))}
      </div>
      <figcaption>
        A calendar is {DOOR_COUNT} doors, one for each day from December 1 to 24. {`Door ${open}`} is the one
        that is open today; the rest stay sealed until their date, and each one holds the friend's note and
        sticker behind the wall the calendar was built with.
      </figcaption>
    </figure>
  );
}

export function HomePage({ content, config }: { route?: unknown; content?: AnyProps; config?: SiteConfig }) {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const strings = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");
  const sections: AnyProps[] = Array.isArray(page.sections) ? page.sections : [];
  const ordered = sections.filter((section) => !["tool", "close"].includes(section.id));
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
    <>
      <SiteHeader config={cfg} currentPath="/" />
      <main id="main">
        <div className="wrap">
          <section className="hero">
            <div className="hero__head">
              <h1>{page.h1}</h1>
              <p className="hero__lede">{page.description}</p>
            </div>
          </section>
        </div>

        <div className="wrap" id="tool">
          <CalendarTool strings={strings} />
        </div>

        <div className="wrap">
          {page.heroText ? <p className="tool-lede">{page.heroText}</p> : null}
          {ordered.slice(0, 2).map((section) => (
            <SectionBlock key={section.id} section={section} />
          ))}
          <DoorCalendarFigure />
          {ordered.slice(2).map((section) => (
            <SectionBlock key={section.id} section={section} />
          ))}
          <Faq items={page.faq} title={strings.faqTitle} />
          {closing ? (
            <section className="close-band" id="close">
              <h2>{closing.title}</h2>
              <RichText text={closing.body} />
              <a className="btn btn-primary" href="#tool">
                {strings.buildAction}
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
    </>
  );
}
