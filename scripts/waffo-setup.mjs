// Creates (once) the site's Waffo store and its three one-time note-prompt
// products, tagged so later runs and QA can find them:
//   metadata.shipsite_project_id, metadata.shipsite_tier_id
// Run with the owner's Waffo keys in the environment:
//   WAFFO_ENV=test node scripts/waffo-setup.mjs     (preview: PAYMENT_TEST_*)
//   WAFFO_ENV=prod node scripts/waffo-setup.mjs     (production: PAYMENT_*)
// It looks everything up first and reuses what matches; it never edits a price.
import { WaffoPancake } from "@waffo/pancake-ts";

const envName = process.env.WAFFO_ENV === "prod" ? "prod" : "test";
const prefix = envName === "prod" ? "SHIPSITE_SECRET_PAYMENT_" : "SHIPSITE_SECRET_PAYMENT_TEST_";
const client = new WaffoPancake({
  merchantId: process.env[prefix + "MERCHANT_ID"],
  privateKey: process.env[prefix + "PRIVATE_KEY"],
  environment: envName,
});
const projectId = process.env.SHIPSITE_PROJECT_ID;
const siteUrl = process.env.SHIPSITE_SITE_URL || "https://friendsadventcalendartool.com";

const TIERS = [
  { id: "prompts-20", name: "20 note prompts", amount: "4.99" },
  { id: "prompts-45", name: "45 note prompts", amount: "9.99" },
  { id: "prompts-100", name: "100 note prompts", amount: "19.99" },
];

const gql = async (query, variables) => (await client.graphql.query({ query, variables }))?.data;

const stores = await gql("{ stores { id name status } }");
let store = (stores?.stores ?? []).find((s) => /friends advent/i.test(s.name));
if (!store) {
  const { store: created } = await client.stores.create({
    name: "Friends Advent Calendar Tool",
    supportEmail: "hello@friendsadventcalendartool.com",
    website: siteUrl,
  });
  store = created;
  console.log("store created", store.id);
} else {
  console.log("store reused", store.id);
}

const existing = await gql(
  `query ($id: String!) { store(id: $id) { onetimeProducts { id name metadata prices { currency priceInfo { amount } } } } }`,
  { id: store.id }
);
const products = existing?.store?.onetimeProducts ?? [];

// In live mode Waffo publishes a new product from its test-mode version: the
// product is created (and priced) in the test environment first, then published
// into live with the prod key. A live list shows products already published.
for (const tier of TIERS) {
  const match = products.find((p) => p.metadata?.shipsite_tier_id === tier.id);
  if (match) {
    if (envName === "prod") {
      try {
        const published = await client.onetimeProducts.publish({ id: match.id });
        console.log("product published (live)", tier.id, (published?.product ?? published)?.id ?? match.id);
      } catch (error) {
        console.log("product publish failed", tier.id, (error?.errors ?? [{ message: String(error) }])[0]?.message);
      }
      continue;
    }
    console.log("product reused", tier.id, match.id);
    continue;
  }
  if (envName === "prod") {
    console.log("product not in live yet", tier.id, "- run WAFFO_ENV=test first, then this again");
    continue;
  }
  const { product } = await client.onetimeProducts.create({
    storeId: store.id,
    name: tier.name,
    description: `${tier.name} for a Friends Advent Calendar: cloud-written note text, paid once, never expires.`,
    prices: { USD: { amount: tier.amount, taxCategory: "digital_goods" } },
    successUrl: `${siteUrl}/pricing/?purchase=done`,
    metadata: { shipsite_project_id: projectId, shipsite_tier_id: tier.id },
  });
  console.log("product created (test)", tier.id, product.id);
}

console.log("done", envName, store.id);
