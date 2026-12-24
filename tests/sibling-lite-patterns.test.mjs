/* CalcForge Pro sibling-pattern regressions (2026-12-23 follow-up):
   patterns CalcForge Lite's pre-dump round fixed, verified present in
   Pro against real source, then fixed minimally. Behavioral proof
   lives in tests/browser-check.mjs (real Chromium: input hygiene,
   landscape preview, copy before/invalid, empty clear, multi-tab
   clear-wins, storage-full progressive trim, >=44px keys). */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const Core = createRequire(import.meta.url)(path.join(root, "core.js"));

test("input hygiene guards present (%, !, ), second dot, operator after paren)", () => {
  const app = read("app.js");
  assert.match(app, /token === "%" \|\| token === "!"/);
  assert.match(app, /token === "\)"/);
  assert.match(app, /num\[0\]\.includes\("\."\)/);
  assert.match(app, /expr\.endsWith\("\("\) && token !== "-"/);
  assert.match(app, /\/\[\)!\]\$\/\.test\(expr\)\) expr \+= "\*"/);
});

test("storage toast is never overwritten by the handler's own toast", () => {
  const app = read("app.js");
  assert.doesNotMatch(app, /save\(\); toast\(/);
  assert.doesNotMatch(app, /save\(\); buildHistory\(\); toast\(/);
});

test("multi-tab sync never clobbers the focused control", () => {
  const app = read("app.js");
  assert.match(app, /document\.activeElement !== el/);
  assert.match(app, /syncCheck\("#sound-toggle", state\.sound\)/);
  assert.match(app, /syncCheck\("#vibrate-toggle", state\.vibrate\)/);
});

test("keyboard handled keys preventDefault; Enter on a link is native", () => {
  const app = read("app.js");
  assert.match(app, /e\.key === "Enter" && \/BUTTON\|A\//);
  assert.match(app, /e\.preventDefault\(\); input\(e\.key\)/);
  assert.match(app, /e\.preventDefault\(\); backspace\(\)/);
});

test("dangling exponent previews as the number, 2e keeps meaning", () => {
  assert.equal(Core.displayState("1e-").validExpr, "1");
  assert.equal(Core.displayState("1e-").value, 1);
  assert.equal(Core.displayState("5+1e-").value, 6);
  assert.equal(Core.evaluate("2e"), 2 * Math.E);
  // final display model comment matches the wired behavior
  assert.match(read("core.js"), /Display model \(final, user 2026-12-18\)/);
  assert.doesNotMatch(read("core.js"), /positions do NOT change/);
});

test("electron package ships every asset index.html/manifest reference", () => {
  const html = read("index.html");
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map(m => m[1]).filter(r => !r.startsWith("http"));
  const manifest = JSON.parse(read("manifest.webmanifest"));
  refs.push(...manifest.icons.map(i => i.src));
  // electron-builder.json is the single effective config (dist:linux
  // passes --config); package.json carries no duplicate build block.
  const eb = JSON.parse(read("electron-builder.json"));
  for (const ref of refs)
    assert.ok(eb.files.includes(ref), `electron-builder.json missing ${ref}`);
  assert.ok(Array.isArray(eb.deb.depends) && eb.deb.depends.length > 0,
    "effective builder config carries deb depends");
  assert.match(eb.linux.desktop.entry.Categories, /Calculator/);
});

test(".gitignore covers release binaries; guide.js byte-syncs GUIDE.md", () => {
  const gi = read(".gitignore");
  for (const line of ["release/*.apk", "release/*.deb", "release/*.AppImage"])
    assert.ok(gi.split("\n").includes(line), line);
  globalThis.window = globalThis;
  eval(read("guide.js"));
  assert.equal(globalThis.GUIDE_TEXT, read("GUIDE.md"));
  assert.doesNotMatch(read("GUIDE.md"), /small gray line/);
});

test("laws intact: no backdrop-blur, 3-decimal display, sound/vibrate", () => {
  const css = read("style.css");
  assert.doesNotMatch(css, /backdrop-filter|filter:\s*blur/);
  assert.equal(Core.formatNumber(1 / 3), "0.333");
  assert.equal(Core.plainNumber(1 / 3), "0.3333333333333333");
  const app = read("app.js");
  assert.match(app, /id="sound-toggle"|#sound-toggle/);
  assert.match(read("index.html"), /id="sound-toggle"/);
  assert.match(read("index.html"), /id="vibrate-toggle"/);
  assert.match(read("android/AndroidManifest.xml"), /android\.permission\.VIBRATE/);
  assert.doesNotMatch(read("android/AndroidManifest.xml"), /INTERNET/);
});

test("clear in either tab wins; merged state persisted, no ping-pong (Lite sync)", () => {
  const app = read("app.js");
  assert.match(app, /if \(clearedAt === 0 \|\| h\.t > clearedAt\) merged\.push\(h\)/);
  assert.doesNotMatch(app, /ext\.history\.includes\(h\)/);
  assert.match(app, /if \(mergeDiffers\) saveSoon\(\)/);
  assert.match(app, /Math\.min\(p\.historyClearedAt, Date\.now\(\)\)/);
});

test("history reuse is justEval: digit fresh, operator chains (Lite sync)", () => {
  const app = read("app.js");
  assert.match(app, /closeSheets\(\); render\(false\);\n(?:.*\n)*?\s+justEval = true;/);
});
