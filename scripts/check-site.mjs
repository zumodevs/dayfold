import { chromium } from "playwright";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch();
const page = await browser.newPage({
  locale: "en-US",
  viewport: { width: 1380, height: 940 },
});
page.setDefaultTimeout(5000);
const errors = [];
page.on("requestfailed", (r) => errors.push(r.url().slice(0, 200)));
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (e) => {
  if (e.type() === "error") errors.push(e.text());
});
page.on("request", (r) => {
  if (/^https?:/.test(r.url())) errors.push(r.url());
});
try {
  await page.goto(pathToFileURL(resolve("site-dist/index.html")).href);
  const links = await page
    .locator("a")
    .evaluateAll((as) => as.map((a) => a.href));
  for (const link of links)
    if (link.startsWith("file:")) assert(existsSync(fileURLToPath(link)), link);
  const targets = await page
    .locator("[data-install]")
    .evaluateAll((links) => links.map((a) => a.href));
  assert.equal(targets[0], targets[1]);
  if (
    existsSync(
      "src-tauri/target/release/bundle/nsis/Dayfold_0.4.2_x64-setup.exe",
    )
  )
    assert(targets[0].endsWith("Dayfold_0.4.2_x64-setup.exe"));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "site-dist/website.png" });
  for (const view of ["search", "timeline", "wrapped", "overview"]) {
    await page.locator('[data-view="' + view + '"]').click();
    await page.locator("#shot").evaluate((img) => img.decode());
    assert(
      (await page.locator("#shot").getAttribute("src")).endsWith(view + ".png"),
    );
  }
  await page.locator(".enlarge").click();
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".locale select").selectOption("fr");
  await page.locator(".locale select").focus();
  await page.locator(".locale select").evaluate((el) => el.blur());
  await page.mouse.move(0, 0);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.locator("#shot").evaluate((img) => img.decode());
  await page.waitForTimeout(300);
  await page.screenshot({ path: "site-dist/website-fr.png" });
  for (const width of [
    320, 375, 420, 720, 781, 800, 920, 956, 1000, 1160, 1440,
  ]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow at " + width,
    );
  }
  await page.getByText("Votre vie en ligne.", { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(() => innerWidth < document.body.scrollWidth),
    false,
  );
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: "site-dist/mobile-fr.png" });
  await page.getByText("Français", { exact: true }).click();
  await page.locator(".guide h1").waitFor();
  await page.goBack();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.locator("#menu").click();
  await page.locator("#links.open").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".locale select").selectOption("en");
  await page.locator(".demo").first().click();
  await page.locator(".event").first().waitFor();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByText("Digital Wrapped", { exact: true }).first().click();
  await page.locator("canvas").waitFor();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator(".identity").click();
  await page.locator("#installer").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Offline site, local links, French, mobile and standalone demo passed",
  );
} finally {
  await browser.close();
}
