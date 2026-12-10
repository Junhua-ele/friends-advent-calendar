// The pricing page: the free calendar said first, then the three one-time note
// prompt packs side by side — each card its exact name, the price a buyer pays
// today, the price per note and one line on who the size suits — then what
// changes between the packs, the billing questions, and a way back to the tool.

import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { BuyIntent } from "../site/BuyIntent";
import { DataTable, Faq, RichText } from "./PageParts";
import { uiStringsFor } from "../../lib/ui-strings";
import type { SiteConfig } from "../../lib/site-config";

type AnyProps = Record<string, any>;

type Pack = {
  id: string;
  credits: number;
  amount: string;
  per: string;
  bestValue?: boolean;
};

const PACKS: Pack[] = [
  { id: "prompts-20", credits: 20, amount: "$4.99", per: "$0.25" },
  { id: "prompts-45", credits: 45, amount: "$9.99", per: "$0.22", bestValue: true },
  { id: "prompts-100", credits: 100, amount: "$19.99", per: "$0.20" },
];

export function PricingPage({ content, config }: { route?: unknown; content?: AnyProps; config?: SiteConfig }): ReactNode {
  const page = content ?? {};
  const cfg = (config ?? {}) as SiteConfig;
  const t = uiStringsFor((cfg as unknown as { language?: string })?.language ?? "en");
  const sections: AnyProps[] = Array.isArray(page.sections) ? page.sections : [];
  const plans = sections.find((section) => section.id === "plans");
  const comparison = sections.find((section) => section.id === "comparison");
  const rest = sections.filter((section) => !["plans", "comparison", "faq"].includes(section.id));
  const planItems: AnyProps[] = Array.isArray(plans?.items) ? plans.items : [];

  return (
    <BuyIntent where="pricing">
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
            <p className="free-strip__price">
              <strong>{t.freePriceName}</strong>
              <span className="free-strip__amount">{t.freePriceAmount}</span>
            </p>
            <div className="free-strip__body">
              <RichText text={`${t.freeCalendarBody} [What to write behind each door](/what-to-write/) is a free guide of sentence skeletons.`} />
            </div>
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
                <article
                  className="price-card"
                  key={pack.id}
                  data-shipsite-paywall="true"
                  data-shipsite-moment="page"
                  data-shipsite-offer={pack.id}
                >
                  {pack.bestValue ? <p className="badge">{t.bestValue}</p> : null}
                  <h3 className="price-name">{t.packName.replace("{count}", String(pack.credits))}</h3>
                  <p className="price-figure">
                    <span className="price-figure__amount">{pack.amount}</span>
                    <span className="price-figure__unit">{t.paidOnce}</span>
                  </p>
                  <p className="price-per">{t.perNote.replace("{price}", pack.per)}</p>
                  {planItems[index]?.body ? <p className="price-body">{planItems[index].body}</p> : null}
                  <a
                    className="btn btn-primary price-buy"
                    href={`/api/pay/checkout?plan=${pack.id}&offer=${pack.id}`}
                    data-shipsite-checkout="true"
                    data-shipsite-plan={pack.id}
                    data-shipsite-offer={pack.id}
                  >
                    {t.buyPack.replace("{count}", String(pack.credits))}
                  </a>
                </article>
              ))}
            </div>
            <p className="checkout-note">{t.checkoutNote}</p>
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
            <section className="section" id={section.id} key={section.id}>
              <div className="section-head">
                <h2>{section.title}</h2>
                {section.body ? <RichText text={section.body} /> : null}
              </div>
            </section>
          ))}

          <Faq items={page.faq} title={t.faqTitle} id="faq" />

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
    </BuyIntent>
  );
}
