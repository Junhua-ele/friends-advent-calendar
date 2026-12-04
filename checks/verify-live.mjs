// The site's own live test: drive the calendar the way a visitor does, at
// desktop and phone width, and read what comes back. Run by verify_live with
// SHIPSITE_URL (and SHIPSITE_BROWSER) set, from the site's root.
import { chromium, webkit } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";

const base = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!base) {
  console.error("SHIPSITE_URL is not set");
  process.exit(1);
}
const browserName = (process.env.SHIPSITE_BROWSER || "chromium") === "webkit" ? "webkit" : "chromium";

const failures = [];
const controls = [];
const downloads = [];
const realInput = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];
const abortedRequests = [];

function record(name, ok, detail) {
  controls.push({ name, ok, detail });
  if (!ok) failures.push(`${name}: ${detail}`);
}

// The platform's report-only CSP notices are not errors.
function noise(text) {
  return /report-only|Report Only|Content-Security-Policy/i.test(text);
}

function watch(page) {
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (noise(text)) return;
    consoleErrors.push(`${page.url()} :: ${text}`.slice(0, 240));
  });
  page.on("pageerror", (error) => {
    consoleErrors.push(`${page.url()} :: ${String(error).slice(0, 200)}`);
  });
  page.on("requestfailed", (request) => {
    const url = request.url();
    if (!url.startsWith(base)) return;
    const why = request.failure()?.errorText ?? "failed";
    // The browser cancels a request still in flight when the page navigates or
    // closes. That is the browser's doing, not the site's, so it is reported
    // apart from the site's own failures (ERR_FAILED, connection errors, hangs).
    if (/cancell?ed|ERR_ABORTED/i.test(why)) {
      abortedRequests.push(`${request.method()} ${url} :: ${why}`);
      return;
    }
    failedRequests.push(`${request.method()} ${url} :: ${why}`);
  });
  page.on("response", (response) => {
    const url = response.url();
    if (!url.startsWith(base)) return;
    if (response.status() >= 400) failedRequests.push(`HTTP ${response.status()} ${url}`);
  });
}

async function closeQuietly(target) {
  if (!target) return;
  if (typeof target.waitForLoadState === "function") {
    await target.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
    await target.waitForTimeout(400).catch(() => {});
  }
  await target.close().catch(() => {});
}

async function measureWidth(page, label) {
  const m = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
  }));
  if (m.scrollW > m.innerW + 1) overflow.push(`${label} ${m.scrollW}>${m.innerW}`);
  return m;
}

async function buildCalendar(page, name) {
  await page.fill("#calendar-name", name);
  await page.locator("button.build").click();
  await page.waitForFunction(
    () => {
      const link = document.querySelector("#share-link");
      return !!link && typeof link.value === "string" && link.value.length > 10;
    },
    null,
    { timeout: 15000 },
  );
  const share = await page.inputValue("#share-link");
  return share;
}

