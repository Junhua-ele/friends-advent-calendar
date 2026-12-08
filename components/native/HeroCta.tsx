"use client";

// "Build my calendar": the hero's one action. It brings the calendar builder
// into view and puts the cursor in its first field, which the browser's own
// fragment focus does not reliably reach on a client-side navigation.
import type React from "react";

function startBuilder(event: React.MouseEvent<HTMLAnchorElement>) {
  const tool = document.getElementById("tool");
  if (!tool) return;
  event.preventDefault();
  window.history.replaceState(null, "", "#tool");
  const field = document.getElementById("calendar-name") as HTMLInputElement | null;
  tool.scrollIntoView({ behavior: "smooth", block: "start" });
  // Focus after the scroll has started: a focus that scrolls would cancel the
  // smooth scroll, and one taken before it can be dropped on the way.
  window.setTimeout(() => field?.focus({ preventScroll: true }), 450);
}

// The one accent-filled button of the first screen is the builder's own
// "Build my 24 doors" (P19), so above the tool this is a quiet link that jumps
// to the same field. It points at the control it names ("Build my 24 doors"
// → "Build my 24 doors"), so the eyebrow says where it leads instead of
// repeating a second, competing wording for the same action.
export function HeroCta({ label, href }: { label: string; href: string }) {
  return (
    <a
      className="hero__cta hero__skip"
      href={href || "#tool"}
      onClick={startBuilder}
      data-hero-cta
      data-jtbd-action="build"
    >
      {label}
    </a>
  );
}
