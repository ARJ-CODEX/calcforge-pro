/* CalcForge browser smoke by A.R.J: keypad, themes, drawer, modes, overflow. */
import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
/* Optional real-Chromium check: playwright-core is not a runtime
   dependency. Resolve it from PLAYWRIGHT_CORE_PATH, this repo, or the
   local audit tools; fail loudly (exit 2), never silently pass. */
let chromium = null;
for (const base of [process.env.PLAYWRIGHT_CORE_PATH,
                    path.join(root, "package.json"),
                    "/home/hatch/workspace/app-audit/tools/package.json"]) {
  if (!base) continue;
  try { chromium = createRequire(base)("playwright-core").chromium; break; } catch (e) {}
}
if (!chromium) {
  console.error("browser-check: playwright-core not found; set PLAYWRIGHT_CORE_PATH");
  process.exit(2);
}
const pwCache = process.env.HOME + "/.cache/ms-playwright";
const exeDir = fs.existsSync(pwCache)
  ? fs.readdirSync(pwCache).filter(d => d.startsWith("chromium_headless_shell")).sort().pop()
  : null;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ||
    (exeDir ? `${pwCache}/${exeDir}/chrome-headless-shell-linux64/chrome-headless-shell` : undefined),
  args: ["--no-sandbox"]
});
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] });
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
  assert.equal(await page.textContent("#result"), "62", "result BIG after =");
  assert.equal(await page.textContent("#preview"), "7×8+6", "expression small below after =");
  // 1.0.12: expression BIG first line; realtime result SMALL below, same after =
  for (const k of ["C", "5", "×", "5"]) await tap(k);
  assert.equal(await page.textContent("#preview"), "25", "realtime result small below before =");
  assert.equal(await page.textContent("#result"), "5×5", "expression BIG in main before =");
  await tap("=");
  assert.equal((await page.textContent("#expr")).trim(), "", "expression must NOT jump to top line");
  assert.equal(await page.textContent("#result"), "25", "result BIG after =");
  assert.equal(await page.textContent("#preview"), "5×5", "expression small below after =");
  // Annotated screenshot case
  for (const k of ["C","6","×","6","×","5","2","6","2","2","5","5","×","6","6"]) await tap(k);
  assert.equal(await page.textContent("#preview"), "12,503,117,880", "realtime result SMALL below before =");
  assert.equal(await page.textContent("#result"), "6×6×5262255×66", "expression BIG main before =");
  await tap("=");
  assert.equal(await page.textContent("#result"), "12,503,117,880", "result BIG after =");
  assert.equal(await page.textContent("#preview"), "6×6×5262255×66", "expression small below after =");
  // Screenshot case: double x tap must not break the live result
  for (const k of ["C","5","×","5","×","5","×","5","×","×","6","4","3","6","4","2","+","2","3"]) await tap(k);
  assert.equal(await page.textContent("#preview"), "402,276,273", "screenshot realtime result small below before =");
  assert.equal(await page.textContent("#result"), "5×5×5×5×643642+23", "screenshot expression BIG main before =");
  await tap("=");
  assert.equal(await page.textContent("#result"), "402,276,273"); assert.equal(await page.textContent("#preview"), "5×5×5×5×643642+23");
  // Trailing operator: expression BIG main, realtime result small below
  for (const k of ["C","9","×","9","5","×","9","6","5","×","6","×","6","×"]) await tap(k);
  assert.equal(await page.textContent("#preview"), "29,702,700");
  assert.equal(await page.textContent("#result"), "9×95×965×6×6×");
  await tap("⌫");
  assert.equal(await page.textContent("#preview"), "29,702,700");
  assert.equal(await page.textContent("#result"), "9×95×965×6×6");
  await tap("="); assert.equal(await page.textContent("#result"), "29,702,700"); assert.equal(await page.textContent("#preview"), "9×95×965×6×6");
  for (const k of ["×","2","="]) await tap(k);
  assert.equal(await page.textContent("#result"), "59,405,400", "chaining after =");
  await tap("C"); assert.equal(await page.textContent("#result"), "0");
  // Qwen 1.0.7 regressions (behavioral, real Chromium).
  for (const k of ["C", "5", "×", "−", "×"]) await tap(k);
  assert.equal(await page.textContent("#preview"), "5", "realtime result small below");
  assert.equal(await page.textContent("#result"), "5×", "5x-x must be 5x, never 5xx");
  for (const k of ["3", "="]) await tap(k);
  assert.equal(await page.textContent("#result"), "15"); assert.equal(await page.textContent("#preview"), "5×3");
  // Pointer tap blurs the key: Enter is equals, not a re-press (Lite bug).
  await tap("C");
  await page.evaluate(() => {
    const b = [...document.querySelectorAll(".key")].find(x => x.textContent === "7");
    b.focus();
    b.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    window.__keyBlurred = document.activeElement !== b;
  });
  assert.equal(await page.evaluate(() => window.__keyBlurred), true, "pointer tap blurs key");
  await page.keyboard.press("Enter");
  assert.equal(await page.textContent("#result"), "7", "Enter after tap is equals, not 77");
  // Back dialog blocks keyboard behind it; Tab trapped; Escape closes.
  for (const k of ["C", "5", "+", "5"]) await tap(k);
  await page.evaluate(() => window.__arjBack());
  await page.waitForSelector(".arj-back-dialog");
  await page.keyboard.press("9");
  await page.keyboard.press("Backspace");
  assert.equal(await page.textContent("#preview"), "10", "typing must not reach keypad behind dialog");
  assert.equal(await page.textContent("#result"), "5+5");
  await page.keyboard.press("Tab");
  assert.ok(await page.evaluate(() =>
    document.querySelector(".arj-back-dialog").contains(document.activeElement)),
    "Tab trapped in dialog");
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => !!document.querySelector(".arj-back-dialog")), false);
  assert.equal(await page.textContent("#preview"), "10");
  assert.equal(await page.textContent("#result"), "5+5");
  if (pro) {
    await page.click('[data-mode="sci"]');
    // MR: no concatenation; operand after operator; fresh after =.
    for (const k of ["MC", "C", "3", "M+", "C", "5", "MR"]) await tap(k);
    assert.equal(await page.textContent("#preview"), "15", "MR after value multiplies");
    assert.equal(await page.textContent("#result"), "5×(3)");
    for (const k of ["C", "5", "+", "MR"]) await tap(k);
    assert.equal(await page.textContent("#preview"), "8");
    assert.equal(await page.textContent("#result"), "5+3");
    await tap("="); await tap("MR");
    assert.equal(await page.textContent("#result"), "3", "MR after = starts fresh");
    // M+ with trailing operator adds the completed part.
    for (const k of ["MC", "C", "5", "+", "M+"]) await tap(k);
    assert.ok((await page.textContent("#toast")).includes("Memory: 5"), "M+ trailing operator");
    // Angle toggle after = drops stale expression/result state.
    for (const k of ["C", "sin", "9", "0", ")", "="]) await tap(k);
    assert.equal(await page.textContent("#result"), "1", "result BIG after =");
    assert.equal(await page.textContent("#preview"), "sin(90)", "expression small below after =");
    await tap("DEG");
    assert.equal((await page.textContent("#expr")).trim(), "", "angle toggle clears stale top line");
    assert.equal(await page.textContent("#result"), "1");
    await tap("RAD");
    // Converter empty is not zero; graph invalid/long notes honest.
    await page.click('[data-mode="convert"]');
    await page.fill("#conv-value", "");
    assert.equal(await page.textContent("#conv-out"), "—", "empty converter is not 0");
    await page.click('[data-mode="graph"]');
    await page.fill("#graph-expr", "(((");
    await page.click("#graph-draw");
    assert.ok((await page.textContent("#graph-note")).includes("Could not plot"));
    assert.ok((await page.evaluate(() =>
      document.querySelector("#graph").getAttribute("aria-label"))).includes("could not"));
    await page.evaluate(() => { document.querySelector("#graph-expr").value = "x".repeat(600); });
    await page.click("#graph-draw");
    assert.ok((await page.textContent("#graph-note")).includes("too long"), "graph length guard");
    await page.click('[data-mode="sci"]');
  }
  // Copy fallback when clipboard API is unavailable.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    document.execCommand = cmd => { window.__copyCmd = cmd; return true; };
  });
  await page.click("#btn-copy");
  assert.equal(await page.evaluate(() => window.__copyCmd), "copy", "copy fallback used");
  assert.ok((await page.textContent("#toast")).includes("Result copied"));
  // drawer + themes
  await page.click("#btn-menu");
  await page.waitForTimeout(420);
  assert.ok(await page.evaluate(() => document.querySelector("#drawer").classList.contains("on")));
  await page.click('[data-open="sheet-themes"]');
  await page.waitForTimeout(420);
  assert.equal(await page.evaluate(() => document.querySelectorAll(".themecard").length), pro ? 29 : 10);
  if (pro) {
    await page.evaluate(() => document.querySelector('[data-theme="svg-aurora"]').click());
    await page.waitForTimeout(1000);
    assert.equal(await page.evaluate(() => document.body.dataset.art), "aurora");
    assert.ok(await page.evaluate(() => {
      const g = document.querySelector(".aurora-art");
      return getComputedStyle(g).opacity === "1" &&
        getComputedStyle(document.querySelector(".theme-art")).opacity === "0.62" &&
        getComputedStyle(document.querySelector(".w1")).animationName === "art-drift";
    }), "animated SVG theme visible and animating");
    for (const [id, art] of [["svg-blossom","blossom"],["svg-lavender","lavender"],
      ["svg-bows","bows"],["svg-rose","rose"],["svg-xmastree","xmastree"],
      ["svg-xmassnow","xmassnow"],["svg-santa","santa"],
      ["svg-darkbat","darkbat"],["svg-anime","anime"]]) {
      await page.evaluate(t => document.querySelector(`[data-theme="${t}"]`).click(), id);
      await page.waitForTimeout(1000);
      assert.equal(await page.evaluate(() => document.body.dataset.art), art, id);
      assert.ok(await page.evaluate(a =>
        getComputedStyle(document.querySelector("." + a + "-art")).opacity === "1" &&
        getComputedStyle(document.querySelector(".theme-art")).opacity === "0.62", art),
        id + " visible");
    }
  }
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
    assert.equal(await page.textContent("#result"), "1"); assert.equal(await page.textContent("#preview"), "sin(90)");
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
  // Heavy-test regressions (MiniMax 1.0.5, synced Pro<->Lite).
  const storageKey = await page.evaluate(() => window.APP_CONFIG.storage);
  const histCount = () => page.evaluate(k =>
    JSON.parse(localStorage.getItem(k)).history.length, storageKey);
  for (const k of ["C", "5", "+", "5", "="]) await tap(k);
  assert.equal(await page.textContent("#result"), "10"); assert.equal(await page.textContent("#preview"), "5+5");
  for (const k of ["−", "3", "="]) await tap(k);
  assert.equal(await page.textContent("#result"), "7", "minus after = chains");
  const beforeRepeat = await histCount();
  await tap("="); await tap("=");
  assert.equal(await histCount(), beforeRepeat, "repeat equals duplicates history");
  for (const k of ["C", "1", "÷", "3", "=", "×", "3", "="]) await tap(k);
  assert.equal(await page.textContent("#result"), "1", "1/3 chain precision");
  // Closed overlays inert: no Tab stops off-screen.
  const offscreen = await page.evaluate(() =>
    [...document.querySelectorAll(".drawer, .sheet")]
      .filter(e => !e.classList.contains("on") && !e.inert).length);
  assert.equal(offscreen, 0, "closed drawer/sheets must be inert");
  assert.equal(await page.evaluate(() =>
    document.querySelector(".display").hasAttribute("aria-live")), false,
    "aria-live must not wrap whole display");
  // Glass at minimum must not fade digits.
  await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k));
    s.glass = 55; localStorage.setItem(k, JSON.stringify(s)); }, storageKey);
  await page.reload(); await page.waitForSelector(".key");
  assert.equal(await page.evaluate(() =>
    getComputedStyle(document.querySelector(".display")).opacity), "1",
    "glass must scale panel alpha, not fade display text");
  // Long expression: display capped, keys reachable, overflow zero.
  await page.evaluate(() => { for (let i = 0; i < 400; i++)
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "9", bubbles: true })); });
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 },
                    { width: 280, height: 653 }]) {
    await page.setViewportSize(vp); await page.waitForTimeout(150);
    const m = await page.evaluate(() => ({
      xOver: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      dispH: document.querySelector(".display").getBoundingClientRect().height,
      padH: document.querySelector("#pad").getBoundingClientRect().height,
      keyMin: Math.min(...[...document.querySelectorAll(".key")]
        .map(k => k.getBoundingClientRect().height)) }));
    assert.ok(m.xOver <= 0, "x overflow " + JSON.stringify({ vp, m }));
    assert.ok(m.dispH < vp.height * 0.55, "display capped " + JSON.stringify({ vp, m }));
    assert.ok(m.padH > 0 && m.keyMin >= 30, "keys usable " + JSON.stringify({ vp, m }));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // Back dirty guard reachable: dirty panel/sheet input asks Discard.
  if (pro) {
    await page.click('[data-mode="graph"]');
    await page.fill("#graph-expr", "2x+1");
    await page.evaluate(() => window.__arjBack());
    await page.waitForTimeout(100);
    assert.ok((await page.textContent("body")).includes("Discard"),
      "dirty graph input must ask Discard/Keep editing");
    await page.evaluate(() => [...document.querySelectorAll("button")]
      .find(b => b.textContent === "Keep editing").click());
    await page.click('[data-mode="sci"]');
  }
  // Pre-dump hardening regressions (2026-12-23, real Chromium).
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForSelector(".key");
  for (const k of ["1", "÷", "3", "="]) await tap(k);
  await page.click("#btn-copy"); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()),
    "0.3333333333333333", "copy is full precision, not the 3-decimal display");
  // Multi-tab: a calculation in a second tab must survive this tab's save.
  const page2 = await ctx.newPage();
  await page2.goto("file://" + path.join(root, "index.html"));
  await page2.waitForSelector(".key");
  for (const k of ["9", "+", "9", "="])
    await page2.evaluate(l => [...document.querySelectorAll(".key")]
      .find(b => b.textContent === l).click(), k);
  await page2.waitForTimeout(500);
  for (const k of ["C", "2", "+", "2", "="]) await tap(k);
  await page.waitForTimeout(500);
  const merged = await page.evaluate(k =>
    JSON.parse(localStorage.getItem(k)).history.map(h => h.e), storageKey);
  assert.ok(merged.includes("9+9") && merged.includes("2+2"),
    "multi-tab history merged, got " + merged.join(","));
  await page2.close();
  // Clear history: one tap only arms, second tap clears.
  await page.click("#btn-menu"); await page.waitForTimeout(450);
  await page.click('[data-open="sheet-history"]'); await page.waitForTimeout(450);
  const histBefore = await page.evaluate(() =>
    document.querySelectorAll(".histitem").length);
  assert.ok(histBefore >= 3, "history seeded for clear test");
  await page.click("#btn-clear-history"); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() =>
    document.querySelectorAll(".histitem").length), histBefore,
    "one tap must not clear history");
  await page.click("#btn-clear-history"); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() =>
    document.querySelectorAll(".histitem").length), 0, "second tap clears");
  await page.keyboard.press("Escape"); await page.waitForTimeout(450);
  // Storage full: in-memory history kept, user told, no silent trim.
  await page.evaluate(k => {
    const h = Array.from({ length: 100 }, (_, i) =>
      ({ e: "1+" + i, r: String(1 + i), v: String(1 + i), t: i + 1 }));
    const s = JSON.parse(localStorage.getItem(k)); s.history = h;
    s.historyClearedAt = 0; localStorage.setItem(k, JSON.stringify(s));
  }, storageKey);
  await page.reload(); await page.waitForSelector(".key");
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === window.APP_CONFIG.storage)
        throw new DOMException("quota", "QuotaExceededError");
      return orig.call(this, k, v);
    };
  });
  for (const k of ["7", "+", "7", "="]) await tap(k);
  await page.waitForTimeout(600);
  assert.match(await page.textContent("#toast"), /Storage full/,
    "storage-full failure is reported, not silent");
  await page.click("#btn-menu"); await page.waitForTimeout(450);
  await page.click('[data-open="sheet-history"]'); await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() =>
    document.querySelectorAll(".histitem").length), 101,
    "failed save keeps in-memory history intact");
  await page.keyboard.press("Escape"); await page.waitForTimeout(450);
  // Short window: keys keep 44px, page scrolls instead.
  await page.setViewportSize({ width: 340, height: 560 });
  await page.waitForTimeout(200);
  const shortWin = await page.evaluate(() => ({
    keyMin: Math.min(...[...document.querySelectorAll(".key")]
      .map(k => k.getBoundingClientRect().height)),
    xOver: document.documentElement.scrollWidth -
      document.documentElement.clientWidth }));
  assert.ok(shortWin.keyMin >= 44, "44px keys at 340x560: " + JSON.stringify(shortWin));
  assert.ok(shortWin.xOver <= 0, "no x overflow at 340x560");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForSelector(".key");
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 0, "horizontal overflow " + overflow);
  // Sibling-pattern regressions (CalcForge Lite round, verified in Pro).
  const seq = async keys => {
    await page.evaluate(() => [...document.querySelectorAll(".key")]
      .find(x => x.textContent === "C").click());
    for (const k of keys) await page.keyboard.press(k);
    return { result: await page.textContent("#result"),
             preview: await page.textContent("#preview") };
  };
  assert.equal((await seq(["%"])).result, "0", "leading % ignored");
  assert.deepEqual(await seq(["5", "+", "%", "="]),
    { result: "5", preview: "5+" }, "5+% never builds invalid expr");
  assert.equal((await seq(["1", ".", ".", "2", "="])).result, "1.2",
    "second dot in one number ignored");
  assert.equal((await seq([")"])).result, "0", "unmatched ) ignored");
  assert.equal((await seq(["(", "2", "+", "3", ")", "4", "="])).result, "20",
    "digit after ) multiplies implicitly");
  // Landscape: small preview line stays visible (display law).
  await page.setViewportSize({ width: 844, height: 390 });
  await seq(["9", "*", "9", "="]);
  const land = await page.evaluate(() => ({
    display: getComputedStyle(document.querySelector("#preview")).display,
    text: document.querySelector("#preview").textContent }));
  assert.notEqual(land.display, "none", "landscape preview visible");
  assert.equal(land.text, "9\u00d79");
  await page.setViewportSize({ width: 390, height: 844 });
  // Copy before = is full precision; invalid expr copies nothing.
  await tap("C"); for (const k of ["1", "\u00f7", "3"]) await tap(k);
  assert.equal(await page.textContent("#preview"), "0.333",
    "display max 3 decimals before =");
  await page.click("#btn-copy"); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()),
    "0.3333333333333333", "copy before = is full precision");
  await tap("C"); await page.keyboard.press("(");
  await page.click("#btn-copy"); await page.waitForTimeout(150);
  assert.equal(await page.textContent("#toast"), "Nothing to copy yet",
    "invalid expression copies nothing, honestly");
  // Empty-history clear is honest, not "cleared".
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForSelector(".key");
  await page.evaluate(() => document.querySelector('[data-open="sheet-history"]').click());
  await page.click("#btn-clear-history"); await page.waitForTimeout(100);
  assert.equal(await page.textContent("#toast"), "History is already empty");
  await page.evaluate(() => document.querySelector("#sheet-history [data-close]").click());
  // Multi-tab clear wins: cleared entries never resurrect.
  const page3 = await ctx.newPage();
  await page3.goto("file://" + path.join(root, "index.html"));
  await page3.waitForSelector(".key");
  await page.evaluate(() => {
    const tapKey = l => [...document.querySelectorAll(".key")]
      .find(x => x.textContent === l).click();
    tapKey("C"); tapKey("7"); tapKey("+"); tapKey("7"); tapKey("=");
  });
  await page.waitForTimeout(500);
  await page3.evaluate(() => {
    const st = JSON.parse(localStorage.getItem(window.APP_CONFIG.storage) || "{}");
    st.history = []; st.historyClearedAt = Date.now() + 1000;
    localStorage.setItem(window.APP_CONFIG.storage, JSON.stringify(st));
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const tapKey = l => [...document.querySelectorAll(".key")]
      .find(x => x.textContent === l).click();
    tapKey("C"); tapKey("1"); tapKey("=");
  });
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem(window.APP_CONFIG.storage)).history.map(h => h.e)),
    ["1"], "clear in other tab wins, no resurrection");
  await page3.close();
  // History reuse behaves like after =: digit fresh, operator chains
  // (Lite sync; never 25 then 3 = 253).
  const tapKey2 = async l => page.evaluate(label => {
    [...document.querySelectorAll(".key")].find(x => x.textContent === label).click();
  }, l);
  for (const k of ["C", "2", "5", "="]) await tapKey2(k);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    document.querySelector('[data-open="sheet-history"]').click();
    document.querySelector(".histitem").click();
  });
  await tapKey2("3");
  assert.equal(await page.textContent("#result"), "3",
    "history tap then digit starts fresh, never 253");
  for (const k of ["C", "2", "5", "="]) await tapKey2(k);
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    document.querySelector('[data-open="sheet-history"]').click();
    document.querySelector(".histitem").click();
  });
  for (const k of ["+", "5", "="]) await tapKey2(k);
  assert.equal(await page.textContent("#result"), "30",
    "history tap then operator chains from reused value");
  // Local clear wins against a stale tab write landing afterwards
  // (Lite sync: ext.includes(h) used to resurrect cleared history).
  await page.evaluate(() => {
    document.querySelector('[data-open="sheet-history"]').click();
    const b = document.querySelector("#btn-clear-history");
    b.click(); b.click();
    document.querySelector("#sheet-history [data-close]").click();
  });
  const stale = await ctx.newPage();
  await stale.goto("file://" + path.join(root, "index.html"));
  await stale.waitForSelector(".key");
  await stale.evaluate(() => {
    const s = JSON.parse(localStorage.getItem(window.APP_CONFIG.storage));
    s.history = [{ e: "9+9", r: "18", v: "18", t: Date.now() - 5000 }];
    s.historyClearedAt = 0;
    localStorage.setItem(window.APP_CONFIG.storage, JSON.stringify(s));
  });
  await page.waitForTimeout(600); // merge + persisted union save
  await page.evaluate(() =>
    document.querySelector('[data-open="sheet-history"]').click());
  assert.equal(await page.evaluate(() =>
    document.querySelectorAll(".histitem").length), 0,
    "stale tab write must not resurrect locally cleared history");
  assert.deepEqual(await page.evaluate(() =>
    JSON.parse(localStorage.getItem(window.APP_CONFIG.storage)).history), [],
    "merged clear is persisted, not only in memory");
  await page.evaluate(() =>
    document.querySelector("#sheet-history [data-close]").click());
  await stale.close();
  // Storage-full trims progressively to what fits, and says so
  // (the storage toast must not be overwritten by the theme toast).
  await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem(window.APP_CONFIG.storage) || "{}");
    st.history = Array.from({ length: 101 }, (_, i) =>
      ({ e: i + "+0", r: String(i), v: String(i), t: 1000 + i }));
    st.historyClearedAt = 0;
    localStorage.setItem(window.APP_CONFIG.storage, JSON.stringify(st));
  });
  await page.reload(); await page.waitForSelector(".key");
  await page.evaluate(() => {
    window.__origSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      try { if (JSON.parse(v).history.length > 40) throw new Error("quota"); }
      catch (e) { if (e.message === "quota") throw e; }
      return window.__origSetItem.call(this, k, v);
    };
    document.querySelector('[data-open="sheet-themes"]').click();
  });
  await page.evaluate(() =>
    document.querySelector('.themecard[data-theme="neon"]').click());
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() =>
    JSON.parse(localStorage.getItem(window.APP_CONFIG.storage)).history.length),
    40, "storage-full trims progressively to what fits");
  assert.match(await page.textContent("#toast"), /older history was trimmed/);
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__origSetItem;
    document.querySelector("#sheet-themes [data-close]").click();
  });
  // Small-window keys stay >= 44px (landscape + narrow).
  for (const [w, h] of [[844, 390], [280, 480]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(80);
    const m = await page.evaluate(() => ({
      keyMin: Math.min(...[...document.querySelectorAll(".key")]
        .map(k => k.getBoundingClientRect().height)),
      xOver: document.documentElement.scrollWidth -
        document.documentElement.clientWidth }));
    assert.ok(m.keyMin >= 44, `key height ${m.keyMin} at ${w}x${h}`);
    assert.ok(m.xOver <= 0, `x-overflow ${m.xOver} at ${w}x${h}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: process.env.CALCFORGE_SCREENSHOT || "/tmp/calcforge-pro-screenshot-mobile.png" });
  assert.deepEqual(errors, []);
  console.log("browser smoke OK pro=" + pro);
} finally {
  await browser.close();
}
