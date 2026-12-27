import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { join } from "node:path";
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 1000 },
  locale: "en-US",
  reducedMotion: "reduce",
});
page.setDefaultTimeout(5000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (e) => {
  if (e.type() === "error") errors.push(e.text());
});
await page.route("**/*", async (r) => {
  const url = new URL(r.request().url());
  if (url.hostname !== "test.local") {
    errors.push(url.hostname);
    return r.abort();
  }
  let file = url.pathname.slice(1) || "index.html";
  return r.fulfill({ path: join("dist", file) });
});
const click = (label) =>
  page.getByRole("button", { name: label, exact: true }).first().click();
const snap = async (name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    name,
  );
  await page.screenshot({ path: "docs/screenshots/" + name + ".png" });
};
try {
  await mkdir("docs/screenshots", { recursive: true });
  await page.goto("https://test.local/");
  await page.locator(".event").first().waitFor();
  await snap("overview");
  await page.locator(".month").nth(3).click();
  await page.locator(".event").first().waitFor();
  assert.equal(
    await page.locator("input[type=date]").first().inputValue(),
    "2026-04-01",
  );
  await page.keyboard.press("Control+k");
  await page.locator(".palette input").fill("hike");
  await page.locator(".hits .brand").first().waitFor();
  await page.waitForTimeout(400);
  await snap("palette");
  await page.getByRole("option", { name: /^All results/ }).click();
  await page
    .getByText("I found the perfect spot for our sunrise hike!")
    .first()
    .waitFor();
  await snap("search");
  await page.locator(".event").first().click();
  await page.locator("[data-selected=true]").waitFor();
  await page.keyboard.press("Escape");
  await click("Timeline");
  await page.locator(".event").first().waitFor();
  await snap("timeline");
  await click("People");
  await page.locator(".line").first().waitFor();
  await snap("people");
  await click("Lost touch · 2");
  await page.locator(".line").nth(1).click();
  await page.locator(".chip").waitFor();
  await page.locator(".event").first().waitFor();
  await click("Sensitive data");
  await page.locator(".line").nth(3).waitFor();
  await snap("sensitive");
  await page.locator(".line").first().click();
  await page.locator("[data-selected=true]").waitFor();
  await page.keyboard.press("Escape");
  await click("Digital Wrapped");
  await page.getByLabel(/^Messages/).uncheck();
  await snap("wrapped");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    click("Save PNG"),
  ]);
  const png = await readFile(await file.path());
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1350);
  await click("Import data");
  await page.getByRole("dialog").getByText("Spotify", { exact: true }).click();
  await page.getByText(/Extended streaming history/).waitFor();
  await snap("import");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Overview" }).first().click();
  const river = page.locator(".river canvas");
  await river.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  assert.match(await river.getAttribute("aria-valuetext"), /January 2/);
  await river.hover({ position: { x: 600, y: 120 } });
  await page.waitForTimeout(500);
  await page.screenshot({ path: "docs/screenshots/lens.png" });
  await page.mouse.down();
  await page.mouse.move(900, 400, { steps: 4 });
  await page.mouse.up();
  await page.locator(".event").first().waitFor();
  const range = await page
    .locator("input[type=date]")
    .evaluateAll((n) => n.map((i) => i.value));
  assert(range[0] < range[1], range.join());
  await click("Settings");
  await page.locator("select").selectOption("fr");
  await click("Vue d’ensemble");
  await page.locator(".event").first().waitFor();
  await snap("overview-fr-light");
  await click("Chronologie");
  await page.locator(".event").first().waitFor();
  await snap("timeline-fr");
  await click("Recherche");
  await page.locator(".query input").fill("hike");
  await page.locator(".event").first().waitFor();
  await snap("search-fr");
  await click("Digital Wrapped");
  await page.locator("canvas").waitFor();
  await snap("wrapped-fr");
  await click("Paramètres");
  await page.getByLabel("Mode sombre").check();
  await click("Vue d’ensemble");
  await page.locator(".event").first().waitFor();
  await click("2025");
  await page.locator(".event").first().waitFor();
  await snap("overview-fr");
  await page.setViewportSize({ width: 390, height: 844 });
  await snap("mobile");
  await click("Ouvrir le menu");
  await click("Confidentialité");
  await page.getByText("Centre de confidentialité").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Demo, filtering, context, language, theme, navigation and PNG passed",
  );
} finally {
  await browser.close();
}
