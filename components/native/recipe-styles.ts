// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>;
// the platform ships no stylesheet of its own, so the site's look is this
// recipe and the styles its engineer writes. Rules that fetch, execute or
// cover the page are not allowed in it.
//
// This file carries the design's tokens and the base element rules only.
// The header, footer, tool, cards and page layouts live in app/globals.css, so
// the two sheets never fight over the same class (a recipe rule loaded after
// the page sheet used to win the cascade and put the phone nav over the h1).
export const recipeStyles: string = [
  ":root{--background:#0e3134;--surface:#16464a;--surface-2:#1d565b;--text:#f3ede0;--muted:#a9c6bd;--accent:#e9b44c;--accent-hover:#f2c368;--accent-press:#d9a43c;--on-accent:#0e3134;--paper:#f3ede0;--ink:#0e3134;--edge:#58989d;--radius-card:14px;--radius-control:10px;--radius-door:3px;--space-related:.6rem;--space-group:1.25rem;--space-section:clamp(3.5rem,7vw,6rem);--width:1200px;--ease:cubic-bezier(.22,.61,.36,1);--font-head:\"Besley\",Georgia,\"Times New Roman\",serif;--font-body:\"Instrument Sans\",system-ui,-apple-system,\"Segoe UI\",sans-serif}",
  "*,*::before,*::after{box-sizing:border-box}",
  "html{background:var(--background);color-scheme:dark}",
  "body{margin:0;background:var(--background);color:var(--text);font:400 17px/1.62 var(--font-body)}",
  ".wrap{max-width:var(--width);margin-inline:auto;padding-inline:clamp(16px,4vw,32px)}",
  "h1,h2,h3{font-family:var(--font-head);font-weight:600;letter-spacing:-.012em;margin:0;text-wrap:balance}",
  "h1{font-size:clamp(1.75rem,4.4vw,2.625rem);line-height:1.08}",
  "h2{font-size:clamp(1.375rem,1.9vw,1.5625rem);line-height:1.18}",
  "h3{font-size:1.25rem;line-height:1.3}",
  "p,li{text-wrap:pretty}",
  "p{margin:0 0 var(--space-group)}",
  ".lede{max-width:68ch;font-size:1rem;line-height:1.56}",
  ".small,.fine{font-size:.8125rem;line-height:1.5;color:var(--muted)}",
  "a{color:var(--text);text-underline-offset:3px}",
  "a:hover{color:var(--accent)}",
  ":focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}",
  ".inline-link{display:inline-block;min-height:24px;color:var(--text);text-decoration:underline;text-underline-offset:3px}",
  ".inline-link:hover{color:var(--accent)}",
  /* buttons: one family, words centred inside the box, one filled primary */
  "button,.btn{font:inherit;color:inherit;cursor:pointer}",
  ".btn,.primary,.btn-primary,.btn-secondary,.ghost{display:inline-flex;align-items:center;justify-content:center;gap:.45rem;max-width:100%;min-height:44px;padding:.75rem 1.25rem;border-radius:var(--radius-control);text-align:center;text-decoration:none;line-height:1.25}",
  ".btn-primary,.primary{min-height:52px;padding-inline:1.5rem;border:0;background:var(--accent);color:var(--on-accent);font:600 1.0625rem/1.25 var(--font-body);transition:background .18s var(--ease),transform .12s var(--ease)}",
  ".btn-primary:hover,.primary:hover{background:var(--accent-hover);color:var(--on-accent)}",
  ".btn-primary:active,.primary:active{background:var(--accent-press);transform:translateY(1px)}",
  ".btn-primary:focus-visible,.primary:focus-visible{outline:2px solid var(--text);outline-offset:3px}",
  ".btn-primary[aria-disabled=\"true\"],.primary[aria-disabled=\"true\"]{background:#3f5f5c;color:#cfe0da;cursor:pointer}",
  ".btn-primary:disabled,.primary:disabled{background:#3f5f5c;color:#cfe0da;cursor:not-allowed}",
  ".btn--full{display:flex;width:100%}",
  ".btn-secondary,.ghost{border:1.5px solid var(--edge);background:transparent;color:var(--text);font:500 .9375rem/1.25 var(--font-body)}",
  ".btn-secondary:hover,.ghost:hover{background:var(--surface-2);color:var(--text)}",
  ".btn-secondary:active,.ghost:active{background:#26696f}",
  ".btn-secondary:disabled,.ghost:disabled{color:#8fb0ab;border-color:#2f5f63;cursor:not-allowed}",
  /* fields */
  "input[type=\"text\"],input[type=\"email\"],input[type=\"search\"],input[type=\"number\"],textarea,.field{width:100%;min-height:48px;padding:.75rem .875rem;background:#0b2a2c;color:var(--text);border:1.5px solid var(--edge);border-radius:var(--radius-control);font:500 1rem/1.4 var(--font-body)}",
  ".field::placeholder,input::placeholder,textarea::placeholder{color:#8fb0ab}",
  ".field:hover,input[type=\"text\"]:hover,input[type=\"email\"]:hover,textarea:hover{border-color:#7fb3b7}",
  ".field:focus,input[type=\"text\"]:focus,input[type=\"email\"]:focus,textarea:focus{border-color:var(--accent);outline:2px solid var(--accent);outline-offset:2px}",
  ".select-wrap{position:relative}",
  "select,.select{appearance:none;-webkit-appearance:none;width:100%;min-height:48px;padding:.75rem 2.5rem .75rem .875rem;background:#0b2a2c;color:var(--text);border:1.5px solid var(--edge);border-radius:var(--radius-control);font:500 1rem/1.4 var(--font-body);cursor:pointer}",
  ".select-arrow{position:absolute;right:1rem;top:50%;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid var(--muted);transform:translateY(-50%);pointer-events:none}",
  "select:hover,.select:hover{border-color:#7fb3b7}",
  "select:focus,.select:focus{border-color:var(--accent);outline:2px solid var(--accent);outline-offset:2px}",
  "select:disabled,.select:disabled{background:#123638;color:#8fb0ab;border-color:#2f5f63;cursor:not-allowed}",
  "input[type=\"range\"],.range{width:100%;min-height:44px;accent-color:var(--accent);background:transparent}",
  "input[type=\"range\"]:focus-visible,.range:focus-visible{outline:2px solid var(--accent);outline-offset:4px}",
  /* card surface (layout of a given card is globals.css's job) */
  ".card{min-width:0;background:var(--surface);border-radius:var(--radius-card);padding:clamp(1.125rem,2.2vw,1.375rem)}",
  /* the door wall: the design's signature object */
  ".doors{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.4375rem;align-content:start}",
  ".door{position:relative;overflow:hidden;display:grid;place-items:center;width:100%;aspect-ratio:1/1.04;min-height:44px;border:0;border-radius:var(--radius-door);font:600 1.25rem/1 var(--font-head);font-variant-numeric:tabular-nums;transition:transform .18s var(--ease),background .18s var(--ease)}",
  ".door::after{content:\"\";position:absolute;top:0;right:0;width:0;height:0;border-top:11px solid rgba(0,0,0,.16);border-left:11px solid transparent}",
  ".doors[data-style=\"paper\"] .door{background:var(--paper);color:var(--ink)}",
  ".doors[data-style=\"midnight\"] .door{background:#2a6f74;color:var(--paper)}",
  ".doors[data-style=\"spruce\"] .door{background:#1f5b52;color:var(--paper)}",
  ".door:hover{transform:translateY(-2px) rotate(-1.5deg)}",
  "@media (prefers-reduced-motion:reduce){.door:hover{transform:none}}",
  "@media (max-width:680px){.doors{grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(6,minmax(46px,1fr))}.door{aspect-ratio:1/1.06}}",
].join("\n");
