/* CalcForge browser smoke by A.R.J: keypad, themes, drawer, modes, overflow. */
import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire("/home/hatch/workspace/app-audit/tools/package.json");
const { chromium } = require("playwright-core");
const exeDir = fs.readdirSync(process.env.HOME + "/.cache/ms-playwright")
  .filter(d => d.startsWith("chromium_headless_shell")).sort().pop();
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/${exeDir}/chrome-headless-shell-linux64/chrome-headless-shell`,
  args: ["--no-sandbox"]
});
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", e => errors.push("PAGEERROR " + String(e)));
  await page.goto("file://" + path.join(root, "index.html"));
  await page.waitForSelector(".key");
  const pro = await page.evaluate(() => window.APP_CONFIG.pro);
  const tap = async label => {
    await page.evaluate(l => {
      const b = [...document.querySelectorAll(".key")].find(x => x.textContent === l);
      if (!b) throw new Error("key not found " + l);
      b.click();
    }, label);
  };
  for (const k of ["7", "×", "8", "+", "6", "="]) await tap(k);
  assert.equal(await page.textContent("#result"), "62");
  // drawer + themes
  await page.click("#btn-menu");
  await page.waitForTimeout(420);
  assert.ok(await page.evaluate(() => document.querySelector("#drawer").classList.contains("on")));
  await page.click('[data-open="sheet-themes"]');
  await page.waitForTimeout(420);
  assert.equal(await page.evaluate(() => document.querySelectorAll(".themecard").length), 10);
  await page.evaluate(() => document.querySelector('[data-theme="neon"]').click());
  assert.equal(await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()), "#00f0ff");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(420);
  // history persisted
  await page.reload();
  await page.waitForSelector(".key");
  await page.click("#btn-menu"); await page.waitForTimeout(420);
  await page.click('[data-open="sheet-history"]'); await page.waitForTimeout(420);
  assert.ok((await page.textContent("#histlist")).includes("62"));
  await page.keyboard.press("Escape"); await page.waitForTimeout(420);
  if (pro) {
    await page.click('[data-mode="sci"]');
    for (const k of ["C", "sin", "9", "0", ")", "="]) await tap(k);
    assert.equal(await page.textContent("#result"), "1");
    await page.click('[data-mode="convert"]');
    await page.fill("#conv-value", "1");
    await page.selectOption("#conv-cat", "length");
    await page.selectOption("#conv-from", "in");
    await page.selectOption("#conv-to", "mm");
    assert.ok((await page.textContent("#conv-out")).includes("25.4"));
    await page.click('[data-mode="programmer"]');
    await page.fill("#prog-value", "255");
    assert.ok((await page.textContent("#prog-out")).includes("FF"));
    await page.click('[data-mode="graph"]');
    await page.waitForTimeout(300);
    assert.ok((await page.textContent("#graph-note")).includes("sin(x)"));
    await page.click('[data-mode="sci"]');
  }
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, "horizontal overflow " + overflow);
  await page.screenshot({ path: path.join(root, "docs/screenshot-mobile.png") });
  assert.deepEqual(errors, []);
  console.log("browser smoke OK pro=" + pro);
} finally {
  await browser.close();
}
