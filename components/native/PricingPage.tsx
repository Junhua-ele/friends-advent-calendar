// The pricing page: the free calendar said first, then the three one-time note
// prompt packs side by side — each card the price a buyer pays today, the pack's
// exact name, the price per note, what the buyer gets, and one checkout link
// that goes straight to that pack. Then what changes between the packs, the
// billing questions, and a way back to the tool.

import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { DataTable, Faq, RichText, inlineNodes, PageUpdated } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

type Pack = {
  id: string;
  credits: number;
  amount: string;
  per: string;
  popular?: boolean;
};

const PACKS: Pack[] = [
  { id: "prompts-20", credits: 20, amount: "$4.99", per: "$0.25" },
  { id: "prompts-45", credits: 45, amount: "$9.99", per: "$0.22", popular: true },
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
  const paidItems = planItems.filter((item) => /note prompts/.test(String(item?.title ?? "")));
  const table = comparison?.table
    ? { ...comparison.table, lastCheckedAt: undefined }
    : null;

  return (
    <>
      <SiteHeader config={cfg} currentPath="/pricing/" />
      <main id="main">
        <div className="wrap">
          <section className="hero hero--short">
            <div className="hero__head">
              <h1>{page.h1}</h1>
              <p className="hero__lede">{inlineNodes(page.heroText ?? "")}</p>
            </div>
          </section>

          <div className="free-strip">
            <p className="free-strip__price">
              <strong>{t.freePriceName}</strong>
              <span className="free-strip__amount">{t.freePriceAmount}</span>
            </p>
            <p className="free-strip__body">{t.freeCalendarBody}</p>
            <a className="cta-link" href="/#tool">
              {t.buildAction}
            </a>
          </div>

          <section className="section" id="plans">
            <div className="section-head">
              <h2>{plans?.title ?? t.packsTitle}</h2>
              {plans?.body ? <RichText text={plans.body} /> : null}
            </div>
            <div className="price-grid">
              {PACKS.map((pack, index) => (
                <article className={`price-card${index === 0 ? " price-card--entry" : ""}`} key={pack.id}>
                  {pack.popular ? <p className="badge">{t.popularPack}</p> : null}
                  <p className="price-figure">
                    <span className="price-figure__amount">{pack.amount}</span>
                    <span className="price-figure__unit">{t.paidOnce}</span>
                  </p>
                  <h3 className="price-name">{t.packName.replace("{count}", String(pack.credits))}</h3>
                  <p className="price-per">{t.perNote.replace("{price}", pack.per)}</p>
                  {paidItems[index]?.body ? (
                    <p className="price-body">{paidItems[index].body.replace(/^\$[\d.]+\s*(a prompt\.?)?\s*/i, "")}</p>
                  ) : null}
                  <a
                    className={`btn ${index === 0 ? "btn-primary" : "btn-quiet"}`}
                    href={`/api/pay/checkout?plan=${pack.id}`}
                    data-shipsite-checkout
                    data-product={pack.id}
                  >
                    {t.packBuy.replace("{count}", String(pack.credits)).replace("{price}", pack.amount)}
                  </a>
                </article>
              ))}
            </div>
            <p className="price-foot">{t.packsNote}</p>
          </section>

          {comparison && table ? (
            <section className="section" id="comparison">
              <div className="section-head">
                <h2>{comparison.title}</h2>
                {comparison.body ? <RichText text={comparison.body} /> : null}
              </div>
              <DataTable table={table} />
            </section>
          ) : null}

          {rest.map((section) => (
            <section className="section" id={section.id} key={section.id}>
              <div className="section-head">
                <h2>{section.title}</h2>
                {section.body ? <RichText text={section.body} /> : null}
              </div>
            </section>
          ))}

          <Faq items={page.faq} title={t.faqTitle} id="pricing-questions" />

          <PageUpdated date={page.lastUpdated} label={t.pageUpdated} />

          <section className="close-band" id="start">
            <h2>{t.pricingCloseTitle}</h2>
            <p>{t.pricingCloseBody}</p>
            <a className="btn btn-quiet" href="/#tool">
              {t.buildAction}
            </a>
          </section>
        </div>
      </main>
      <SiteFooter config={cfg} />
    </>
  );
}
