"use client";

// The credit that sits beside an example control: the work's title, its maker,
// a source link and the licence by name and version, in words a visitor reads.
// It is rendered text in the built HTML, never an alt text or a title attribute.

import { EXAMPLE_CREDITS, EXAMPLE_LICENCE, type ExampleKey } from "../../lib/example-credit";

export function ExampleCredit({ sample }: { sample: ExampleKey }) {
  const credit = EXAMPLE_CREDITS[sample];
  return (
    <p className="example-credit" data-shipsite-example-credit>
      “{credit.title}” — {credit.blurb}{" "}
      {credit.licence ? (
        <>
          Licence:{" "}
          <a href={EXAMPLE_LICENCE.url} rel="license noopener noreferrer" target="_blank">
            {EXAMPLE_LICENCE.name}
          </a>
          {credit.rights ? <> — {credit.rights}</> : null}.{" "}
        </>
      ) : null}
      Source: <a href="/">{credit.source}</a>.
    </p>
  );
}

export default ExampleCredit;
