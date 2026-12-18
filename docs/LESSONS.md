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

## Smoothness lesson (2026-12-17, real-phone report)

- User reported CalcForge Pro 1.0.1 very slow / not smooth, with extra processes.
- Root cause measured in headless Chromium (390x844, DSF 2, 4x CPU throttle,
  180 taps one per frame): JS handler cost was trivial (median 0.1 ms) — the
  cost was rendering. An oversized (inset:-30%) aurora layer with
  filter:blur(46px) animated forever, two blurred floating orbs, and
  backdrop-filter on every key/panel (57 elements Pro, 30 Lite) forced a
  full re-blur of every translucent surface each frame; key box-shadows
  were the next-largest paint cost. Frame median/p95 before: Pro
  116.7/266.7 ms, Lite 49.9/100 ms. After removing backdrop blur, infinite
  animations, key shadows and glow text-shadow (transform/opacity motion
  only, static aurora, gloss-gradient keys): median 16.7 ms both.
- Processes: no services/workers/intervals existed; the only timer is a
  one-shot toast timeout. Android WebView still runs its own sandboxed
  renderer process (platform behaviour, cannot be removed in a WebView
  shell); it is now bound to the activity, waived when hidden, timers
  pause in background, and safe browsing/geolocation/WebSQL/HTTP cache/
  multiple windows are off. Exit destroys the WebView and bridge.
- Rule: never ship backdrop-filter over an animated background, infinite
  full-screen blur animation, or shadows on every key in a WebView app.
  Headless numbers are relative evidence (software rendering); real-phone
  smoothness still needs user confirmation on device.

- Display law (1.0.3, real-phone report): the live preview must never
  replace the main display before = is pressed. Typing 5×5 showed 25 in
  both places; now the main display keeps the current entry, the preview
  line alone shows = 25, and only = moves the result to the main display.
  Regression-tested in the browser smoke for both calculators.
- Key click at gain 0.05 was too quiet on a real phone; peak 0.22 with a
  6 ms attack is clearly audible without clipping (single triangle tone).

- 1.0.4: a trailing operator made the entry regex fail and the fallback duplicated the full expression into the main display while the preview vanished. Display is now one tested model (displayState): expression top, current entry main, live result below, trailing operators stripped for preview/equals. Engine libraries were researched and rejected on size/security with measurements; the small no-eval parser stays.

- 1.0.5 MiniMax lessons: exclude:"body" in the shared Back-law block made
  every input "excluded", so Discard/Keep-editing could never fire and
  unsaved input was lost silently — a selector that matches everything is
  a dead guard; test reachability, not presence. A vibration toggle
  without the VIBRATE permission is dead UI; verify permissions in the
  built APK manifest, not just the source. Glass opacity on a container
  fades its text (contrast 15.4 -> 6.0); scale surface alpha instead.
  Pro/Lite divergence caused most findings: heavy-test blocks and core
  logic are now synced both ways with identical regression tests.
  Percent must bind to the whole term, plainNumber must round-trip full
  precision for chaining, and a grep test for setSafeBrowsingEnabled
  passed while the value was set twice — assert call count/order.

- 1.0.6 display (user screenshot, supersedes 1.0.3-1.0.5 display law):
  small gray expression on top, BIG main display shows the live result
  BEFORE = is pressed; after =, top shows "expression =" and main keeps
  the result. The screenshot also exposed double-operator input
  ("5xx643642") silently killing the live result: a second operator now
  replaces the first (minus after x//^ still negative). Screenshot case
  regression-tested in tests/display-106.test.mjs + browser smoke, synced
  Pro<->Lite.

- 1.0.7 display correction (user annotated screenshot, supersedes the
  1.0.6 display law): the expression being typed must be in the BIG main
  display first; the live result is shown only in the small gray top
  line ("= 12,503,117,880"), never big before =. After =, result moves
  to the big main display and the top line shows "expression =".
  Misreading which line the user meant shipped the inverse in 1.0.6;
  regression-tested with the annotated screenshot case in
  tests/display-107.test.mjs + browser smoke, synced Pro<->Lite.

- 1.0.7 Qwen4-Max review (7/10): sibling divergence again (Lite lacked
  Pro's key-blur, converter-empty and graph-note fixes) — sync shared
  blocks both ways every release. A shadowed CFG in the Back-law IIFE
  made Pro return to Basic instead of Scientific. Modal dialogs must
  block the global keydown handler, not just sheets/drawer. MR/M+ must
  use the same validExpr model as equals. A claimed P0 literal newline
  in core was a dump artifact: verify with node --check before fixing.

- 1.0.8 display correction (user explicit, supersedes 1.0.7): realtime
  result must come down in the BIG main display before =; expression is
  the small gray top line. After =, top "expression =", result big.
  Regression-tested with the screenshot case in
  tests/display-108.test.mjs + browser smoke, synced Pro<->Lite.

- 1.0.9 display final clarification (user, swap lines only): expression
  comes DOWN into BIG main while typing; realtime result SMALL on top,
  never big before =. After = result big, expression= top. Do not flip
  this again: 1.0.8 (result big) was explicitly rejected by the user.

- Display 1.0.10 (2026-12-17): expression BIG first line, realtime result SMALL below it (64×4 / 256); after = result big, expression= small above. Do not flip again.

- Display 1.0.11 (2026-12-17, user screenshot after =): after = NOTHING
  moves. Expression stays BIG line 1 with = appended, result stays
  SMALL below where the realtime result was. Never send the
  expression to the small top line. Copy must read the small result
  line after =, not the big expression. Key sound peak 0.38 and
  vibration 18/28/55ms (8ms/0.22 was too quiet/weak). Equals must not
  block on localStorage history save or forced-reflow pop.

- Animated SVG themes 1.0.12 (Pro only): generated inline SVG, transform/opacity only, no blur/backdrop-filter, pause on hidden, reduced-motion + Animations toggle respected; frame-profile before release. Lite unchanged.
- Animated SVG themes 1.0.13: girly (hearts/stars/bows/rose), Christmas tree/snow, Santa, original Dark Bat silhouette (no copyrighted logo/name) and original anime sky; same transform/opacity, hidden-pause, reduced-motion rules. Only themes changed.

- Display 1.0.14 (2026-12-18, user): after = result BIG first line, expression SMALL below (30 over 6x5); taller display box. Supersedes 1.0.11 after-= model. Before = unchanged.
