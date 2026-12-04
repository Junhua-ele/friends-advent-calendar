# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-04 · Never ship a tool on / without the platform's real-use markers: a [data-capability="…"] wrapper, a data-shipsite-example control inside it plus a data-shipsite-example-credit element, and data-jtbd-action (or className " — why: Two QA rounds blocked on markers the source never had (grep -rn "data-shipsite-example" app components empty, 0 DOM matches; seal/prompt run buttons action=missing), while the tools themselves worked end to end — verify-live.mjs:122 and QA's primary-action ste (from run_1664c8e3-e4b-infra-qa)
- 2026-12-04 · components/native/AdventToolkit.tsx is over 20 000 characters: write_file refuses it whole — change it with edit_file or a python patch script under .cache/. — why: Twenty turns lost edits to the 20 k write_file limit on this file. (from run_108342ac-c36)

## Product decisions
- 2026-12-04 · Maker chose build: On / (Friends Advent Calendar), door-open works again in Chromium and WebKit at 1440 and 390, and the tool keeps every earlier promise. (1) Restore the door-ope — why: The blocker is in the built page, not the plan: tool-specs.json declares door-open with a file input and its acceptance, the PRD matches the per-friend cap (prd.md:56,71,82) and strategy diff-3 promises the owner sets it (memory m1webp alre (from run_c316209c-052-infra-qa)
- 2026-12-04 · The first screen and the seal/fill area must plainly say that notes are sealed in the friend's own browser, the server never receives the words, and the reply link carries the sealed note back (diff-1). — why: strategy diff-1 promises a no-server note proof; QA's differentiation check on ver_c316209c-052 found the promise unstated in the visible copy (partial, routed to copy — patched in the repair). (from run_c316209c-052-infra-qa)
- 2026-12-04 · Analytics ids live only in lib/site-config.json `analyticsTags` (currently clarity znlgqgnd87); components/site/AnalyticsTags.tsx (mounted once in PageRenderer, renders null) appends GA4/Clarity/Cloudflare/Plausible from — why: The repair brief: Shipsite keeps analyticsTags current from the owner's settings, so an id change must need no code; a preview must not write into the owner's analytics accounts. Vendor hosts are allowed in scripts/csp-script-hosts.mjs and land in dist/__ships (from run_b153c468-d2a)
- 2026-12-04 · Doors per person: default three (the competitor's level, prd.md's parity row) but the owner can change it, and the chosen number rides in the share link and is enforced in the seal flow — never a fixed three. — why: strategy.md diff-3 promises "每人写几扇门由主人自己定" while prd.md only matched the competitor at three; QA's differentiation check (diff-3 missing) reads it as the promise, so the fix is build, not a re-plan. (from run_108342ac-c36-infra-qa)
- 2026-12-04 · While the site launches free first, no content cta may carry `"action": "checkout"` (nor product/provider), and no page renders a Sign in or Buy control: /pricing/ lists the three packs with "Coming soon". — why: free_first_entry_points counted content/pricing.json's ctas[0] (action checkout, product prompts-20, provider stripe) as the site's checkout control even though PricingPage never rendered it; the check reads the content's entry points, not only the HTML. (from run_108342ac-c36)
- 2026-12-03 · 门格是 6 列 × 4 行、近正方的门墙（桌面），手机 4 列 × 6 行；不要用「4 列 × 6 行 + 44px 行高」的写法。 — why: 桌面右栏约 700px 宽时，4 列会把门压成 190×44 的扁平色条，读不出「门」；6×4 且 aspect-ratio 约 1/1.04 才能既像门又让输入、按钮、门墙与分享条同处 1440×900 一屏。 (from run_40a881a9-cbf-design)

## Open issues
_(none yet)_

## Lessons
- 2026-12-04 · lib/example-credit.ts: the doc comment and the grant wording must agree — a credit's rights line is bent to its own sample (calendar, opened calendar, note, lines) so no two credits print one claim twice, and only the op — why: /:content-repetition flags "the same claim in other words" in rendered paragraphs, not only identical sentences; sharing one grant across all four EXAMPLE_CREDITS was measured as a repeat. (from run_843538eb-047)
- 2026-12-04 · The platform's real-use run uploads a large unrelated document (~1.5 MB, nist-csf-2.pdf) into door-open: the tool must read files of that size without a size cap and answer a file that is not a Friends calendar with a pl — why: run_c316209c-052-infra-qa blocked twice on exactly this (real-use-run:door-open, real-use-regressed:door-open:run), and the last build's example-markup change was what broke the run the live version passed. (from run_c316209c-052-infra-qa)
- 2026-12-04 · D24 example credits need a licence stated in rendered text: each example control carries data-shipsite-example inside its own [data-capability] subtree, and a data-shipsite-example-credit element names the work title, th — why: QA blocked twice on this: run_1664c8e3 fixed only the calendar-builder control, then run_dda15d46-999 found the door-open "Use an example calendar" sample with no marker and a credit naming no licence in Chromium and WebKit (done-criteria.md:306 requires CC0/C (from run_dda15d46-999-infra-qa)
- 2026-12-04 · A reply link's #r= must carry only owner-key ciphertext; a fresh browser with no calendar must never print a note before its December date, and nothing may be requested after load. — why: QA decoded #r= to plaintext JSON {"d":7,"t":"…"} and a new browser showed door 7's note on 4 December — it breaks the primary "no server holds a note" promise (diff-1), which the whole site is sold on. (from run_108342ac-c36-infra-qa)
- 2026-12-04 · A free_first_entry_points line that names a data-shipsite-checkout control can be quoted from a round older than the tree; grep the source, dist and HEAD before editing — on 2026-12-04 all three were clean and no edit wa — why: Removing a control that does not exist would have cost a build check and changed nothing. (from run_108342ac-c36)
