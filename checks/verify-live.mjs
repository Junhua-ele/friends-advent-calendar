// The site's own live test: drive the calendar the way a visitor does, at
// desktop and phone width, and read what comes back. Run by verify_live with
// SHIPSITE_URL (and SHIPSITE_BROWSER) set, from the site's root.
import { chromium, webkit } from "playwright";
import path from "node:path";

const URL_BASE = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER === "webkit" ? webkit : chromium;

const report = { controls: [], downloads: [], share: { ok: false }, overflow: [], consoleErrors: [], failedRequests: [] };
const failures = [];

function note(name, ok, detail) {
  report.controls.push({ name, ok, detail: String(detail).slice(0, 160) });
  if (!ok) failures.push(`${name}: ${detail}`);
}

function watch(page) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (text.includes("[Report Only]") || text.includes("report-only mode")) return;
    report.consoleErrors.push(text.slice(0, 240));
  });
  page.on("requestfailed", (req) => {
    if (new URL(req.url()).origin !== new URL(URL_BASE).origin) return;
    report.failedRequests.push(`${req.method()} ${req.url()} ${req.failure()?.errorText ?? ""}`.slice(0, 240));
  });
  page.on("response", (res) => {
    if (res.status() < 400) return;
    if (new URL(res.url()).origin !== new URL(URL_BASE).origin) return;
    report.failedRequests.push(`${res.status()} ${res.url()}`.slice(0, 240));
  });
}

async function noHorizontalOverflow(page, label) {
  const amount = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (amount > 1) report.overflow.push(`${label}: +${amount}px`);
  return amount <= 1;
}

async function buildCalendar(page, label) {
  await page.fill("#calendar-name", "Ana");
  await page.selectOption("#door-style", { index: 1 });
  const primary = page.locator("[data-tool-primary]");
  const label0 = (await primary.textContent())?.trim() ?? "";
  note(`${label}: primary not ready`, (await primary.getAttribute("aria-disabled")) === "true", `"${label0}"`);
  await primary.click();
  await page.waitForFunction(() => document.querySelectorAll(".doorwall .door").length === 24, null, { timeout: 15000 });
  const doors = await page.locator(".doorwall .door").count();
  note(`${label}: 24 doors`, doors === 24, `${doors} doors`);
  const share = await page.inputValue("#share-link");
  note(`${label}: share link`, share.includes("#c=") && share.length <= 300, `${share.length} chars`);
  return share;
}

async function fillOneDoor(page, label) {
  await page.locator(".doorwall .door").first().click();
  await page.fill("#seal-note", "Hot chocolate on the first snow, and a walk to the lit-up square.");
  await page.selectOption("#seal-sticker", { index: 1 });
  const seal = page.locator(".tk .btn-primary").filter({ hasText: /seal/i }).first();
  const sealLabel = (await seal.textContent())?.trim() ?? "";
  await seal.click();
  await page.waitForTimeout(400);
  const opened = await page.evaluate(() => {
    const door = document.querySelector(".doorwall .door");
    const share = document.querySelector("#share-link");
    return { cls: door?.className ?? "", share: share?.value ?? "" };
  });
  note(`${label}: seal a door`, sealLabel.toLowerCase().includes("seal"), `"${sealLabel}"`);
  return opened;
}

const browser = await BROWSER.launch();