async function run() {
  const engine = browserName === "webkit" ? webkit : chromium;
  const browser = await engine.launch();
  try {
    // ---------- desktop ----------
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    watch(page);

    await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#calendar-name", { timeout: 20000 });
    await measureWidth(page, "/ 1440");

    // the first screen holds the inputs and the start button
    const box = await page.evaluate(() => {
      const b = document.querySelector("button.build")?.getBoundingClientRect();
      return b ? { top: b.top, bottom: b.bottom, inner: window.innerHeight } : null;
    });
    record(
      "start button on the first screen",
      !!box && box.bottom <= box.inner,
      box ? `bottom ${Math.round(box.bottom)} of ${box.inner}` : "build button not found",
    );

    // the example, then the build by hand
    await page.locator('[data-capability="calendar-builder"] [data-shipsite-example]').first().click();
    const exampleName = await page.inputValue("#calendar-name");
    record("example fills the calendar", exampleName.trim().length > 0, `name "${exampleName}"`);

    const share = await buildCalendar(page, "Halloway family");
    record("build makes a share link", /^https?:\/\/.+/.test(share), share.slice(0, 80));

    // the loop a visitor uses after the build sits in one screen
    const loop = await page.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
      };
      return {
        inner: window.innerHeight,
        name: pick("#calendar-name"),
        start: pick("button.build"),
        wall: pick('[data-capability="door-open"]'),
        share: pick("#share-link"),
      };
    });
    const loopInside =
      !!loop.name &&
      !!loop.start &&
      !!loop.share &&
      loop.name.top >= 0 &&
      loop.share.bottom <= loop.inner;
    record(
      "the loop sits in the first screen",
      loopInside,
      `name ${loop.name ? loop.name.top : "?"}, start ${loop.start ? loop.start.bottom : "?"}, share bottom ${
        loop.share ? loop.share.bottom : "?"
      } of ${loop.inner}`,
    );

    // doors: open one, close it again
    const door = page.locator('[data-capability="door-open"] button.door').first();
    const doorLabel = await door.textContent();
    await door.click();
    await page.waitForTimeout(250);
    const doorState = await page.getAttribute('[data-capability="door-open"]', "data-state");
    const panelText = await page.locator('[data-capability="door-open"]').innerText();
    record(
      "a door opens",
      doorState === "success" && panelText.trim().length > 0,
      `door ${String(doorLabel).trim()} state ${doorState}`,
    );
    await door.click();
    await page.waitForTimeout(200);

    // save the calendar, read the file, open it back into the tool
    const save = page.locator('[data-capability="door-open"] [data-jtbd-action]').first();
    let savedPath = "";
    try {
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), save.click()]);
      savedPath = (await download.path()) || "";
      const bytes = savedPath ? await fs.readFile(savedPath) : Buffer.alloc(0);
      const text = bytes.toString("utf8");
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
      const ok = bytes.length > 20 && text.trimStart().startsWith("{") && !!parsed && typeof parsed === "object";
      downloads.push({ name: "calendar file", ok, type: ok ? "JSON" : text.slice(0, 12), bytes: bytes.length });
      if (!ok) failures.push(`download calendar file: ${bytes.length} bytes, ${text.slice(0, 20)}`);
    } catch (error) {
      downloads.push({ name: "calendar file", ok: false, type: "none", bytes: 0 });
      failures.push(`download calendar file: ${String(error).slice(0, 160)}`);
    }

    if (savedPath) {
      await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
      await page.setInputFiles("#open-file", savedPath);
      await page.waitForTimeout(700);
      const restored = await page.locator('[data-capability="door-open"]').innerText();
      record("a saved calendar opens again", /Halloway/.test(restored), restored.split("\n")[0].slice(0, 60));
    }

    // The platform's real fixture file (a 32-page PDF) into the calendar-file
    // picker: the picker takes only a calendar saved from this site, so the
    // honest answer is the site's own error line, with the calendar intact.
    if (browserName === "chromium") {
      let fixtureId = "";
      let fixtureFile = "";
      let toolId = "door-open";
      try {
        const manifestRaw = process.env.SHIPSITE_FIXTURES
          ? await fs.readFile(process.env.SHIPSITE_FIXTURES, "utf8")
          : await fs.readFile(".cache/fixtures/manifest.json", "utf8");
        const manifest = JSON.parse(manifestRaw);
        const assignment = (manifest.assignments || []).find((a) => /door-open|calendar/.test(a.tool));
        const known = assignment ? manifest.fixtures[assignment.fixture] : null;
        if (known) {
          fixtureId = assignment.fixture;
          toolId = assignment.tool;
          fixtureFile = path.join(process.cwd(), manifest.dir || "", known.file);
        }
      } catch {
        fixtureFile = "";
      }
      if (fixtureFile) {
        const started = Date.now();
        try {
          await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
          await page.setInputFiles("#open-file", fixtureFile);
          await page.waitForSelector('[data-capability="door-open"] .field-error', { timeout: 15000 });
          const said = (await page.locator('[data-capability="door-open"] .field-error').innerText()).trim();
          const state = await page.getAttribute('[data-capability="door-open"]', "data-state");
          const wall = await page.locator('[data-capability="door-open"]').innerText();
          const ok = said.length > 0 && state === "error" && /Halloway/.test(wall);
          realInput.push({
            tool: toolId,
            fixtures: [fixtureId],
            ok,
            finished: true,
            seconds: Math.round((Date.now() - started) / 1000),
            detail: `a PDF in the calendar picker: "${said.slice(0, 70)}", calendar kept`,
          });
          if (!ok) failures.push(`real input ${fixtureId}: state ${state}, said "${said.slice(0, 60)}"`);
        } catch (error) {
          realInput.push({
            tool: toolId,
            fixtures: [fixtureId],
            ok: false,
            finished: true,
            seconds: Math.round((Date.now() - started) / 1000),
            detail: String(error).slice(0, 140),
          });
          failures.push(`real input ${fixtureId}: ${String(error).slice(0, 140)}`);
        }
      }
    }

    // seal a note on a door, and read the reply link
    await page.locator('[data-capability="note-seal"] [data-shipsite-example]').first().click();
    const noteValue = await page.inputValue("#seal-note");
    record("the seal example fills the note", noteValue.trim().length > 0, noteValue.slice(0, 40));
    await page.locator('[data-capability="note-seal"] button.btn-primary').first().click();
    await page.waitForFunction(
      () => {
        const input = document.querySelector("#reply-link");
        return !!input && typeof input.value === "string" && input.value.length > 10;
      },
      null,
      { timeout: 15000 },
    );
    const reply = await page.inputValue("#reply-link");
    const sealState = await page.getAttribute('[data-capability="note-seal"]', "data-state");
    record("sealing a note makes a reply link", /^https?:\/\//.test(reply) && sealState === "success", reply.slice(0, 80));

    // the reply link opens in a fresh page
    const replyPage = await context.newPage();
    watch(replyPage);
    await replyPage.goto(reply, { waitUntil: "domcontentloaded" });
    await replyPage.waitForSelector("#calendar-name", { timeout: 20000 });
    const replyText = await replyPage.locator("body").innerText();
    const notePreview = noteValue.trim().split(".")[0] || noteValue.trim();
    record(
      "the reply link opens with its note",
      replyText.includes(notePreview.slice(0, 24)),
      replyPage.url().slice(0, 80),
    );
    await closeQuietly(replyPage);

    // the share link opens in a fresh page with the same calendar
    const sharePage = await context.newPage();
    watch(sharePage);
    await sharePage.goto(share, { waitUntil: "domcontentloaded" });
    await sharePage.waitForSelector("#calendar-name", { timeout: 20000 });
    // the name is filled from the link's hash once the page has hydrated
    await sharePage
      .waitForFunction(() => (document.querySelector("#calendar-name")?.value ?? "").length > 0, null, { timeout: 15000 })
      .catch(() => {});
    const shareText = await sharePage.locator("body").innerText();
    const shareName = await sharePage.inputValue("#calendar-name");
    record(
      "the share link opens the same calendar",
      /Halloway/.test(shareText) || /Halloway/.test(shareName),
      shareName.slice(0, 40),
    );
    await closeQuietly(sharePage);

    // the note helper: the sentences a friend brings, then whatever really comes
    // back — a written note, or the line saying why it cannot be written now.
    await page.evaluate(() => document.querySelector('#helper-sentences')?.scrollIntoView({ block: "center" }));
    const sentences = "We met at the climbing gym in 2019 and you still hold my rope. You bring the good coffee and the worse jokes.";
    await page.fill("#helper-sentences", sentences);
    record(
      "the helper takes sentences",
      (await page.inputValue("#helper-sentences")).trim().length > 0,
      sentences.slice(0, 40),
    );
    await page.locator('[data-capability="note-prompt"] [data-jtbd-action]').first().click();
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-capability="note-prompt"]');
        const state = el && el.getAttribute("data-state");
        return state === "success" || state === "error";
      },
      null,
      { timeout: 30000 },
    ).catch(() => {});
    await page.waitForTimeout(400);
    const helperState = await page.getAttribute('[data-capability="note-prompt"]', "data-state");
    const helperText = await page.locator('[data-capability="note-prompt"]').innerText();
    const helperExpect = /note/i.test(helperText);
    record(
      "the note helper answers",
      (helperState === "success" || helperState === "error") && helperExpect,
      `${helperState}: ${helperText.slice(-80).replace(/\n/g, " ")}`,
    );

    // the contact form stores a message
    await page.goto(`${base}/contact/`, { waitUntil: "domcontentloaded" });
    await measureWidth(page, "/contact/ 1440");
    await page.fill("#contact-email", "visitor@example.com");
    await page.fill('textarea[name="message"]', "A test of the contact form from the site's own live check.");
    const status = page.locator("[data-shipsite-status]");
    await page.locator("[data-shipsite-contact] button[type='submit']").click();
    await page.waitForFunction(
      () => {
        const el = document.querySelector("[data-shipsite-status]");
        if (!el) return false;
        const state = el.getAttribute("data-state");
        return state === "done" || state === "error" || /sent|stored|thank|could not|failed/i.test(el.textContent || "");
      },
      null,
      { timeout: 20000 },
    );
    const statusState = await status.getAttribute("data-state");
    const statusText = ((await status.textContent()) || "").trim();
    record("the contact form answers", statusState !== "error" && statusText.length > 0, `${statusState}: ${statusText.slice(0, 70)}`);

    // ---------- phone ----------
    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      acceptDownloads: true,
    });
    const phonePage = await phone.newPage();
    watch(phonePage);
    await phonePage.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await phonePage.waitForSelector("#calendar-name", { timeout: 20000 });
    await measureWidth(phonePage, "/ 390");
    for (const route of ["/pricing/", "/about/", "/contact/", "/privacy/", "/terms/", "/refunds/"]) {
      await phonePage.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
      await phonePage.waitForTimeout(250);
      await measureWidth(phonePage, `${route} 390`);
    }
    await phonePage.goto(`${base}/`, { waitUntil: "domcontentloaded" });
    await phonePage.waitForSelector("#calendar-name", { timeout: 20000 });
    const phoneShare = await buildCalendar(phonePage, "Phone family");
    record("the calendar builds on a phone", /^https?:\/\//.test(phoneShare), phoneShare.slice(0, 60));
    const phonePanel = await (async () => {
      await phonePage.locator('[data-capability="door-open"] button.door').first().click();
      await phonePage.waitForTimeout(250);
      return phonePage.getAttribute('[data-capability="door-open"]', "data-state");
    })();
    record("a door opens on a phone", phonePanel === "success", `state ${phonePanel}`);
    await closeQuietly(phone);
    await context.close();
  } finally {
    await browser.close();
  }

  const ok =
    failures.length === 0 &&
    controls.every((c) => c.ok) &&
    downloads.every((d) => d.ok) &&
    realInput.every((r) => r.ok) &&
    overflow.length === 0 &&
    consoleErrors.length === 0 &&
    failedRequests.length === 0;
  const report = {
    controls,
    downloads,
    ...(realInput.length ? { realInput } : {}),
    overflow,
    consoleErrors,
    failedRequests,
    abortedRequests,
  };
  console.log(`VERIFY_LIVE ${JSON.stringify(report)}`);
  if (!ok) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
}

run().catch((error) => {
  console.error(String(error?.stack || error));
  process.exit(1);
});
