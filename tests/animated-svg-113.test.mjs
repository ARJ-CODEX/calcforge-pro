/* CalcForge Pro 1.0.13 animated SVG themes by A.R.J. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = n => fs.readFileSync(path.join(root, n), "utf8");
const C = createRequire(import.meta.url)("../core.js");

const ART = ["aurora", "vortex", "orbit", "ribbons", "blossom", "lavender",
  "bows", "rose", "xmastree", "xmassnow", "santa", "darkbat", "anime"];

test("thirteen animated SVG themes, 29 total, unique ids", () => {
  assert.equal(C.THEMES.length, 29);
  assert.deepEqual(C.THEMES.filter(t => t.art).map(t => t.art), ART);
  assert.equal(new Set(C.THEMES.map(t => t.id)).size, 29);
  for (const name of ["Blossom Hearts SVG", "Lavender Stars SVG",
    "Ribbon Bows SVG", "Rose Sparkle SVG", "Christmas Tree SVG",
    "Christmas Snow SVG", "Santa SVG", "Dark Bat SVG", "Anime Sky SVG"])
    assert.ok(C.THEMES.some(t => t.name === name), name);
});

test("no copyrighted hero name/logo text in app files", () => {
  for (const f of ["core.js", "index.html", "app.js", "GUIDE.md", "README.md"])
    assert.doesNotMatch(read(f), /batman|gotham|wayne|dc comics/i, f);
});

test("inline SVG groups match theme art, no blur filters", () => {
  const html = read("index.html");
  assert.match(html, /<svg class="theme-art"/);
  for (const a of ART)
    assert.match(html, new RegExp(`class="art ${a}-art"`), a);
  assert.doesNotMatch(html, /<filter|feGaussianBlur/);
  assert.match(html, /Themes \(29\)/);
});

test("SVG motion is transform/opacity only, reduced-motion respected", () => {
  const css = read("style.css");
  const block = css.slice(css.indexOf("/* 1.0.12 animated SVG"));
  assert.doesNotMatch(block, /backdrop-filter|filter\s*:/);
  for (const m of block.matchAll(/@keyframes [^{]+\{([\s\S]*?)\n\}/g)) {
    for (const d of m[1].matchAll(/([a-z-]+)\s*:/g))
      assert.ok(["transform", "opacity"].includes(d[1]),
        `keyframe property ${d[1]}`);
  }
  for (const a of ART)
    assert.match(css, new RegExp(`body\\[data-art="${a}"\\] \\.${a}-art`), a);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /body\.noanim/);
  assert.match(block, /body\.hidden \.theme-art \*\{animation-play-state:paused/);
});

test("display model unchanged", () => {
  const ds = C.displayState("62*54*64*5*6", { angle: "deg" });
  assert.equal(ds.main, "62*54*64*5*6");
  assert.equal(ds.top, "= 6,428,160");
});