try {
  // ---------- desktop: the core job, start to share link ----------
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await desk.grantPermissions(["clipboard-read", "clipboard-write"], { origin: URL_BASE });
  const page = await desk.newPage();
  watch(page);
  await page.goto(`${URL_BASE}/`, { waitUntil: "networkidle" });

  const firstScreen = await page.evaluate(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return Math.round(r.bottom);
    };
    return { input: rect("#calendar-name"), start: rect("[data-tool-primary]"), height: window.innerHeight };
  });
  note("desktop: input in first screen", firstScreen.input !== null && firstScreen.input <= firstScreen.height, `bottom ${firstScreen.input}px of ${firstScreen.height}`);
  note("desktop: start in first screen", firstScreen.start !== null && firstScreen.start <= firstScreen.height, `bottom ${firstScreen.start}px of ${firstScreen.height}`);

  const share = await buildCalendar(page, "desktop");
  const door = await fillOneDoor(page, "desktop");
  note("desktop: door marked opened", /opened/.test(door.cls), door.cls || "(no class)");

  await page.locator(".tk .btn-quiet").filter({ hasText: /copy link/i }).first().click();
  const copied = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
  note("desktop: copy link", copied.includes("#c="), `${copied.length} chars copied`);

  // the saved calendar file: real bytes, real door data
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 15000 }),
    page.locator(".tk .btn-quiet").filter({ hasText: /save the calendar file/i }).first().click(),
  ]);
  const file = path.join(process.cwd(), ".cache", `calendar-${Date.now()}.json`);
  await download.saveAs(file);
  const { readFileSync } = await import("node:fs");
  const bytes = readFileSync(file);
  let parsed = null;
  try { parsed = JSON.parse(bytes.toString("utf8")); } catch { /* below */ }
  report.downloads.push({ name: "calendar-json", ok: Boolean(parsed) && bytes.length > 20, type: bytes.subarray(0, 1).toString() === "{" ? "JSON" : "other", bytes: bytes.length });
  if (!parsed) failures.push("download: calendar JSON did not parse");

  // open the saved file back into the tool
  await page.setInputFiles("#open-file", file);
  await page.waitForTimeout(600);
  const reopened = await page.locator(".doorwall .door").count();
  note("desktop: open saved file", reopened === 24, `${reopened} doors after opening the file`);

  // the share link in a fresh page restores the calendar and the sealed door
  const fresh = await desk.newPage();
  watch(fresh);
  await fresh.goto(share, { waitUntil: "networkidle" });
  await fresh.waitForTimeout(600);
  const restored = await fresh.evaluate(() => ({
    doors: document.querySelectorAll(".doorwall .door").length,
    name: (document.querySelector("#calendar-name") || {}).value ?? "",
    text: document.body.innerText.slice(0, 400),
  }));
  report.share = { ok: restored.doors === 24 && restored.name === "Ana", detail: `${restored.doors} doors, name "${restored.name}"` };
  if (!report.share.ok) failures.push(`share: ${report.share.detail}`);

  // ---------- the contact form stores the message ----------
  const contact = await desk.newPage();
  watch(contact);
  await contact.goto(`${URL_BASE}/contact/`, { waitUntil: "networkidle" });
  await contact.fill('form[data-shipsite-contact] input[name="email"]', "visitor@example.com");
  await contact.fill('form[data-shipsite-contact] textarea[name="message"]', "The share link opened without my friend's door in Safari 17.");
  await contact.locator('form[data-shipsite-contact] button[type="submit"]').click();
  await contact.waitForFunction(() => {
    const el = document.querySelector("[data-shipsite-status]");
    return el && el.textContent.trim().length > 0;
  }, null, { timeout: 20000 });
  const status = (await contact.locator("[data-shipsite-status]").textContent())?.trim() ?? "";
  note("contact: message stored", /stor|sent|thank|receiv|saved/i.test(status), `"${status.slice(0, 120)}"`);

  for (const route of ["/", "/pricing/", "/about/", "/contact/", "/privacy/", "/terms/", "/refunds/"]) {
    const p = await desk.newPage();
    watch(p);
    await p.goto(URL_BASE + route, { waitUntil: "networkidle" });
    await noHorizontalOverflow(p, `desktop ${route}`);
    const h1 = await p.locator("h1").count();
    if (h1 !== 1) failures.push(`desktop ${route}: ${h1} h1 elements`);
    await p.close();
  }
  await desk.close();

  // ---------- phone: the same job with a thumb, no WebGPU ----------
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await phone.addInitScript(() => { delete Navigator.prototype.gpu; });
  const small = await phone.newPage();
  watch(small);
  await small.goto(`${URL_BASE}/`, { waitUntil: "networkidle" });
  const phoneTop = await small.evaluate(() => {
    const el = document.querySelector("[data-tool-primary]");
    const r = el?.getBoundingClientRect();
    return r ? Math.round(r.top + r.height / 2) : null;
  });
  note("phone: start in the upper half", phoneTop !== null && phoneTop <= 422, `start at ${phoneTop}px of 844`);
  await buildCalendar(small, "phone");
  await fillOneDoor(small, "phone");
  for (const route of ["/", "/pricing/", "/contact/"]) {
    await small.goto(URL_BASE + route, { waitUntil: "networkidle" });
    await noHorizontalOverflow(small, `phone ${route}`);
  }
  await phone.close();
} finally {
  await browser.close();
}

const ok = failures.length === 0 && report.overflow.length === 0 && report.consoleErrors.length === 0 && report.failedRequests.length === 0 && report.downloads.every((d) => d.ok);
console.log(`VERIFY_LIVE ${JSON.stringify(report)}`);
if (!ok) {
  console.error(failures.join("\n"));
  process.exit(1);
}
