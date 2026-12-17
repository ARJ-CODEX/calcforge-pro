# CalcForge Pro lessons

- Safe parser, never eval: a recursive-descent evaluator rejects hostile
  input (names, separators, oversized expressions) instead of executing it.
- Percent is ambiguous: `50%` is postfix (0.5) while `10%3` is modulo.
  The parser decides from the following token; the guide must state the
  exact behavior (`200+10%` = 200.1, use `200*1.1` for plus ten percent).
  Guide text was corrected after checking parser behavior.
- Icon geometry must be computed inside the body box: the first icon draft
  let the last key row overflow the calculator body and clip at the frame.
  Contact-sheet inspection at circle/squircle/rounded masks caught it;
  key height and row pitch were reduced until every row sits inside.
- Scientific keypad order: flowing the 4-column basic grid into 5 columns
  scrambled digit order. Scientific mode uses an explicit 5-column layout.
- Inline `style=` attributes violate `style-src 'self'` CSP (ChatForge
  lesson): theme cards set colors through CSSOM, panels use `hidden`.
- Persian/Arabic digit glyphs exist in core.js only as normalization input;
  display is always English. The language test allows those glyphs only.
- No network permission at all: a calculator needs none, so the manifest
  omits INTERNET and cleartext, and CSP sets `connect-src 'none'`.
- Rust deferred with measurements (docs/RUST_ASSESSMENT.md): about
  3-6 us per evaluation is far below frame budget.
- Graph substitution must not use `\bx\b`: `2x` and `3x+1` silently plotted
  nothing (digit before x kills the word boundary). Replace x/X only when
  not flanked by letters, so `exp(x)` stays intact. An all-null plot must
  say so under the graph instead of claiming success.
- Oversized graph input is a freeze: 481 per-point substitutions of a
  200 KB expression took 4.2 s. Cap length before the loop (0 ms after).
- Converter own-property checks: `in` resolves inherited names, so
  `__proto__`/`constructor`/`toString` units returned NaN and invalid
  temperature units silently meant Kelvin. Validate finite value, own
  category/unit, and temperature whitelist.
- Hostile history: cap every stored field (e, r, v), not just e. A 100 KB
  result rendered into the sheet and a 100 KB value became the expression.
  Escaping already prevented XSS; length caps prevent the freeze.
- Multi-character key tokens after equals must replace, not append:
  MR recalling 123 after `10=` produced `10123`; `abs(` appended too.
  Single-letter keyboard input after equals has the same trap.
- Pointer-tapped keys keep focus, so a later hardware Enter re-presses
  that key (and Enter on a focused key plus a global equals handler
  double-acts). Blur after pointer clicks only (detail > 0); keyboard
  activation keeps focus. Letters must be typeable: `sin(90)`.
- `type=number` inputs silently drop Persian/Arabic digits before JS can
  normalize them, and the locale helper referenced a copied
  `window.ChatForgeCore` name, so normalization never ran. Use text
  inputs with inputmode and check copied helper names per app.
- Empty converter value is not 0: `Number("")` converted to `0 cm`.
- Scientific pad (8 rows) clipped keys at 320x568, 280x653 and landscape
  with `overflow:hidden` on body: equals was unreachable. Compact
  breakpoints by height; very short screens scroll instead of clipping.
- Reduced motion must remove animations, not shrink them to 0.001s with
  infinite iteration. Sheets/drawer need dialog roles, focus move/trap/
  restore, aria-pressed on modes/themes, descriptive key labels, and
  Android back must close an open sheet/drawer before exiting (shell
  evaluateJavascript hook, still no JS bridge).
- Programmer negatives must round-trip: toBase emitted `-FF` while
  fromBase rejected it in non-decimal bases.
- Lambdas do not compile against the android.jar bootclasspath in this
  manual pipeline (no LambdaMetafactory in the stub jar): use anonymous
  classes in the shell, which also keeps the dex class list explicit.

- Icon framing lesson (2026-12-16): legacy launcher icons that fill 84-95% of the canvas get their frame cropped by circle/squircle launcher masks, and a missing roundIcon leaves round launchers to guess. Fix: inset launcher artwork to 75% of the 192px canvas with transparent padding, ship ic_launcher_round, declare android:roundIcon, and verify with a mask/size contact sheet (circle/squircle/rounded, 96/64/48/32) before release. Maskable icons must also be inset, not identical to the unmasked icon.

- **Back law (2026-12-17).** Root Back must ask Stay/Exit; internal Back is immediate unless unsaved data or a running operation would be lost, then Discard/Keep editing. The Android shell asks the page (`window.__arjBack()`) before any WebView history step, because history-first Back silently discarded dirty sheets in CalcForge Pro. The page tracks form edits against their focus-time values (autosave/search/composer surfaces excluded per app) and exits only through the native `exitApp` bridge after the user chooses Exit; if the page cannot answer, the shell shows a native Stay/Exit dialog instead of finishing silently.

## Permanent-test audit group B (2026-12-17)

- Verified: parser rejects `9^9^9`, division by zero, `sqrt(-1)`, `1e999`, `__proto__`, deep nesting and huge factorials with clear errors; no eval/Function.
- Maskable icon regenerated opaque full-bleed (glossy black) with artwork fitted to the 66/108 safe-circle width; previously transparent corners and/or artwork beyond the safe circle (Canvas excepted, see its note).
- Permanent regression tests: `tests/permanent-tests.test.mjs` (CSP/no inline styles, maskable opacity/safe circle, back-law presence, staged-APK dex completeness incl. inner classes + round icon + launcher inset, adversarial core inputs). E1 static/unit; Chromium CSP/overflow/back-dialog checks were E2 in the audit; real-phone install/launch/icon/back remains E4-pending and untested.
- Root Back verified in Chromium: single `__arjBack()` opens Stay/Exit, Back while dialog = Stay (single dialog, no stacking).
