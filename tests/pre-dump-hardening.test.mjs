/* Pre-dump hardening regressions (2026-12-23) by A.R.J.
   Behavioral counterparts live in tests/browser-check.mjs (real Chromium):
   multi-tab merge, storage-full honesty, two-tap clear, full-precision
   copy, 44px keys at the desktop minimum window. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const Core = createRequire(import.meta.url)(path.join(root, "core.js"));

test("fresh checkout: devDependencies match lockfile root, scripts exist", () => {
  const pkg = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  assert.deepEqual(pkg.devDependencies, lock.packages[""].devDependencies,
    "npm ci must install electron/electron-builder on a fresh checkout");
  assert.match(pkg.scripts.test, /node --test/);
  assert.match(pkg.scripts.start, /electron/);
  assert.match(pkg.scripts["dist:linux"], /electron-builder/);
});

test(".gitignore and CI keep generated/secret files out of source pushes", () => {
  const gi = read(".gitignore");
  for (const entry of ["node_modules/", "dist/", "android/build/", "tmpbuild/",
                       "*.keystore", ".env"])
    assert.ok(gi.includes(entry), ".gitignore missing " + entry);
  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /npm ci/);
  assert.match(ci, /npm test/);
});

test("storage: multi-tab merge, honest storage-full, two-tap clear", () => {
  const app = read("app.js");
  assert.match(app, /addEventListener\("storage"/, "other-tab writes merge, not overwritten");
  assert.match(app, /historyClearedAt/, "a clear in one tab wins over merge");
  assert.match(app, /Storage full: changes could not be saved/);
  assert.match(app, /Storage full: older history was trimmed to save/);
  assert.doesNotMatch(app, /state\.history = state\.history\.slice\(0, 40\)/,
    "no silent in-memory truncation on save failure");
  assert.match(app, /Tap again to clear/, "history clear needs confirmation");
});

test("copy is full precision; domain errors are honest", () => {
  const app = read("app.js");
  assert.match(app, /C\.plainNumber\(value\)/);
  assert.throws(() => Core.evaluate("log(0)"), /Logarithm needs a positive number/);
  assert.throws(() => Core.evaluate("ln(-1)"), /Logarithm needs a positive number/);
  assert.throws(() => Core.evaluate("sqrt(-1)"), /Square root needs/);
  assert.throws(() => Core.evaluate("asin(2)"), /Inverse trig needs/);
  assert.equal(Core.evaluate("log(100)"), 2);
});

test("build.py: current notes, sums keep Linux, staged assets hash-checked", () => {
  const build = read("android/build.py");
  assert.match(build, /CalcForge Pro \{VERSION\} for Android and Linux/);
  assert.doesNotMatch(build, /1\.0\.15 for Android|20 themes|Android only/);
  assert.match(build, /linux-amd64\.deb/);
  assert.match(build, /linux-x86_64\.AppImage/);
  assert.match(build, /sha256\(stage \/ name\) == sha256\(src\)/);
});

test("docs state Android and Linux; desktop navigation locked to bundled page", () => {
  for (const f of ["GUIDE.md", "README.md", "index.html"])
    assert.doesNotMatch(read(f), /Android only|for Android:/, f);
  const main = read("main.js");
  assert.match(main, /url!==indexUrl/, "will-navigate refuses other file:// URLs");
  assert.match(main, /github\\\.com\\\/ARJ-CODEX/, "external open limited to owner repo");
  const css = read("style.css");
  assert.match(css, /@media \(max-height:600px\)\{[^}]*overflow-y:auto/,
    "short screens scroll instead of shrinking keys");
});
