"use strict";
/* CalcForge calculation core by A.R.J. Safe recursive-descent parser.
   No eval, no Function constructor, no network. English numerals only. */
(function (global) {
  const MAX_EXPR = 512;
  const FUNCS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    log: Math.log10, ln: Math.log, sqrt: Math.sqrt,
    abs: Math.abs, exp: Math.exp, floor: Math.floor, ceil: Math.ceil,
    round: Math.round
  };
  const TRIG = new Set(["sin","cos","tan"]);
  const INVTRIG = new Set(["asin","acos","atan"]);

  function normalizeDigits(s) {
    return String(s == null ? "" : s)
      .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/٫/g, ".").replace(/٬/g, "").replace(/,/g, "")
      .replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-")
      .replace(/π/g, "pi").replace(/√/g, "sqrt");
  }

  function tokenize(input, limit) {
    const s = normalizeDigits(input);
    if (s.length > (limit || MAX_EXPR)) throw new Error("Expression is too long");
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.]/.test(c)) {
        let j = i, dots = 0;
        while (j < s.length && /[0-9.]/.test(s[j])) { if (s[j] === ".") dots++; j++; }
        if (dots > 1) throw new Error("Invalid number");
        // exponent notation, only when followed by digits
        if ((s[j] === "e" || s[j] === "E") && /[0-9]/.test(s[j + 1] || "") ||
            ((s[j] === "e" || s[j] === "E") && (s[j + 1] === "-" || s[j + 1] === "+") && /[0-9]/.test(s[j + 2] || ""))) {
          j++; if (s[j] === "-" || s[j] === "+") j++;
          while (j < s.length && /[0-9]/.test(s[j])) j++;
        }
        const text = s.slice(i, j);
        const value = Number(text);
        if (!Number.isFinite(value) && text !== "Infinity") throw new Error("Invalid number");
        tokens.push({ t: "num", v: value, text }); i = j; continue;
      }
      if (/[a-zA-Z]/.test(c)) {
        let j = i;
        while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
        const word = s.slice(i, j).toLowerCase();
        if (word === "pi") tokens.push({ t: "num", v: Math.PI, text: "pi", constant: true });
        else if (word === "e") tokens.push({ t: "num", v: Math.E, text: "e", constant: true });
        else if (word === "tau") tokens.push({ t: "num", v: Math.PI * 2, text: "tau", constant: true });
        else if (Object.prototype.hasOwnProperty.call(FUNCS, word)) tokens.push({ t: "func", v: word });
        else throw new Error("Unknown name: " + word);
        i = j; continue;
      }
      if ("+-*/%^!()".includes(c)) { tokens.push({ t: c }); i++; continue; }
      throw new Error("Unexpected character: " + c);
    }
    return tokens;
  }

  function factorial(n) {
    if (n < 0 || !Number.isInteger(n)) throw new Error("Factorial needs a whole number >= 0");
    if (n > 170) throw new Error("Factorial result is too large");
    let r = 1; for (let k = 2; k <= n; k++) r *= k; return r;
  }

  function evaluate(input, opts, limit) {
    const deg = !opts || opts.angle !== "rad";
    const tokens = tokenize(input, limit);
    if (!tokens.length) throw new Error("Enter an expression");
    let pos = 0, depth = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    function parseExpr() {
      let v = parseTerm();
      while (peek() && (peek().t === "+" || peek().t === "-")) {
        const op = next().t; const r = parseTerm();
        v = op === "+" ? v + r : v - r;
      }
      return v;
    }
    function startsFactor(tok) {
      return tok && (tok.t === "num" || tok.t === "func" || tok.t === "(");
    }
    function parseTerm() {
      let v = parseUnary();
      for (;;) {
        const tok = peek();
        if (tok && (tok.t === "*" || tok.t === "/")) {
          next(); const r = parseUnary();
          if (tok.t === "/") { if (r === 0) throw new Error("Cannot divide by zero"); v = v / r; }
          else v = v * r;
        } else if (tok && tok.t === "%") {
          next();
          if (startsFactor(peek())) { // between two values: modulo, 10%3 = 1
            const r = parseUnary();
            if (r === 0) throw new Error("Cannot divide by zero");
            v = v % r;
          } else v = v / 100; // percent of the whole term: 100/(2+3)% = 0.2
        } else if (startsFactor(tok) && !(tok.t === "num" && !tok.constant)) {
          v = v * parseUnary(); // implicit multiplication: 2pi, 3(1+2)
        } else break;
      }
      return v;
    }
    function parseUnary() {
      if (++depth > 100) { depth--; throw new Error("Expression is too deeply nested"); }
      try {
        const tok = peek();
        if (tok && tok.t === "-") { next(); return -parseUnary(); }
        if (tok && tok.t === "+") { next(); return parseUnary(); }
        return parsePower();
      } finally { depth--; }
    }
    function parsePower() {
      let v = parsePostfix();
      if (peek() && peek().t === "^") {
        next(); const r = parseUnary(); // right-associative
        v = Math.pow(v, r);
      }
      return v;
    }
    function parsePostfix() {
      let v = parseAtom();
      for (;;) {
        const tok = peek();
        if (tok && tok.t === "!") { next(); v = factorial(v); }
        else break;
      }
      return v;
    }
    function parseAtom() {
      const tok = next();
      if (!tok) throw new Error("Expression is incomplete");
      if (tok.t === "num") return tok.v;
      if (tok.t === "(") {
        const v = parseExpr();
        if (!peek() || peek().t !== ")") throw new Error("Missing closing parenthesis");
        next(); return v;
      }
      if (tok.t === "func") {
        let arg;
        if (peek() && peek().t === "(") {
          next(); arg = parseExpr();
          if (!peek() || peek().t !== ")") throw new Error("Missing closing parenthesis");
          next();
        } else arg = parseUnary();
        let a = arg;
        if (deg && TRIG.has(tok.v)) {
          const norm = ((arg % 360) + 360) % 360;
          if (tok.v === "tan" && (norm === 90 || norm === 270))
            throw new Error("Tangent is undefined at this angle");
          a = arg * Math.PI / 180;
        }
        if (tok.v === "tan" && Math.abs(Math.cos(a)) < 1e-12)
          throw new Error("Tangent is undefined at this angle");
        if ((tok.v === "log" || tok.v === "ln") && a <= 0)
          throw new Error("Logarithm needs a positive number");
        if (tok.v === "sqrt" && a < 0)
          throw new Error("Square root needs a number >= 0");
        if ((tok.v === "asin" || tok.v === "acos") && (a < -1 || a > 1))
          throw new Error("Inverse trig needs a value from -1 to 1");
        let r = FUNCS[tok.v](a);
        if (TRIG.has(tok.v) && Math.abs(r) < 1e-15) r = 0;
        if (deg && INVTRIG.has(tok.v)) r = r * 180 / Math.PI;
        return r;
      }
      throw new Error("Unexpected token");
    }

    const result = parseExpr();
    if (pos < tokens.length) throw new Error("Unexpected extra input");
    if (typeof result !== "number" || Number.isNaN(result)) throw new Error("Result is not a number");
    if (!Number.isFinite(result)) throw new Error("Result is too large");
    return result;
  }


  /* Display model (final, user 2026-12-18): before = the expression
     is BIG on the first line ("64*4") with the realtime result SMALL
     below it ("256"); after = the result is BIG on the first line
     with the expression SMALL below it, in a taller display box.
     displayState supplies the before-= lines; equals() in app.js
     wires the after-= lines. */
  function displayState(input, opts) {
    const expr = String(input == null ? "" : input);
    if (!expr) return { entry: "0", preview: "", top: "", main: "0", validExpr: "" };
    let valid = expr;
    /* Dangling exponent sign ("1e-" after backspacing a 1e-7 result)
       previews as the number 1, never as 1*e. A plain trailing "2e"
       keeps its implicit-multiplication meaning. */
    if (/\d[eE][+-]$/.test(valid)) valid = valid.slice(0, -2);
    for (;;) {
      let stripped = valid.replace(/(?:sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|log|ln|sqrt|abs|exp|floor|ceil|round)\(?$/, "")
        .replace(/[+\-*/^(,.]+$/, "");
      /* Drop trailing unmatched ")" ("5+3)" previews as 8). */
      while (stripped.endsWith(")") &&
             (stripped.split(")").length > stripped.split("(").length))
        stripped = stripped.slice(0, -1).replace(/[+\-*/^(,.]+$/, "");
      if (stripped === valid) break;
      valid = stripped;
    }
    /* Auto-close unclosed "(" so "(5+3" and "sin(90" preview (and =) work. */
    const openParens = (valid.match(/\(/g) || []).length -
      (valid.match(/\)/g) || []).length;
    if (valid && openParens > 0) valid += ")".repeat(openParens);
    const nums = expr.match(/\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+|pi|tau|(?<![a-z])e(?![a-z])/g);
    let entry = nums && nums.length ? nums[nums.length - 1] : "0";
    if (/^-\d/.test(expr) && nums && nums.length === 1) entry = "-" + entry;
    let preview = "", value = NaN;
    if (valid && (/[+\-*/^%!()]/.test(valid.slice(1)) || /[a-z]\(/.test(valid))) {
      try { value = evaluate(valid, opts); preview = "= " + formatNumber(value); } catch (e) { preview = ""; }
    }
    /* Realtime result, SMALL below the big expression. A trailing
       operator still previews the completed part ("5+" -> main "5+"). */
    if (!preview && valid && valid !== expr) {
      try { value = evaluate(valid, opts); preview = "= " + formatNumber(value); } catch (e) { preview = ""; }
    }
    const main = expr;
    const top = preview;
    return { entry, preview, top, main, validExpr: valid, value };
  }

  /* Display only: at most 3 decimal places, rounded, trailing zeros
     trimmed (45.146341... -> "45.146", 156.20000000000002 -> "156.2").
     Internal values keep full precision (plainNumber) for chaining.
     Tiny magnitudes use exponential so they never display as a false 0. */
  function formatNumber(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "Error";
    if (n === 0) return "0";
    const abs = Math.abs(n);
    if (abs >= 999999999999999 || abs < 0.001) {
      return n.toExponential(3).replace(/\.?0+e/, "e");
    }
    let rounded = Math.round(n * 1000) / 1000;
    if (rounded === 0) return "0";
    if (Math.abs(rounded) >= 1e15) return rounded.toExponential(3).replace(/\.?0+e/, "e");
    const parts = rounded.toFixed(3).replace(/\.?0+$/, "").split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  }

  /* Display form of an expression: numeric literals (e.g. a chained
     full-precision result) shown with at most 3 decimals; the stored
     expression itself is untouched. */
  function formatExpression(expr) {
    return String(expr == null ? "" : expr).replace(
      /\d+\.\d{4,}(?:[eE][+-]?\d+)?|\d+(?:\.\d+)?[eE][+-]?\d+/g,
      (m) => formatNumber(Number(m)).replace(/,/g, ""));
  }

  function plainNumber(n) {
    if (!Number.isFinite(n)) return "Error";
    if (n === 0) return "0";
    /* Full round-trip precision: chaining 1/3 = then *3 gives exactly 1.
       Display formatting (3 decimals) is formatNumber's job, not this one. */
    return String(n);
  }

  /* Unit conversion. Factors are exact definitions where they exist. */
  const UNITS = {
    length: { base: "m", units: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344, nmi: 1852 } },
    mass: { base: "kg", units: { mg: 0.000001, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237, st: 6.35029318 } },
    volume: { base: "L", units: { ml: 0.001, L: 1, m3: 1000, gal: 3.785411784, qt: 0.946352946, pt: 0.473176473, cup: 0.2365882365, floz: 0.0295735295625 } },
    time: { base: "s", units: { ms: 0.001, s: 1, min: 60, h: 3600, day: 86400, week: 604800, year: 31557600 } },
    data: { base: "B", units: { B: 1, KB: 1000, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1048576, GiB: 1073741824, TiB: 1099511627776, bit: 0.125 } },
    speed: { base: "m/s", units: { "m/s": 1, "km/h": 1000 / 3600, mph: 0.44704, kn: 1852 / 3600, "ft/s": 0.3048 } },
    area: { base: "m2", units: { cm2: 0.0001, m2: 1, km2: 1e6, ha: 10000, acre: 4046.8564224, ft2: 0.09290304, mi2: 2589988.110336 } }
  };
  function convert(value, category, from, to) {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("Enter a finite number");
    let result;
    if (category === "temperature") {
      if (!["C", "F", "K"].includes(from) || !["C", "F", "K"].includes(to))
        throw new Error("Unknown unit");
      const c = from === "C" ? value : from === "F" ? (value - 32) * 5 / 9 : value - 273.15;
      if (c < -273.15) throw new Error("Below absolute zero");
      result = to === "C" ? c : to === "F" ? c * 9 / 5 + 32 : c + 273.15;
    } else {
      const has = Object.prototype.hasOwnProperty;
      const cat = has.call(UNITS, category) ? UNITS[category] : null;
      if (!cat || !has.call(cat.units, from) || !has.call(cat.units, to))
        throw new Error("Unknown unit");
      result = value * cat.units[from] / cat.units[to];
    }
    if (!Number.isFinite(result)) throw new Error("Result is too large");
    return result;
  }

  function toBase(value, base) {
    if (![2, 8, 10, 16].includes(base)) throw new Error("Unsupported base " + base);
    if (!Number.isSafeInteger(value)) throw new Error("Programmer mode needs a safe whole number");
    return value.toString(base).toUpperCase();
  }
  function fromBase(text, base) {
    if (![2, 8, 10, 16].includes(base)) throw new Error("Unsupported base " + base);
    const s = String(text).trim().toUpperCase();
    if (s.length > 128) throw new Error("Number is too large");
    const valid = { 2: /^-?[01]+$/, 8: /^-?[0-7]+$/, 10: /^-?[0-9]+$/, 16: /^-?[0-9A-F]+$/ }[base];
    if (!valid.test(s)) throw new Error("Invalid digits for base " + base);
    const neg = s.startsWith("-");
    const v = parseInt(neg ? s.slice(1) : s, base);
    if (!Number.isSafeInteger(v)) throw new Error("Number is too large");
    return neg ? -v : v;
  }

  function graphPoints(expr, xMin, xMax, count, opts) {
    if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMax <= xMin)
      throw new Error("Graph range is invalid");
    const pts = [];
    const n = Math.max(10, Math.min(2000, count || 400));
    const source = String(expr == null ? "" : expr);
    // Reject oversized input before the per-point substitution loop: a huge
    // expression must never freeze the app (481 copies of a 200 KB string).
    if (source.length > MAX_EXPR) {
      for (let i = 0; i <= n; i++) pts.push({ x: xMin + (xMax - xMin) * i / n, y: null });
      return pts;
    }
    for (let i = 0; i <= n; i++) {
      const x = xMin + (xMax - xMin) * i / n;
      let y = null;
      try {
        // Replace x/X only when not part of a longer name, so 2x and 3x+1
        // plot correctly while exp(x) keeps its function name intact.
        const substituted = "(" + source.replace(/(?<![A-Za-z])[xX](?![A-Za-z])/g, "(" + x + ")") + ")";
        y = evaluate(substituted, opts, 8192);
        if (!Number.isFinite(y) || Math.abs(y) > 1e7) y = null;
      } catch (e) { y = null; }
      pts.push({ x, y });
    }
    return pts;
  }

  const THEMES = [
    { id: "forge", name: "Forge Black Gold", bg: "#0a0a0c", panel: "rgba(22,22,26,.72)", key: "rgba(38,38,44,.85)", text: "#f5e9c8", accent: "#e8b93c", accent2: "#d7263d", glow: "rgba(232,185,60,.45)" },
    { id: "neon", name: "Gaming Neon", bg: "#050510", panel: "rgba(14,14,38,.66)", key: "rgba(28,28,70,.8)", text: "#d8fbff", accent: "#00f0ff", accent2: "#ff2ea6", glow: "rgba(0,240,255,.55)" },
    { id: "cyber", name: "Cyber Red", bg: "#120405", panel: "rgba(42,8,12,.68)", key: "rgba(70,14,20,.82)", text: "#ffe3e3", accent: "#ff2b3a", accent2: "#ffb03a", glow: "rgba(255,43,58,.55)" },
    { id: "royal", name: "Royal Gold", bg: "#171106", panel: "rgba(48,36,12,.7)", key: "rgba(74,56,20,.85)", text: "#fff3d6", accent: "#ffd34d", accent2: "#b8860b", glow: "rgba(255,211,77,.5)" },
    { id: "midnight", name: "Midnight Blue", bg: "#04101f", panel: "rgba(10,32,58,.68)", key: "rgba(18,52,92,.82)", text: "#e1f0ff", accent: "#3aa0ff", accent2: "#7a5cff", glow: "rgba(58,160,255,.5)" },
    { id: "emerald", name: "Emerald Arena", bg: "#03150d", panel: "rgba(8,44,30,.68)", key: "rgba(14,70,48,.82)", text: "#dcffe9", accent: "#2bff88", accent2: "#ffe14d", glow: "rgba(43,255,136,.45)" },
    { id: "sunset", name: "Sunset Drive", bg: "#1c0a18", panel: "rgba(56,20,44,.66)", key: "rgba(88,32,62,.82)", text: "#ffe9f2", accent: "#ff7a3d", accent2: "#ff2e88", glow: "rgba(255,122,61,.5)" },
    { id: "arctic", name: "Arctic Glass", bg: "#0b1620", panel: "rgba(22,44,62,.8)", key: "rgba(32,58,78,.88)", text: "#f2fbff", accent: "#9fe8ff", accent2: "#ffffff", glow: "rgba(159,232,255,.5)" },
    { id: "candy", name: "Candy Pop", bg: "#1a0b24", panel: "rgba(58,24,84,.66)", key: "rgba(92,40,130,.82)", text: "#ffeafd", accent: "#ff6ee7", accent2: "#5cf2ff", glow: "rgba(255,110,231,.5)" },
    { id: "carbon", name: "Mono Carbon", bg: "#0c0c0c", panel: "rgba(30,30,30,.78)", key: "rgba(48,48,48,.9)", text: "#f2f2f2", accent: "#ffffff", accent2: "#9a9a9a", glow: "rgba(255,255,255,.35)" },
    { id: "rgb-arena", name: "RGB Arena", bg: "#07070f", panel: "rgba(18,18,34,.74)", key: "rgba(30,30,54,.88)", text: "#f2f4ff", accent: "#00e5ff", accent2: "#ff2e88", glow: "rgba(0,229,255,.5)" },
    { id: "toxic", name: "Toxic Reactor", bg: "#061006", panel: "rgba(12,34,14,.74)", key: "rgba(20,52,22,.88)", text: "#eaffea", accent: "#39ff14", accent2: "#c6ff00", glow: "rgba(57,255,20,.45)" },
    { id: "void", name: "Void Runner", bg: "#0d0618", panel: "rgba(30,14,52,.74)", key: "rgba(46,24,78,.88)", text: "#f1eaff", accent: "#9d4dff", accent2: "#00f5d4", glow: "rgba(157,77,255,.5)" },
    { id: "plasma", name: "Plasma Strike", bg: "#14061c", panel: "rgba(44,12,58,.74)", key: "rgba(66,20,86,.88)", text: "#ffeaff", accent: "#ff3df2", accent2: "#3d8bff", glow: "rgba(255,61,242,.5)" },
    { id: "dragon", name: "Dragon Ember", bg: "#160806", panel: "rgba(52,20,10,.74)", key: "rgba(78,32,16,.88)", text: "#fff0e0", accent: "#ff7a1a", accent2: "#ffd23d", glow: "rgba(255,122,26,.5)" },
    { id: "frostbyte", name: "Frostbyte Arena", bg: "#04141c", panel: "rgba(10,38,52,.76)", key: "rgba(16,56,76,.9)", text: "#e6fbff", accent: "#4dd8ff", accent2: "#7dffcb", glow: "rgba(77,216,255,.5)" },
    /* 1.0.12 animated SVG themes (Pro only): generated vector art,
       transform/opacity motion only, no blur filters. */
    { id: "svg-aurora", name: "Aurora SVG Flow", art: "aurora", bg: "#03131c", panel: "rgba(8,34,44,.72)", key: "rgba(14,52,66,.86)", text: "#e8fbff", accent: "#2ee6a8", accent2: "#7a5cff", glow: "rgba(46,230,168,.5)" },
    { id: "svg-vortex", name: "Ember SVG Vortex", art: "vortex", bg: "#160806", panel: "rgba(52,20,10,.72)", key: "rgba(78,32,16,.86)", text: "#fff0e0", accent: "#ff7a1a", accent2: "#e0202e", glow: "rgba(255,122,26,.5)" },
    { id: "svg-orbit", name: "Frost SVG Orbit", art: "orbit", bg: "#04141c", panel: "rgba(10,38,52,.74)", key: "rgba(16,56,76,.88)", text: "#e6fbff", accent: "#4dd8ff", accent2: "#ffffff", glow: "rgba(77,216,255,.5)" },
    { id: "svg-ribbons", name: "Plasma SVG Ribbons", art: "ribbons", bg: "#12061e", panel: "rgba(40,14,62,.72)", key: "rgba(60,22,90,.86)", text: "#ffeaff", accent: "#ff3df2", accent2: "#3d8bff", glow: "rgba(255,61,242,.5)" },
    /* 1.0.13 animated SVG themes (Pro only): original vector art. */
    { id: "svg-blossom", name: "Blossom Hearts SVG", art: "blossom", bg: "#2a0a1c", panel: "rgba(74,18,48,.72)", key: "rgba(104,28,68,.86)", text: "#ffeef6", accent: "#ff7ab8", accent2: "#ffb3d9", glow: "rgba(255,122,184,.5)" },
    { id: "svg-lavender", name: "Lavender Stars SVG", art: "lavender", bg: "#1c1033", panel: "rgba(52,34,92,.72)", key: "rgba(76,52,128,.86)", text: "#f3edff", accent: "#b79cff", accent2: "#ff9ed2", glow: "rgba(183,156,255,.5)" },
    { id: "svg-bows", name: "Ribbon Bows SVG", art: "bows", bg: "#2b0f22", panel: "rgba(80,24,58,.72)", key: "rgba(112,36,80,.86)", text: "#fff0f7", accent: "#ff5fa2", accent2: "#c9a7ff", glow: "rgba(255,95,162,.5)" },
    { id: "svg-rose", name: "Rose Sparkle SVG", art: "rose", bg: "#260812", panel: "rgba(72,16,36,.72)", key: "rgba(102,26,52,.86)", text: "#ffeef2", accent: "#ff4d7e", accent2: "#ffd166", glow: "rgba(255,77,126,.5)" },
    { id: "svg-xmastree", name: "Christmas Tree SVG", art: "xmastree", bg: "#041a10", panel: "rgba(10,52,34,.74)", key: "rgba(16,74,48,.88)", text: "#eafff2", accent: "#2ee66b", accent2: "#ff4757", glow: "rgba(46,230,107,.45)" },
    { id: "svg-xmassnow", name: "Christmas Snow SVG", art: "xmassnow", bg: "#0a1a2e", panel: "rgba(18,44,72,.74)", key: "rgba(26,62,98,.88)", text: "#eef7ff", accent: "#aee2ff", accent2: "#ffcf5c", glow: "rgba(174,226,255,.5)" },
    { id: "svg-santa", name: "Santa SVG", art: "santa", bg: "#22060a", panel: "rgba(72,14,22,.74)", key: "rgba(102,22,32,.88)", text: "#fff2f2", accent: "#ff4757", accent2: "#ffd166", glow: "rgba(255,71,87,.5)" },
    { id: "svg-darkbat", name: "Dark Bat SVG", art: "darkbat", bg: "#05060a", panel: "rgba(16,18,30,.78)", key: "rgba(28,32,50,.9)", text: "#e8ecff", accent: "#ffd23d", accent2: "#5a6cff", glow: "rgba(255,210,61,.45)" },
    { id: "svg-anime", name: "Anime Sky SVG", art: "anime", bg: "#101a3d", panel: "rgba(30,42,96,.72)", key: "rgba(44,60,130,.86)", text: "#eef3ff", accent: "#ff8fc7", accent2: "#6ee7ff", glow: "rgba(255,143,199,.5)" }
  ];

  global.CalcCore = { evaluate, displayState, formatNumber, formatExpression, plainNumber, normalizeDigits,
    convert, UNITS, toBase, fromBase, graphPoints, THEMES, MAX_EXPR };
  if (typeof module !== "undefined" && module.exports) module.exports = global.CalcCore;
})(typeof window !== "undefined" ? window : globalThis);
