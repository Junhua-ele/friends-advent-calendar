// The site's own live test: drive the calendar the way a visitor does, at
// desktop and phone width, and read what comes back. Run by verify_live with
// SHIPSITE_URL (and SHIPSITE_BROWSER) set, from the site's root.
import { chromium, webkit } from "playwright";
import fs from "node:fs/promises";

const base = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!base) {
  console.error("SHIPSITE_URL is not set");
  process.exit(1);
}
const browserName = (process.env.SHIPSITE_BROWSER || "chromium") === "webkit" ? "webkit" : "chromium";

const failures = [];
const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];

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
    failedRequests.push(`${request.method()} ${url} :: ${request.failure()?.errorText ?? "failed"}`);
  });
  page.on("response", (response) => {
    const url = response.url();
    if (!url.startsWith(base)) return;
    if (response.status() >= 400) failedRequests.push(`HTTP ${response.status()} ${url}`);
  });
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
    await replyPage.close();

    // the share link opens in a fresh page with the same calendar
    const sharePage = await context.newPage();
    watch(sharePage);
    await sharePage.goto(share, { waitUntil: "domcontentloaded" });
    await sharePage.waitForSelector("#calendar-name", { timeout: 20000 });
    const shareText = await sharePage.locator("body").innerText();
    const shareName = await sharePage.inputValue("#calendar-name");
    record(
      "the share link opens the same calendar",
      /Halloway/.test(shareText) || /Halloway/.test(shareName),
      shareName.slice(0, 40),
    );
    await sharePage.close();

    // the note helper: a note, or the sign-in line that gates it
    await page.evaluate(() => document.querySelector('#helper-sentences')?.scrollIntoView({ block: "center" }));
    await page.locator('[data-capability="note-prompt"] [data-shipsite-example]').first().click();
    const sentences = await page.inputValue("#helper-sentences");
    record("the helper example fills the sentences", sentences.trim().length > 0, sentences.slice(0, 40));
    await page.locator('[data-capability="note-prompt"] [data-jtbd-action]').first().click();
    await page.waitForTimeout(1200);
    const helperText = await page.locator('[data-capability="note-prompt"]').innerText();
    const helperAnswered = /sign in|note|prompt|try again|busy|wait/i.test(helperText) && helperText.trim().length > sentences.length;
    record("the note helper answers", helperAnswered, helperText.slice(-70).replace(/\n/g, " "));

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
    await phone.close();
    await context.close();
  } finally {
    await browser.close();
  }

  const ok =
    failures.length === 0 &&
    controls.every((c) => c.ok) &&
    downloads.every((d) => d.ok) &&
    overflow.length === 0 &&
    consoleErrors.length === 0 &&
    failedRequests.length === 0;
  const report = { controls, downloads, overflow, consoleErrors, failedRequests };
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
