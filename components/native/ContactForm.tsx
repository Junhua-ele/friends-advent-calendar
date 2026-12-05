"use client";

// The contact form: one place to write to the person who runs the site.
// It posts to the site's own Worker, which keeps the message in D1 and
// answers with whether it was stored; the status line says what happened.

import { useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";

type State = "idle" | "sending" | "sent" | "failed";

export function ContactForm({ labels }: { labels: UiStrings }) {
  const [state, setState] = useState<State>("idle");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setState("sending");
    const fields = {
      email: String(data.get("email") || ""),
      message: String(data.get("message") || ""),
      path: window.location.pathname,
    };
    const body = JSON.stringify(fields);
    try {
      let response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body,
      });
      // The site's API answers JSON. A non-JSON answer is the static layer
      // (a stale build serving the route from its asset cache), not the
      // Worker, so the message was never stored: send it once more straight
      // to the site's own Worker, bypassing every cache.
      if (!(response.headers.get("content-type") ?? "").includes("json")) {
        response = await fetch(`/api/_site/contact?format=json`, {
          method: "POST",
          cache: "no-store",
          headers: { "content-type": "application/json", accept: "application/json" },
          body,
        });
      }
      const payload = (await response.json().catch(() => null)) as { ok?: boolean } | null;
      if (response.ok && payload?.ok) {
        setState("sent");
        form.reset();
      } else {
        // Nothing was stored: keep the words the visitor typed so a retry
        // does not lose the message.
        setState("failed");
      }
    } catch {
      setState("failed");
    }
  }

  const status =
    state === "sending" ? labels.contactSending : state === "sent" ? labels.contactSent : state === "failed" ? labels.contactFailed : "";

  return (
    <form className="form" data-shipsite-contact onSubmit={onSubmit}>
      <div className="field-group">
        <label className="field-label" htmlFor="contact-email">
          {labels.contactEmail}
        </label>
        <input className="field" id="contact-email" name="email" type="email" required autoComplete="email" />
      </div>
      <div className="field-group">
        <label className="field-label" htmlFor="contact-message">
          {labels.contactMessage}
        </label>
        <textarea
          className="field"
          id="contact-message"
          name="message"
          rows={6}
          required
          placeholder={labels.contactMessagePlaceholder}
        />
      </div>
      <div>
        <button className="btn btn-primary" type="submit" aria-busy={state === "sending"}>
          {state === "sending" ? labels.contactSending : labels.contactSend}
        </button>
      </div>
      <p className="status" data-shipsite-status role="status" aria-live="polite" data-state={state}>
        {status}
      </p>
    </form>
  );
}
