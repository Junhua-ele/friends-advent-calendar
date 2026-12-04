// The pricing page: three one-time note prompt packs side by side, the big
// figure on each the price a buyer pays today, its price per note under it,
// the free calendar said once above them, one comparison, the questions and
// a way back to the tool.

import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { DataTable, Faq, RichText, SectionBlock } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

type Pack = {
  id: string;
  credits: number;
  amount: string;
  per: string;
  featured?: boolean;
};

const PACKS: Pack[] = [
  { id: "prompts-20", credits: 20, amount: "$4.99", per: "$0.25" },
  { id: "prompts-45", credits: 45, amount: "$9.99", per: "$0.22", featured: true },
  { id: "prompts-100", credits: 100, amount: "$19.99", per: "$0.20" },
];

export function PricingPage({ content, config }: { route?: unknown; content?: AnyProps; config?: SiteConfig }): ReactNode {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const t = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");
  const sections: AnyProps[] = Array.isArray(page.sections) ? page.sections : [];
  const plans = sections.find((section) => section.id === "plans");
  const comparison = sections.find((section) => section.id === "comparison");
  const rest = sections.filter((section) => !["plans", "comparison"].includes(section.id));
  const planItems: AnyProps[] = Array.isArray(plans?.items) ? plans.items : [];
  return (
    <>
      <SiteHeader config={cfg} currentPath="/pricing/" />
      <main id="main">
        <div className="wrap">
          <section className="hero">
            <div className="hero__head">
              <h1>{page.h1}</h1>
              <p className="hero__lede">{page.heroText}</p>
            </div>
          </section>

          <div className="free-strip">
            <p>
              <strong>{t.freeCalendarTitle}</strong> {t.freeCalendarBody}
            </p>
            <a className="cta-link" href="/#tool">
              {t.buildAction}
            </a>
          </div>

          <section className="section section--tight" id="plans">
            <div className="section-head">
              <h2>{plans?.title ?? t.packsTitle}</h2>
              {plans?.body ? <RichText text={plans.body} /> : null}
            </div>
            <div className="price-grid">
              {PACKS.map((pack, index) => (
                <article className={`price-card${pack.featured ? " price-card--featured" : ""}`} key={pack.id}>
                  <h3 className="price-figure">
                    <span className="price-figure__amount">{pack.amount}</span>
                    <span className="price-figure__unit">{t.paidOnce}</span>
                  </h3>
                  <p className="price-name">
                    {t.packName.replace("{count}", String(pack.credits))}
                    {pack.featured ? <span className="badge">{t.bestValue}</span> : null}
                  </p>
                  <p className="price-per">{t.perNote.replace("{price}", pack.per)}</p>
                  {planItems[index]?.body ? <p>{planItems[index].body}</p> : null}
                  <ul className="price-list">
                    <li>{t.packBulletNotes.replace("{count}", String(pack.credits))}</li>
                    <li>{t.packBulletOnce}</li>
                    <li>{t.packBulletFile}</li>
                  </ul>
                  <span className="soon">{t.soonLabel}</span>
                </article>
              ))}
            </div>
            <p className="soon-note">{t.soonNote}</p>
          </section>

          {comparison ? (
            <section className="section" id="comparison">
              <div className="section-head">
                <h2>{comparison.title}</h2>
                {comparison.body ? <RichText text={comparison.body} /> : null}
              </div>
              <DataTable table={comparison.table} />
            </section>
          ) : null}

          {rest.map((section) => (
            <SectionBlock key={section.id} section={section} />
          ))}

          <Faq items={page.faq} title={t.faqTitle} />

          <section className="close-band" id="start">
            <h2>{t.pricingCloseTitle}</h2>
            <p>{t.pricingCloseBody}</p>
            <a className="btn btn-primary" href="/#tool">
              {t.buildAction}
            </a>
          </section>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
