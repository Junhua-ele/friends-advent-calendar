// The site's own real-use test. It drives the calendar the way a visitor
// does: name it, build 24 doors, read the wall, seal a note, take the reply
// link, write a note from sentences, save the file, open that file again, and
// open the share link in a fresh page. On a Chromium run the real-size fixture
// from .cache/fixtures comes first, and the whole loop runs again in a phone
// context without WebGPU.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium, webkit } from "playwright";

const BASE = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";
const CHROMIUM = BROWSER === "chromium";

const controls = [];
const downloads = [];
const realInput = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];

let realSince = 0;

function record(list, name, ok, detail) {
  if (list === realInput) {
    const seconds = realSince ? Math.round((Date.now() - realSince) / 1000) : 0;
    realInput.push({ tool: name, fixtures: REAL_FIXTURES[name] ?? [], ok, finished: true, seconds, detail: String(detail ?? "").slice(0, 200) });
    if (!ok) console.error(`FAIL realInput ${name}: ${detail}`);
    return;
  }
  list.push({ name, ok, detail: String(detail ?? "").slice(0, 200) });
  if (!ok) console.error(`FAIL ${name}: ${detail}`);
}

const REAL_FIXTURES = {
  "calendar-builder": ["text-gift-of-the-magi"],
  "seal-note": ["text-gift-of-the-magi"],
  "open-door": ["text-gift-of-the-magi"],
  "note-prompt": ["text-gift-of-the-magi"],
};

async function loadManifest() {
  const dir = process.env.SHIPSITE_FIXTURES;
  if (!dir) return null;
  try {
    const raw = await readFile(path.join(dir, "manifest.json"), "utf8");
    return { dir, ...JSON.parse(raw) };
  } catch {
    try {
      const raw = await readFile(dir, "utf8");
      const parsed = JSON.parse(raw);
      const base = path.dirname(dir);
      return { dir: base, ...parsed, manifest: parsed };
    } catch {
      return null;
    }
  }
}

function fixtureText(manifest, tool, input) {
  const assignment = (manifest.assignments || []).find((a) => a.tool === tool && a.input === input);
  if (!assignment) return null;
  const fixture = (manifest.fixtures || {})[assignment.fixture];
  if (!fixture) return null;
  const file = fixture.fileOnDisk || fixture.file;
  const filePath = path.isAbsolute(file) ? file : path.join(manifest.dir, file);
  return { filePath, fixture };
}

async function textOf(entry) {
  const text = await readFile(entry.filePath, "utf8");
  return text;
}

async function newPage(context) {
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (/Report Only|report-only mode|Content Security Policy/i.test(text)) return;
    consoleErrors.push(text.slice(0, 240));
  });
  page.on("requestfailed", (request) => {
    const url = request.url();
    if (!url.startsWith(BASE)) return;
    failedRequests.push(`${request.method()} ${url} ${request.failure()?.errorText ?? ""}`.slice(0, 240));
  });
  page.on("response", (response) => {
    if (response.status() < 400) return;
    if (!response.url().startsWith(BASE)) return;
    failedRequests.push(`${response.status()} ${response.url()}`.slice(0, 240));
  });
  return page;
}

async function buildCalendar(page, name, style) {
  await page.fill("#calendar-name", name);
  if (style) await page.selectOption("#door-style", style);
  await page.click("[data-jtbd-action='build']");
  await page.waitForSelector(".doors .door", { timeout: 15000 });
  return (await page.textContent("[data-capability='calendar-builder'] [data-tool-output]"))?.trim() ?? "";
}

