# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-04 · components/native/AdventToolkit.tsx is over 20 000 characters: write_file refuses it whole — change it with edit_file or a python patch script under .cache/. — why: Twenty turns lost edits to the 20 k write_file limit on this file. (from run_108342ac-c36)

## Product decisions
- 2026-12-04 · While the site launches free first, no content cta may carry `"action": "checkout"` (nor product/provider), and no page renders a Sign in or Buy control: /pricing/ lists the three packs with "Coming soon". — why: free_first_entry_points counted content/pricing.json's ctas[0] (action checkout, product prompts-20, provider stripe) as the site's checkout control even though PricingPage never rendered it; the check reads the content's entry points, not only the HTML. (from run_108342ac-c36)
- 2026-12-03 · 门格是 6 列 × 4 行、近正方的门墙（桌面），手机 4 列 × 6 行；不要用「4 列 × 6 行 + 44px 行高」的写法。 — why: 桌面右栏约 700px 宽时，4 列会把门压成 190×44 的扁平色条，读不出「门」；6×4 且 aspect-ratio 约 1/1.04 才能既像门又让输入、按钮、门墙与分享条同处 1440×900 一屏。 (from run_40a881a9-cbf-design)

## Open issues
- 2026-12-03 · 首屏渲染在本设计阶段连续 8 回合 29 次失败于 site_browser_busy:no_free_browser，首页首屏因此从未被像素验证过。 — why: 业主 Cloudflare 账号可并发的浏览器池被占满，不是设计问题；失败不消耗渲染名额，构建/质检阶段在池子空出后应重跑一次首屏渲染再作视觉判断。 (from run_40a881a9-cbf-design)

## Lessons
- 2026-12-04 · A free_first_entry_points line that names a data-shipsite-checkout control can be quoted from a round older than the tree; grep the source, dist and HEAD before editing — on 2026-12-04 all three were clean and no edit wa — why: Removing a control that does not exist would have cost a build check and changed nothing. (from run_108342ac-c36)
