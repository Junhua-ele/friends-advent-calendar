// A legal document page: privacy, terms and refunds are one kind of page, so
// they share this reading column and nothing else of the site's composition.

import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { DataTable, RichText } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

export function LegalDoc({
  content,
  config,
  currentPath,
}: {
  content?: AnyProps;
  config?: SiteConfig;
  currentPath: string;
}) {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const t = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");
  const sections: AnyProps[] = Array.isArray(page.sections) ? page.sections : [];

  return (
    <>
      <SiteHeader config={cfg} currentPath={currentPath} />
      <main id="main">
        <div className="wrap">
          <article className="doc">
            <header className="doc__head">
              <h1>{page.h1}</h1>
              <div className="lead">
                <RichText text={page.heroText} />
              </div>
            </header>
            {sections.map((section) => (
              <section className="doc-section" id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                <RichText text={section.body} />
                {Array.isArray(section.items) && section.items.length ? (
                  <ul>
                    {section.items.map((item: AnyProps | string, index: number) => (
                      <li key={index}>{typeof item === "string" ? item : item.title ? `${item.title}: ${item.body ?? ""}` : item.body}</li>
                    ))}
                  </ul>
                ) : null}
                {section.table ? <DataTable table={section.table} /> : null}
              </section>
            ))}
            <p className="section section--tight">
              <a className="cta-link" href="/#tool">
                {t.buildAction}
              </a>
            </p>
          </article>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