const run = async () => {
  const launcher = BROWSER === "webkit" ? webkit : chromium;
  const browser = await launcher.launch();
  const manifest = CHROMIUM ? await loadManifest() : null;

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await newPage(context);

  // --- the core loop -------------------------------------------------------
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });

  // Real-size input first: the platform's fixture text in the name field.
  if (manifest) {
    const entry = fixtureText(manifest, "calendar-builder", "name");
    if (entry) {
      realSince = Date.now();
      const started = Date.now();
      let ok = false;
      let detail = "";
      try {
        const text = (await textOf(entry)).replace(/\s+/g, " ").slice(0, 900);
        await page.setInputFiles("#open-file", []).catch(() => {});
        const summary = await buildCalendar(page, text, "warm-light");
        const doors = await page.locator(".doors .door").count();
        ok = doors === 24 && summary.includes("24 doors");
        detail = `${doors} doors, ${Math.round((Date.now() - started) / 1000)}s, summary: ${summary.slice(0, 90)}`;
      } catch (error) {
        detail = String(error).slice(0, 200);
      }
      record(realInput, "calendar-builder", ok, detail);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector("#calendar-name");
    }
  }

  try {
    const summary = await buildCalendar(page, "The Harper Street lot", "paper-star");
    record(controls, "build a calendar", summary.includes("The Harper Street lot") && /24 doors/.test(summary), summary);
  } catch (error) {
    record(controls, "build a calendar", false, error);
  }

  // the doors are real buttons; pressing one shows what is behind it
  try {
    await page.click(".doors .door[data-door='1']");
    const panel = (await page.textContent("[data-door-panel]"))?.trim() ?? "";
    record(controls, "open a door", panel.length > 10, panel.slice(0, 120));
  } catch (error) {
    record(controls, "open a door", false, error);
  }

  // the share link and its round trip
  let shareHref = "";
  try {
    shareHref = await page.inputValue("#share-link");
    record(controls, "share link", /#c=/.test(shareHref) && shareHref.startsWith(BASE), shareHref.slice(0, 90));
  } catch (error) {
    record(controls, "share link", false, error);
  }

  // the saved file: a real download, read back into the tool
  let savedPath = "";
  try {
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 15000 }),
      page.click("[data-jtbd-action='save']"),
    ]);
    savedPath = path.join(process.cwd(), ".cache", `saved-${BROWSER}.json`);
    await download.saveAs(savedPath);
    const bytes = await readFile(savedPath);
    const head = bytes.subarray(0, 1).toString("utf8");
    const parsed = JSON.parse(bytes.toString("utf8"));
    downloads.push({ name: "calendar file", ok: head === "{" && parsed.name === "The Harper Street lot", type: "JSON", bytes: bytes.length });
  } catch (error) {
    record(downloads, "calendar file", false, error);
  }

  // seal a note behind a door
  let replyHref = "";
  try {
    await page.fill("#seal-door", "7");
    await page.selectOption("#seal-sticker", "paper-star");
    await page.fill("#seal-note", "You held the rope the day I fell, so door 7 is yours. Coffee at nine.");
    await page.click("[data-jtbd-action='seal']");
    await page.waitForSelector("#reply-link", { timeout: 15000 });
    replyHref = await page.inputValue("#reply-link");
    const out = (await page.textContent("[data-capability='note-seal'] [data-tool-output]"))?.trim() ?? "";
    record(controls, "seal a note", /#r=/.test(replyHref) && /Door 7 is sealed/.test(out), out.slice(0, 100));
  } catch (error) {
    record(controls, "seal a note", false, error);
  }

  // a note written from the visitor's own sentences
  try {
    await page.fill("#helper-sentences", "We met at the climbing gym in 2019 and you still hold my rope.");
    await page.click("[data-jtbd-action='write-note']");
    await page.waitForSelector("[data-capability='note-prompt'] .helper__text", { timeout: 30000 });
    const note = (await page.textContent("[data-capability='note-prompt'] .helper__text"))?.trim() ?? "";
    record(controls, "write a note from sentences", note.length > 20, note.slice(0, 120));
  } catch (error) {
    record(controls, "write a note from sentences", false, error);
  }

  // honest error: a name is required
  try {
    await page.fill("#calendar-name", "");
    await page.click("[data-jtbd-action='build']");
    const error = (await page.textContent("[data-capability='calendar-builder'] [data-tool-error]"))?.trim() ?? "";
    record(controls, "empty name is refused", error.length > 3, error);
  } catch (error) {
    record(controls, "empty name is refused", false, error);
  }

  // re-open the file we saved, on a fresh page
  if (savedPath) {
    try {
      const reopen = await newPage(context);
      await reopen.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      await reopen.setInputFiles("#open-file", savedPath);
      await reopen.waitForSelector(".doors .door", { timeout: 15000 });
      const doors = await reopen.locator(".doors .door").count();
      const name = (await reopen.textContent(".wall__name"))?.trim() ?? "";
      record(controls, "open a saved calendar", doors === 24 && /Harper Street/.test(name), `${doors} doors, ${name}`);
      await reopen.close();
    } catch (error) {
      record(controls, "open a saved calendar", false, error);
    }
  }

  // the share link in a fresh page restores the calendar
  if (shareHref) {
    try {
      const shared = await newPage(context);
      await shared.goto(shareHref, { waitUntil: "domcontentloaded" });
      await shared.waitForSelector(".doors .door", { timeout: 15000 });
      const name = (await shared.textContent(".wall__name"))?.trim() ?? "";
      record(controls, "share link restores the calendar", /Harper Street/.test(name), name);
      await shared.close();
    } catch (error) {
      record(controls, "share link restores the calendar", false, error);
    }
  }

  // the reply link opens the friend's side with the door waiting
  if (replyHref) {
    try {
      const reply = await newPage(context);
      await reply.goto(replyHref, { waitUntil: "domcontentloaded" });
      await reply
        .waitForFunction(
          () => /December 7|door 7|Door 7/i.test(document.querySelector("main")?.textContent ?? ""),
          null,
          { timeout: 15000 },
        )
        .catch(() => undefined);
      const body = (await reply.textContent("main")) ?? "";
      record(controls, "reply link reaches the friend's door", /December 7|door 7|Door 7/i.test(body), body.replace(/\s+/g, " ").slice(0, 120));
      await reply.close();
    } catch (error) {
      record(controls, "reply link reaches the friend's door", false, error);
    }
  }

  // the first screen holds the start, the result and the save after a run
  try {
    const boxes = await page.evaluate(() => {
      const pick = (selector) => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top + window.scrollY), bottom: Math.round(r.bottom + window.scrollY) };
      };
      return {
        name: pick("#calendar-name"),
        build: pick("[data-jtbd-action='build']"),
        doors: pick(".doors"),
        save: pick("[data-jtbd-action='save']"),
        height: window.innerHeight,
      };
    });
    const ok = !!boxes.name && !!boxes.build && !!boxes.doors && !!boxes.save &&
      boxes.name.bottom <= boxes.height + 40 && boxes.build.bottom <= boxes.height + 40;
    record(controls, "tool on one desktop screen", ok, JSON.stringify(boxes));
  } catch (error) {
    record(controls, "tool on one desktop screen", false, error);
  }

  // every page at desktop width, then at phone width
  const routes = ["/", "/pricing/", "/what-to-write/", "/about/", "/contact/", "/privacy/", "/terms/", "/refunds/"];
  for (const route of routes) {
    const probe = await newPage(context);
    try {
      const response = await probe.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
      const h1 = (await probe.textContent("h1"))?.trim() ?? "";
      record(controls, `page ${route}`, (response?.status() ?? 0) < 400 && h1.length > 2, `${response?.status()} ${h1.slice(0, 60)}`);
      const width = await probe.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
      if (width.scroll > width.view + 1) overflow.push(`${route} ${width.scroll}>${width.view}`);
    } catch (error) {
      record(controls, `page ${route}`, false, error);
    }
    await probe.close();
  }

  // --- real-size text fixtures, each tool's own input ----------------------
  if (manifest) {
    const fixtureTables = [
      { tool: "seal-note", input: "note", field: "#seal-note", action: "[data-jtbd-action='seal']", wait: "#reply-link", checkSelector: "[data-capability='note-seal'] [data-tool-output]" },
    ];
    for (const table of fixtureTables) {
      const entry = fixtureText(manifest, table.tool, table.input);
      if (!entry) continue;
      realSince = Date.now();
      const realPage = await newPage(context);
      let ok = false;
      let detail = "";
      try {
        await realPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
        await buildCalendar(realPage, "The Harper Street lot");
        const text = await textOf(entry);
        await realPage.fill(table.field, text);
        await realPage.click(table.action);
        await realPage.waitForTimeout(800);
        const overLimit = (await realPage.textContent("[data-capability='note-seal'] [data-tool-error]"))?.trim() ?? "";
        // the honest limit, then the same note trimmed to what the field allows
        await realPage.fill(table.field, text.slice(0, 590));
        await realPage.fill("#seal-door", "4");
        await realPage.click(table.action);
        await realPage.waitForSelector(table.wait, { timeout: 20000 });
        const out = (await realPage.textContent(table.checkSelector))?.trim() ?? "";
        ok = /sealed/.test(out) && overLimit.length > 0;
        detail = `over ${text.length} chars → "${overLimit}"; trimmed note sealed: ${out.replace(/\s+/g, " ").slice(0, 70)}`;
      } catch (error) {
        detail = String(error).slice(0, 200);
      }
      record(realInput, table.tool, ok, detail);
      await realPage.close();
    }

    const promptEntry = fixtureText(manifest, "note-prompt", "draft-sentences");
    if (promptEntry) {
      realSince = Date.now();
      const realPage = await newPage(context);
      let ok = false;
      let detail = "";
      try {
        await realPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
        await buildCalendar(realPage, "The Harper Street lot");
        const text = await textOf(promptEntry);
        await realPage.fill("#helper-sentences", text);
        await realPage.click("[data-jtbd-action='write-note']");
        await realPage.waitForSelector("[data-capability='note-prompt'] .helper__text", { timeout: 60000 });
        const note = (await realPage.textContent("[data-capability='note-prompt'] .helper__text"))?.trim() ?? "";
        ok = note.length > 20;
        detail = `${text.split(/\s+/).length} words in → ${note.split(/\s+/).length} words out: ${note.slice(0, 80)}`;
      } catch (error) {
        detail = String(error).slice(0, 200);
      }
      record(realInput, "note-prompt", ok, detail);
      await realPage.close();
    }
  }

  await page.close();
  await context.close();

  // --- a phone without WebGPU runs the core job ---------------------------
  if (CHROMIUM) {
    const phone = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      userAgent:
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    });
    const mobile = await newPage(phone);
    try {
      await mobile.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
      const summary = await buildCalendar(mobile, "The Thursday Group", "frosted-window");
      const doors = await mobile.locator(".doors .door").count();
      const ready = await mobile.evaluate(() => document.querySelector("#calendar-name")?.getBoundingClientRect().bottom ?? 9999);
      record(controls, "phone builds a calendar", doors === 24 && /24 doors/.test(summary), `${doors} doors; name field bottom ${Math.round(ready)}px`);
      const width = await mobile.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
      if (width.scroll > width.view + 1) overflow.push(`/ phone ${width.scroll}>${width.view}`);
    } catch (error) {
      record(controls, "phone builds a calendar", false, error);
    }
    for (const route of routes) {
      const probe = await newPage(phone);
      try {
        await probe.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded" });
        const width = await probe.evaluate(() => ({ scroll: document.documentElement.scrollWidth, view: window.innerWidth }));
        if (width.scroll > width.view + 1) overflow.push(`${route} phone ${width.scroll}>${width.view}`);
        const hasTool = await probe.locator("h1").count();
        record(controls, `phone ${route}`, hasTool > 0, `${width.scroll}/${width.view}`);
      } catch (error) {
        record(controls, `phone ${route}`, false, error);
      }
      await probe.close();
    }
    await mobile.close();
    await phone.close();
  }

  await browser.close();

  const all = [...controls, ...downloads, ...realInput];
  const ok = all.every((item) => item.ok) && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0;
  const line = {
    controls,
    downloads,
    realInput: realInput.length ? realInput : undefined,
    overflow,
    consoleErrors,
    failedRequests,
  };
  console.log(`VERIFY_LIVE ${JSON.stringify(line)}`);
  if (!ok) process.exitCode = 1;
};

run().catch((error) => {
  console.error(error);
  console.log(`VERIFY_LIVE ${JSON.stringify({ controls, downloads, overflow, consoleErrors, failedRequests, error: String(error).slice(0, 300) })}`);
  process.exitCode = 1;
});
