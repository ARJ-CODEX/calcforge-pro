# CalcForge Pro User Guide

**Current version:** 1.0.18 (2026-12-26) · **Official downloads:** [GitHub Releases](https://github.com/ARJ-CODEX/calcforge-pro/releases) (tag `v1.0.18`)

CalcForge Pro for Android and Linux: scientific calculator, unit converter, programmer mode and graph plotter with 29 themes, by A.R.J. Publisher: A.R.J.

## Getting started
Tap numbers and operators. The big display shows the
expression you are typing; the small line below it shows the
realtime result (for example 25) before you press =.
Tap = to finish: the result shows big on the first line
with the expression small on the line below it, and the calculation
is saved to History.
Tap the copy button to copy the result at full precision
(the display shows at most 3 decimal places). Backspace deletes the last digit,
operator or function name. C clears everything.

## Menu
The hamburger menu (top left) opens History, Themes, Settings and this guide.
Swipe right starting a little in from the left edge to open it (the very edge is Android's Back gesture). Escape or tapping outside closes panels.

## Themes and transparency
Twenty-nine themes are included: Forge Black Gold, Gaming Neon, Cyber Red,
Royal Gold, Midnight Blue, Emerald Arena, Sunset Drive, Arctic Glass,
Candy Pop, Mono Carbon and six gaming themes — RGB Arena, Toxic Reactor,
Void Runner, Plasma Strike, Dragon Ember and Frostbyte Arena, plus thirteen animated SVG themes — Aurora SVG Flow, Ember SVG Vortex, Frost SVG Orbit, Plasma SVG Ribbons, Blossom Hearts, Lavender Stars, Ribbon Bows, Rose Sparkle, Christmas Tree, Christmas Snow, Santa, Dark Bat and Anime Sky (all original artwork). Panels use real transparency over the theme artwork; SVG motion is transform/opacity only, pauses when hidden, and key presses stay smooth. In Settings you can
adjust panel transparency, turn animations off, and turn key
sound and vibration on or off. The app also respects
the system reduced-motion setting.

## History
The last 200 calculations are kept on this device only. Tap an entry to
reuse its result. Clear history from the History panel (tap Clear history
twice to confirm; clearing cannot be undone). Nothing is uploaded:
the app has no network permission and works fully offline.

## Scientific mode (Pro)
- DEG/RAD switches angle units for sin, cos and tan.
- Functions: sin, cos, tan, ln, log (base 10), sqrt, abs; constants pi and e.
- Powers with x^y and x-squared, factorial n!, reciprocal 1/x, parentheses.
- Memory: MC clears, MR recalls, M+ and M- add or subtract the current value.
- Percent applies to the whole term: `50%` is 0.5, `200+10%` is 200.1 and
  `100/(2+3)%` is 0.2; use `200*1.1` to add ten percent. Between two
  values `%` is modulo: `10%3` is 1.
- A hardware keyboard works too: digits, operators and function names
  such as `sin(90)` can be typed directly.

## Unit converter (Pro)
Length, mass, volume, time, data, speed, area and temperature.
Type a value, choose units, and tap swap to reverse the direction.
Conversion factors use exact definitions where they exist
(for example 1 inch = 25.4 mm and 1 pound = 0.45359237 kg).

## Programmer mode (Pro)
Enter a whole number in decimal, hexadecimal, octal or binary and see all
four bases at once. Negative values are accepted in every base, for
example `-FF` in hexadecimal. Invalid digits are rejected.

## Graph (Pro)
Type a function of x such as `sin(x)`, `2x + 1`, `x^2 - 3` or
`sqrt(abs(x))`, choose the x range, and tap Draw. Gaps where the function
is undefined are left blank, and an expression that cannot be plotted is
reported under the graph instead of drawing an empty curve.

## Numbers and language
The interface and numerals are always English, even on devices set to other
locales. Persian and Arabic digits typed on a hardware keyboard are
converted to English digits automatically.

## Data safety
History, theme and settings live only in private on-device storage.
There are no accounts, no tracking, no advertisements and no network access. The A.R.J link icons (GitHub, apps home and donate) open in your browser; the calculator itself makes no network requests.
Uninstalling the app deletes its data.

## Troubleshooting
- "Cannot divide by zero": check the divisor in the expression.
- "Missing closing parenthesis": every ( needs a matching ).
- "Result is too large": the value exceeds what a calculator display can hold.
- If the display looks crowded, rotate the phone or reduce system font size;
  keys keep a minimum touch target and text never overflows its frame.

## Back button
Pressing Android Back on the main screen asks Stay or Exit before CalcForge Pro closes. Inside the app, Back closes the open panel immediately. Settings save instantly. If a converter, programmer or graph field has
unsaved edits, Back asks Discard or Keep editing instead of losing them.

## Platform notes
Android (signed with the A.R.J Android release key) and Linux
(AppImage and .deb, unsigned). No Web or PWA release.

## Support and Pro
CalcForge Pro is part of the FORGE family by A.R.J. A paid Pro path is planned;
no Pro checkout is configured yet, the free calculator remains fully useful,
and no feature here is locked behind a fake checkout. To support A.R.J, tap the coffee icon — it opens the official donate page.

## Contributor credit
A verified bug reporter may opt in to be credited by chosen display name and
GitHub profile as a development contributor. A.R.J remains the owner.
No credit is added without verification and explicit consent.
