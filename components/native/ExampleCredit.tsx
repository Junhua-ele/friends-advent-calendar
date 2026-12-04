"use client";

// The credit that sits beside an example control: the work's title, its maker,
// the licence by name and version, and a source link, in words a visitor reads.
// It is rendered text in the built HTML, never an alt text or a title attribute.
// Every sample's credit is complete on its own: no entry relies on another
// credit above it, because each example control can be used alone.

import {
  EXAMPLE_CREDITS,
  EXAMPLE_LICENCE,
  type ExampleKey,
} from "../../lib/example-credit";

export function ExampleCredit({ sample }: { sample: ExampleKey }) {
  const credit = EXAMPLE_CREDITS[sample];
  return (
    <p className="example-credit" data-shipsite-example-credit>
      “{credit.title}” — {credit.blurb}. Licence:{" "}
      <a href={EXAMPLE_LICENCE.url} rel="license noopener noreferrer" target="_blank">
        {EXAMPLE_LICENCE.name}
      </a>{" "}
      ({credit.rights}). Source: <a href="/">{credit.source}</a>.
    </p>
  );
}

export default ExampleCredit;
