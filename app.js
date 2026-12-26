"use strict";
/* CalcForge app shell by A.R.J. */
(function () {
  const CFG = window.APP_CONFIG || { pro: false, name: "CalcForge Lite", storage: "calcforge-lite.v1" };
  const C = window.CalcCore;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let state = { theme: "forge", glass: 100, anim: true, sound: true, vibrate: true, angle: "deg", history: [], memory: 0, historyClearedAt: 0 };
  /* Validate stored data (own load and other-tab writes alike):
     corrupt or over-limit entries are dropped, never trusted. */
  function parseStored(raw) {
    try {
      const p = JSON.parse(raw);
      if (!p || typeof p !== "object" || Array.isArray(p)) return null;
      const out = {};
      if (C.THEMES.some(t => t.id === p.theme)) out.theme = p.theme;
      if (Number.isFinite(p.glass)) out.glass = Math.min(100, Math.max(55, p.glass));
      if (typeof p.anim === "boolean") out.anim = p.anim;
      if (typeof p.sound === "boolean") out.sound = p.sound;
      if (typeof p.vibrate === "boolean") out.vibrate = p.vibrate;
      if (p.angle === "rad" || p.angle === "deg") out.angle = p.angle;
      if (Number.isFinite(p.memory)) out.memory = p.memory;
      /* Timestamps are clamped to now: a future t/clearedAt (corrupt
         data or clock skew) must not make entries survive every
         later clear, or block new entries from other tabs. */
      if (Number.isFinite(p.historyClearedAt) && p.historyClearedAt >= 0)
        out.historyClearedAt = Math.min(p.historyClearedAt, Date.now());
      if (Array.isArray(p.history)) out.history = p.history
        .filter(h => h && typeof h.e === "string" && h.e.length >= 1 && h.e.length <= C.MAX_EXPR &&
          typeof h.r === "string" && h.r.length >= 1 && h.r.length <= 64 &&
          typeof h.v === "string" && /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(h.v))
        .map(h => ({ e: h.e, r: h.r, v: h.v,
          t: Number.isFinite(h.t) ? Math.min(Math.max(h.t, 0), Date.now()) : 0 }))
        .slice(0, 200);
      return out;
    } catch (e) { return null; }
  }
  try {
    const loaded = parseStored(localStorage.getItem(CFG.storage));
    if (loaded) Object.assign(state, loaded);
  } catch (e) { /* corrupted storage: start clean */ }
  let saveTimer = null, saveWarned = false;
  function saveSoon() { // keep = off the storage path; flush on hide
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 250);
  }
  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    /* Storage full: try progressively shorter history copies and only
       commit the trim that actually saved. Never silently drop entries
       in memory, and tell the user once per failure episode. */
    for (const keep of [200, 100, 40, 10, 0]) {
      try {
        const copy = keep >= state.history.length ? state
          : Object.assign({}, state, { history: state.history.slice(0, keep) });
        localStorage.setItem(CFG.storage, JSON.stringify(copy));
        if (copy !== state) {
          state.history = copy.history;
          toast("Storage full: older history was trimmed to save");
        }
        saveWarned = false;
        return;
      } catch (e) { /* try a shorter copy */ }
    }
    if (!saveWarned) { saveWarned = true; toast("Storage full: changes could not be saved"); }
  }
  /* Multi-tab: another tab/window writing the same key must not be
     silently overwritten by this tab's next save. Merge histories
     (a clear in either tab wins via historyClearedAt) and adopt the
     other tab's settings; the current expression is untouched. */
  window.addEventListener("storage", e => {
    if (e.key !== CFG.storage || !e.newValue) return;
    const ext = parseStored(e.newValue);
    if (!ext) return;
    const clearedAt = Math.max(state.historyClearedAt || 0, ext.historyClearedAt || 0);
    let mergeDiffers = clearedAt > (ext.historyClearedAt || 0);
    if (Array.isArray(ext.history)) {
      const seen = new Set(), merged = [];
      for (const h of ext.history.concat(state.history)) {
        const key = h.t + "|" + h.e + "|" + h.r + "|" + h.v;
        if (seen.has(key)) continue;
        seen.add(key);
        /* A clear in EITHER tab wins: entries at/before the clear
           are dropped even when a stale tab re-saves them (the old
           ext.includes(h) clause resurrected locally cleared
           history). Legacy t=0 entries survive only if no clear
           has ever happened. */
        if (clearedAt === 0 || h.t > clearedAt) merged.push(h);
      }
      merged.sort((a, b) => b.t - a.t);
      state.history = merged.slice(0, 200);
      const extKeys = new Set(ext.history.map(h => h.t + "|" + h.e + "|" + h.r + "|" + h.v));
      if (state.history.length !== ext.history.length ||
          state.history.some(h => !extKeys.has(h.t + "|" + h.e + "|" + h.r + "|" + h.v)))
        mergeDiffers = true;
    }
    state.historyClearedAt = clearedAt;
    for (const k of ["theme", "glass", "anim", "sound", "vibrate", "angle", "memory"])
      if (k in ext) state[k] = ext[k];
    applyTheme();
    const sync = (id, value) => {
      const el = $(id);
      if (el && document.activeElement !== el) el.value = value;
    };
    const syncCheck = (id, value) => {
      const el = $(id);
      if (el && document.activeElement !== el) el.checked = value;
    };
    sync("#glass-range", state.glass);
    syncCheck("#anim-toggle", state.anim);
    syncCheck("#sound-toggle", state.sound);
    syncCheck("#vibrate-toggle", state.vibrate);
    if (document.querySelector("#sheet-history.on")) buildHistory();
    /* Persist the union/clear so closing both tabs right after a
       merge cannot lose it. The receiving tab merges to the same
       state, so this cannot ping-pong. */
    if (mergeDiffers) saveSoon();
  });

  let expr = "", justEval = false, mode = CFG.pro ? "sci" : "basic";
  const exprEl = $("#expr"), resultEl = $("#result"), previewEl = $("#preview");

  function applyTheme() {
    const t = C.THEMES.find(x => x.id === state.theme) || C.THEMES[0];
    const r = document.documentElement.style;
    const scaleAlpha = rgba => rgba.replace(/([\d.]+)\)$/,
      m => String(Math.min(1, Math.max(0, parseFloat(m) * state.glass / 100))) + ")");
    r.setProperty("--bg", t.bg); r.setProperty("--panel", scaleAlpha(t.panel));
    r.setProperty("--key", scaleAlpha(t.key)); r.setProperty("--text", t.text);
    r.setProperty("--accent", t.accent); r.setProperty("--accent2", t.accent2);
    r.setProperty("--glow", t.glow);
    r.setProperty("--glass", String(state.glass / 100));
    document.body.classList.toggle("noanim", !state.anim);
    document.body.dataset.art = t.art || "";
    document.querySelectorAll(".themecard").forEach(el => {
      el.classList.toggle("active", el.dataset.theme === state.theme);
      el.setAttribute("aria-pressed", String(el.dataset.theme === state.theme));
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t.bg);
  }

  const shown = { expr: null, preview: null, result: null };
  function setText(el, key, value) {
    if (shown[key] !== value) { shown[key] = value; el.textContent = value; }
  }
  function render(pop) {
    if (justEval) return; // after =: positions unchanged (set by equals)
    const ds = C.displayState(expr, { angle: state.angle });
    /* Expression BIG on first line; realtime result SMALL below it.
       After = result BIG on first line, expression SMALL below it. */
    setText(exprEl, "expr", " ");
    setText(previewEl, "preview", (ds.top || "").replace(/^= /, ""));
    if (resultEl.classList.contains("error")) resultEl.classList.remove("error");
    setText(resultEl, "result", C.formatExpression(ds.main).replace(/\*/g, "×").replace(/\//g, "÷"));
    if (pop && state.anim && resultEl.animate)
      resultEl.animate([{transform:"scale(.97)"},{transform:"scale(1)"}],{duration:160,easing:"ease-out"});
  }

  /* Key feedback: optional vibration + a short WebAudio click.
     The AudioContext is created lazily on the first tap (never at
     startup, so no extra audio process), reused for every key, and
     suspended when the app is hidden. Both can be turned off in
     Settings and the choice is persisted. */
  let audioCtx = null;
  function clickSound(ms) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const t = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(ms >= 40 ? 240 : ms >= 14 ? 1180 : 880, t);
      /* Audible click (1.0.11, louder per user): peak 0.38 with a
         fast decay stays clean for a single triangle tone. */
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.38, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + 0.095);
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("hidden", document.hidden);
    if (document.hidden) { if (saveTimer) save(); if (audioCtx && audioCtx.state === "running") audioCtx.suspend(); }
  });
  window.addEventListener("pagehide", () => { if (saveTimer) save(); });
  function buzz(ms) {
    // 8ms was imperceptible on many phones: key 18ms, = 28ms, error 55ms.
    const vib = !ms || ms <= 8 ? 18 : ms >= 40 ? 55 : 28;
    if (state.vibrate) { try { if (navigator.vibrate) navigator.vibrate(vib); } catch (e) {} }
    if (state.sound) clickSound(ms || 8);
  }
  let toastTimer = null;
  /* A stale toast must never sit on the drawer/footer link icons:
     opening a panel dismisses it (new in-panel toasts still show). */
  function hideToast() {
    clearTimeout(toastTimer); toastTimer = null;
    $("#toast").classList.remove("on");
  }
  function toast(msg) {
    const el = $("#toast"); el.textContent = msg; el.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("on"), 1900);
  }

  function input(token) {
    buzz();
    if (justEval && /^[0-9.(]$/.test(token)) expr = "";
    if (justEval && /^(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|log|ln|sqrt|abs|exp|floor|ceil|round|pi|tau|e)\(?$/.test(token)) expr = "";
    // Operators (+ - * / ^ % !) after = chain from the result: 5+5= -3= is 7.
    justEval = false;
    /* Postfix/close/dot hygiene (Lite sync): "%", "!" or ")" with
       nothing to apply to, a second "." in one number, or "." after
       ")" / "%" / "!" would build an invalid expression that only
       fails at "=". Ignore the key instead. A digit right after
       ")" or "!" multiplies implicitly: (2+3)4 is (2+3)*4. */
    if ((token === "%" || token === "!") &&
        (!expr || /[+\-*/^(]$/.test(expr))) { render(false); return; }
    if (token === ")" &&
        (!expr || /[+\-*/^(]$/.test(expr) ||
         (expr.match(/\(/g) || []).length <= (expr.match(/\)/g) || []).length)) {
      render(false); return;
    }
    if (token === ".") {
      const num = expr.match(/[0-9.]+$/);
      if ((num && num[0].includes(".")) || /[)%!]$/.test(expr) ||
          /(?:pi|tau|e)$/.test(expr)) { render(false); return; }
    }
    if (/^[0-9]$/.test(token) && /[)!]$/.test(expr)) expr += "*";
    // Operator hygiene: a second operator replaces the first instead of
    // building an invalid "5**3" (screenshot case); "-" after * / ^ is a
    // negative operand and stays. Leading operators (except -) are ignored.
    if (/^[+\-*/^]$/.test(token)) {
      if (!expr && token !== "-") { render(false); return; }
      if (expr.endsWith("(") && token !== "-") { render(false); return; }
      if (token === "-" && /[*\/^]-$/.test(expr)) { render(false); return; }
      if (!(token === "-" && /[*\/^]$/.test(expr))) {
        /* Strip ALL trailing operators: "5*-" then "x" must become "5*",
           never "5**" (Qwen review). A lone leading "-" is kept only
           when the new token is itself "-". */
        expr = expr.replace(/[+\-*/^]+$/, "");
        if (!expr && token !== "-") { render(false); return; }
      }
    }
    if (expr.length + token.length > C.MAX_EXPR) { toast("Expression is too long"); return; }
    expr += token;
    render(false);
  }
  function clearAll() { buzz(); expr = ""; justEval = false; render(false); }
  function backspace() {
    buzz();
    justEval = false;
    const m = expr.match(/(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|log|ln|sqrt|abs|exp|floor|ceil|round|pi|tau)\(?$/);
    expr = m ? expr.slice(0, -m[0].length) : expr.slice(0, -1);
    render(false);
  }
  function equals() {
    if (!expr || justEval) return; // repeat = never duplicates history
    buzz(14);
    try {
      const ds = C.displayState(expr, { angle: state.angle });
      const value = Number.isFinite(ds.value) ? ds.value
        : C.evaluate(ds.validExpr || expr, { angle: state.angle });
      const formatted = C.formatNumber(value);
      state.history.unshift({ e: expr, r: formatted, v: C.plainNumber(value), t: Date.now() });
      state.history = state.history.slice(0, 200);
      saveSoon();
      const doneExpr = C.formatExpression(expr).replace(/\*/g, "×").replace(/\//g, "÷");
      expr = C.plainNumber(value);
      justEval = true;
      resultEl.classList.remove("error");
      /* After = result BIG on the first line, expression SMALL
         below it (user screenshot model, 2026-12-18). */
      setText(resultEl, "result", formatted);
      setText(exprEl, "expr", " ");
      setText(previewEl, "preview", doneExpr);
      if (state.anim && previewEl.animate)
        previewEl.animate([{transform:"scale(.96)",opacity:.6},{transform:"scale(1)",opacity:1}],{duration:180,easing:"ease-out"});
    } catch (e) {
      resultEl.classList.add("error");
      setText(resultEl, "result", e.message || "Error");
      setText(previewEl, "preview", "");
      buzz(40);
    }
  }
  function copyResult() {
    if (resultEl.classList.contains("error")) { toast("Nothing to copy yet"); return; }
    const ds = C.displayState(expr, { angle: state.angle });
    /* Copy the full-precision value, not the 3-decimal display:
       1/3 copies 0.3333333333333333, matching chained calculation. */
    let value = !expr ? 0 : justEval ? Number(expr) : ds.value;
    if (!Number.isFinite(value) && ds.validExpr) {
      try { value = C.evaluate(ds.validExpr, { angle: state.angle }); } catch (e) {}
    }
    if (!Number.isFinite(value)) { toast("Nothing to copy yet"); return; }
    const text = C.plainNumber(value);
    const fallback = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand && document.execCommand("copy");
        ta.remove();
        toast(ok ? "Result copied" : "Copy failed");
      } catch (e) { toast("Copy failed"); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast("Result copied"), fallback);
    } else fallback();
  }

  const BASIC = [
    ["C", "fn", clearAll], ["⌫", "fn", backspace], ["%", "fn", () => input("%")], ["÷", "op", () => input("/")],
    ["7", "", () => input("7")], ["8", "", () => input("8")], ["9", "", () => input("9")], ["×", "op", () => input("*")],
    ["4", "", () => input("4")], ["5", "", () => input("5")], ["6", "", () => input("6")], ["−", "op", () => input("-")],
    ["1", "", () => input("1")], ["2", "", () => input("2")], ["3", "", () => input("3")], ["+", "op", () => input("+")],
    ["±", "fn", toggleSign], ["0", "", () => input("0")], [".", "", () => input(".")], ["=", "eq", equals]
  ];
  function toggleSign() {
    buzz();
    const next = expr === "-" ? ""
      : expr.startsWith("-(") && expr.endsWith(")") ? expr.slice(2, -1)
      : expr ? "-(" + expr + ")" : "-";
    if (next.length > C.MAX_EXPR) { toast("Expression is too long"); return; }
    justEval = false; expr = next;
    render(false);
  }
  const SCI = [
    ["DEG", "fn", toggleAngle], ["sin", "fn", () => input("sin(")], ["cos", "fn", () => input("cos(")], ["tan", "fn", () => input("tan(")], ["π", "fn", () => input("pi")],
    ["ln", "fn", () => input("ln(")], ["log", "fn", () => input("log(")], ["√", "fn", () => input("sqrt(")], ["x²", "fn", () => input("^2")], ["e", "fn", () => input("e")],
    ["xʸ", "fn", () => input("^")], ["(", "fn", () => input("(")], [")", "fn", () => input(")")], ["n!", "fn", () => input("!")], ["1/x", "fn", () => { const n = expr ? "1/(" + expr + ")" : "1/";
      if (n.length > C.MAX_EXPR) { toast("Expression is too long"); return; }
      expr = n; justEval = false; render(false); }],
    ["MC", "fn", () => { state.memory = 0; toast("Memory cleared"); save(); }],
    ["MR", "fn", () => { if (!Number.isFinite(state.memory)) { toast("Memory is empty"); return; }
      const v = C.plainNumber(state.memory);
      /* Never concatenate onto a number ("5" MR 3 is not 53): after a
         value, recall multiplies; after an operator it is the operand;
         after = it starts fresh. */
      if (justEval || !expr || /[+\-*/^(]$/.test(expr)) {
        if (justEval) { expr = ""; justEval = false; }
        input(v.startsWith("-") && expr ? "(" + v + ")" : v);
      } else input("*(" + v + ")");
    }],
    ["M+", "fn", () => memAdd(1)], ["M−", "fn", () => memAdd(-1)],
    ["|x|", "fn", () => input("abs(")]
  ];
  function memAdd(sign) {
    try {
      const validExpr = expr
        ? C.displayState(expr, { angle: state.angle }).validExpr : "";
      if (expr && !validExpr) { toast("Nothing to add yet"); return; }
      const v = validExpr ? C.evaluate(validExpr, { angle: state.angle }) : 0;
      const next = state.memory + sign * v;
      if (!Number.isFinite(next)) { toast("Memory is too large"); return; }
      state.memory = next; toast("Memory: " + C.formatNumber(state.memory)); save();
    } catch (e) { toast(e.message); }
  }
  function toggleAngle() {
    state.angle = state.angle === "deg" ? "rad" : "deg";
    const degBtn = document.querySelector('[data-angle-btn="1"]');
    if (degBtn) {
      degBtn.textContent = state.angle.toUpperCase();
      degBtn.setAttribute("aria-label", "Angle unit, currently " +
        (state.angle === "deg" ? "degrees" : "radians"));
    }
    /* After =, the shown result was computed in the old angle unit:
       drop the stale "expression =" state and re-render honestly. */
    if (justEval) justEval = false;
    render(false); toast(state.angle === "deg" ? "Degrees" : "Radians"); save();
  }

  function buildPad() {
    const pad = $("#pad");
    pad.innerHTML = "";
    pad.className = "pad " + (mode === "sci" ? "sci" : "basic");
    pad.style.display = (mode === "basic" || mode === "sci") ? "grid" : "none";
    const byLabel = {};
    BASIC.forEach(k => { byLabel[k[0]] = k; });
    const sciBasic = ["C","⌫","%","÷","×","7","8","9","−","+","4","5","6","±",".","1","2","3","0","="]
      .map(l => byLabel[l]).filter(Boolean);
    const keys = mode === "sci" ? SCI.concat(sciBasic) : BASIC;
    // In scientific mode the basic grid flows in 5 columns; keep order readable.
    const KEY_LABELS = { "C": "Clear", "⌫": "Backspace", "%": "Percent or modulo",
      "÷": "Divide", "×": "Multiply", "−": "Minus", "+": "Plus", "=": "Equals",
      "±": "Toggle sign", "π": "Pi", "√": "Square root", "x²": "Square",
      "xʸ": "Power", "n!": "Factorial", "1/x": "Reciprocal", "|x|": "Absolute value",
      "MC": "Memory clear", "MR": "Memory recall", "M+": "Memory add", "M−": "Memory subtract" };
    for (const [label, cls, fn] of keys) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "key " + cls;
      b.textContent = label === "DEG" ? state.angle.toUpperCase() : label;
      if (label === "DEG") b.dataset.angleBtn = "1";
      b.setAttribute("aria-label", label === "DEG"
        ? "Angle unit, currently " + (state.angle === "deg" ? "degrees" : "radians")
        : KEY_LABELS[label] || label);
      b.addEventListener("click", e => {
        fn();
        // Pointer taps must not leave focus on the key: a later hardware
        // Enter would re-press it instead of acting as equals. Keyboard
        // activation (detail 0) keeps focus for accessibility.
        if (e.detail > 0) b.blur();
      });
      pad.appendChild(b);
    }
    document.querySelectorAll(".modebtn").forEach(el => {
      el.classList.toggle("active", el.dataset.mode === mode);
      el.setAttribute("aria-pressed", String(el.dataset.mode === mode));
    });
    ["convert", "programmer", "graph"].forEach(m => {
      const el = $("#panel-" + m);
      if (el) el.style.display = mode === m ? "block" : "none";
    });
  }

  /* Sheets and drawer: timers own their element (ChatForge lesson). */
  let lastFocus = null;
  function syncOverlays() {
    document.querySelectorAll(".drawer, .sheet").forEach(el => {
      const on = el.classList.contains("on");
      el.inert = !on;
      el.setAttribute("aria-hidden", String(!on));
    });
    $("#scrim").setAttribute("aria-hidden", "true");
  }
  function rememberFocus() {
    if (!document.querySelector(".sheet.on, #drawer.on") &&
        document.activeElement && document.activeElement !== document.body)
      lastFocus = document.activeElement;
  }
  function restoreFocus() {
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
    lastFocus = null;
  }
  function openSheet(id) {
    hideToast(); rememberFocus();
    document.querySelectorAll(".sheet").forEach(s => s.classList.toggle("on", s.id === id));
    $("#scrim").classList.add("on");
    $("#drawer").classList.remove("on");
    syncOverlays();
    const sheet = document.querySelector("#" + id);
    if (sheet) sheet.scrollTop = 0;
    const target = document.querySelector("#" + id + " [data-close], #" + id + " button");
    if (target) target.focus({ preventScroll: true });
  }
  function closeSheets() {
    const wasOpen = !!document.querySelector(".sheet.on");
    document.querySelectorAll(".sheet.on").forEach(s => s.classList.remove("on"));
    if (!$("#drawer").classList.contains("on")) $("#scrim").classList.remove("on");
    syncOverlays();
    if (wasOpen && !$("#drawer").classList.contains("on")) restoreFocus();
  }
  function openDrawer() {
    hideToast(); rememberFocus();
    $("#drawer").classList.add("on"); $("#scrim").classList.add("on");
    syncOverlays();
    const target = document.querySelector("#drawer .navitem");
    if (target) target.focus();
  }
  function closeDrawer() {
    const wasOpen = $("#drawer").classList.contains("on");
    $("#drawer").classList.remove("on");
    if (!document.querySelector(".sheet.on")) $("#scrim").classList.remove("on");
    syncOverlays();
    if (wasOpen && !document.querySelector(".sheet.on")) restoreFocus();
  }
  /* Android Back closes an open panel before leaving the app (no JS bridge:
     the shell calls this one-way through evaluateJavascript). */
  window.__arjCloseOverlays = function () {
    const open = !!document.querySelector(".sheet.on, #drawer.on");
    if (open) { closeSheets(); closeDrawer(); }
    return open;
  };

  /* In-app user guide: render GUIDE_TEXT (guide.js) into the guide sheet.
     Text nodes only, so guide text is never parsed as HTML. */
  function buildGuide() {
    const body = $("#guide-body");
    if (!body || body.childElementCount) return;
    const clean = s => s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
      .replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");
    let list = null;
    for (const raw of String(window.GUIDE_TEXT || "").split("\n")) {
      const line = raw.trim();
      if (!line) { list = null; continue; }
      if (line.startsWith("# ")) continue; // sheet already has the title
      let el;
      if (line.startsWith("## ")) {
        list = null; el = document.createElement("h3");
        el.textContent = clean(line.slice(3));
      } else if (line.startsWith("- ")) {
        if (!list) { list = document.createElement("ul"); body.appendChild(list); }
        el = document.createElement("li"); el.textContent = clean(line.slice(2));
        list.appendChild(el); continue;
      } else {
        list = null; el = document.createElement("p");
        el.textContent = clean(line);
      }
      body.appendChild(el);
    }
    if (!body.childElementCount) body.textContent = "Guide is unavailable in this build.";
  }

  function buildThemes() {
    const grid = $("#themegrid");
    grid.innerHTML = "";
    for (const t of C.THEMES) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "themecard"; b.dataset.theme = t.id;
      b.setAttribute("aria-pressed", "false");
      b.style.background = "linear-gradient(rgba(0,0,0,.28),rgba(0,0,0,.52))," +
        "linear-gradient(145deg," + t.bg + "," + t.accent2 + ")";
      const dots = document.createElement("span"); dots.className = "dots";
      [t.accent, t.accent2, t.text].forEach(col => {
        const i = document.createElement("i"); i.style.background = col; dots.appendChild(i);
      });
      b.appendChild(dots);
      b.appendChild(document.createTextNode(t.name));
      if (t.art) { const tag = document.createElement("span");
        tag.className = "svgtag"; tag.textContent = "Animated SVG"; b.appendChild(tag); }
      grid.appendChild(b);
    }
    grid.querySelectorAll(".themecard").forEach(el => el.addEventListener("click", () => {
      state.theme = el.dataset.theme; applyTheme(); buzz(12);
      toast(C.THEMES.find(t => t.id === state.theme).name); save();
    }));
  }
  function buildHistory() {
    const clearBtn = $("#btn-clear-history");
    if (clearBtn) clearBtn.textContent = "Clear history";
    const list = $("#histlist");
    if (!state.history.length) {
      list.innerHTML = '<p class="muted">No calculations yet. Your history stays on this device only.</p>';
      return;
    }
    list.innerHTML = state.history.map((h, i) =>
      `<button type="button" class="histitem" data-i="${i}"><div class="e">${esc(C.formatExpression(h.e).replace(/\*/g, "×").replace(/\//g, "÷"))}</div><div class="r">${esc(h.r)}</div></button>`).join("");
    list.querySelectorAll(".histitem").forEach(el => el.addEventListener("click", () => {
      const h = state.history[Number(el.dataset.i)];
      if (!h) return;
      expr = typeof h.v === "string" ? h.v : "0"; justEval = false;
      closeSheets(); render(false);
      /* Reused result behaves like after =: a digit starts fresh
         (never concatenates, 25 then 3 is 3 not 253), an operator
         chains from the reused value. Set after render, which
         returns early while justEval is true. */
      justEval = true;
    }));
  }

  /* Converter */
  function buildConverter() {
    const cat = $("#conv-cat"); if (!cat) return;
    const cats = Object.keys(C.UNITS).concat(["temperature"]);
    cat.innerHTML = cats.map(c => `<option value="${esc(c)}">${esc(c[0].toUpperCase() + c.slice(1))}</option>`).join("");
    const fillUnits = () => {
      const units = cat.value === "temperature" ? ["C", "F", "K"] : Object.keys(C.UNITS[cat.value].units);
      $("#conv-from").innerHTML = units.map(u => `<option>${esc(u)}</option>`).join("");
      $("#conv-to").innerHTML = units.map(u => `<option>${esc(u)}</option>`).join("");
      if (units[1]) $("#conv-to").value = units[1];
      runConvert();
    };
    const runConvert = () => {
      const raw = C.normalizeDigits($("#conv-value").value).trim();
      const v = raw === "" ? NaN : Number(raw);
      const out = $("#conv-out");
      if (!Number.isFinite(v)) { out.textContent = "—"; return; }
      try {
        out.textContent = C.formatNumber(C.convert(v, cat.value, $("#conv-from").value, $("#conv-to").value)) + " " + $("#conv-to").value;
      } catch (e) { out.textContent = e.message; }
    };
    cat.addEventListener("change", fillUnits);
    ["conv-from", "conv-to"].forEach(id => $("#" + id).addEventListener("change", runConvert));
    $("#conv-value").addEventListener("input", runConvert);
    $("#conv-swap").addEventListener("click", () => {
      const a = $("#conv-from").value;
      $("#conv-from").value = $("#conv-to").value; $("#conv-to").value = a; runConvert();
    });
    fillUnits();
  }

  /* Programmer */
  function buildProgrammer() {
    const inputEl = $("#prog-value"); if (!inputEl) return;
    const run = () => {
      const base = Number($("#prog-base").value);
      const out = $("#prog-out");
      try {
        const v = C.fromBase(C.normalizeDigits(inputEl.value || "0"), base);
        out.innerHTML = [10, 16, 8, 2].map(b =>
          `<div class="row"><strong>${{ 10: "DEC", 16: "HEX", 8: "OCT", 2: "BIN" }[b]}</strong><span class="bigout">${esc(C.toBase(v, b))}</span></div>`).join("");
      } catch (e) { out.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
    };
    inputEl.addEventListener("input", run);
    $("#prog-base").addEventListener("change", run);
    run();
  }

  /* Graph */
  function drawGraph() {
    const canvas = $("#graph"); if (!canvas) return;
    const exprText = $("#graph-expr").value.trim() || "sin(x)";
    if (exprText.length > C.MAX_EXPR) {
      $("#graph-note").textContent =
        "Expression is too long (max " + C.MAX_EXPR + " characters).";
      canvas.setAttribute("aria-label", "Graph expression is too long");
      return;
    }
    const range = Math.max(1, Math.min(100, Number($("#graph-range").value) || 10));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, h = 300;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const t = C.THEMES.find(x => x.id === state.theme) || C.THEMES[0];
    ctx.clearRect(0, 0, w, h);
    const pts = C.graphPoints(exprText, -range, range, 480, { angle: state.angle });
    let yMax = 1;
    pts.forEach(p => { if (p.y !== null) yMax = Math.max(yMax, Math.min(Math.abs(p.y), range * 2)); });
    const X = x => (x + range) / (2 * range) * w;
    const Y = y => h / 2 - y / yMax * (h / 2 - 14);
    ctx.strokeStyle = "rgba(255,255,255,.22)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke();
    ctx.strokeStyle = t.accent; ctx.lineWidth = 2.6;
    ctx.beginPath();
    let pen = false;
    pts.forEach(p => {
      if (p.y === null || Math.abs(p.y) > yMax * 1.6) { pen = false; return; }
      const px = X(p.x), py = Y(Math.max(-yMax, Math.min(yMax, p.y)));
      if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
    });
    ctx.stroke();
    const plotted = pts.some(p => p.y !== null);
    $("#graph-note").textContent = plotted
      ? "y = " + exprText + "   ·   x from " + (-range) + " to " + range
      : "Could not plot y = " + exprText + ". Check the expression, for example sin(x) or 2x + 1.";
    canvas.setAttribute("aria-label", plotted
      ? "Graph of y equals " + exprText + ", x from " + (-range) + " to " + range
      : "Graph could not be plotted for y equals " + exprText);
  }

  function wire() {
    $("#btn-menu").addEventListener("click", openDrawer);
    $("#scrim").addEventListener("click", () => { closeSheets(); closeDrawer(); });
    document.querySelectorAll("[data-open]").forEach(el =>
      el.addEventListener("click", () => {
        if (el.dataset.open === "sheet-history") buildHistory();
        openSheet(el.dataset.open);
      }));
    document.querySelectorAll("[data-close]").forEach(el =>
      el.addEventListener("click", closeSheets));
    document.querySelectorAll(".modebtn").forEach(el =>
      el.addEventListener("click", () => {
        mode = el.dataset.mode; buildPad(); buzz();
        if (mode === "graph") requestAnimationFrame(drawGraph);
      }));
    $("#btn-copy").addEventListener("click", copyResult);
    /* Clearing up to 200 entries is irreversible: first tap arms,
       second tap within 4 seconds clears. No silent one-tap loss. */
    let clearArmedAt = 0;
    $("#btn-clear-history").addEventListener("click", e => {
      if (!state.history.length) { toast("History is already empty"); return; }
      if (Date.now() - clearArmedAt > 4000 ||
          e.currentTarget.textContent !== "Tap again to clear") {
        clearArmedAt = Date.now();
        e.currentTarget.textContent = "Tap again to clear";
        toast("Tap again to clear all history");
        return;
      }
      clearArmedAt = 0;
      e.currentTarget.textContent = "Clear history";
      state.history = []; state.historyClearedAt = Date.now();
      buildHistory(); toast("History cleared"); save();
    });
    const glass = $("#glass-range");
    glass.value = state.glass;
    glass.addEventListener("input", () => {
      state.glass = Number(glass.value);
      applyTheme(); // scales panel/key alpha only; digits never fade
    });
    glass.addEventListener("change", () => { applyTheme(); save(); });
    const anim = $("#anim-toggle");
    anim.checked = state.anim;
    anim.addEventListener("change", () => { state.anim = anim.checked; applyTheme(); save(); });
    const soundT = $("#sound-toggle");
    soundT.checked = state.sound;
    soundT.addEventListener("change", () => { state.sound = soundT.checked; save(); if (state.sound) buzz(); });
    const vibrateT = $("#vibrate-toggle");
    vibrateT.checked = state.vibrate;
    vibrateT.addEventListener("change", () => { state.vibrate = vibrateT.checked; save(); if (state.vibrate) buzz(); });
    const graphBtn = $("#graph-draw");
    if (graphBtn) graphBtn.addEventListener("click", drawGraph);
    document.addEventListener("keydown", e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const overlay = document.querySelector(".sheet.on") || $("#drawer.on") ||
        document.querySelector(".arj-back-dialog");
      if (e.key === "Escape") { closeSheets(); closeDrawer(); return; }
      if (e.key === "Tab" && overlay) {
        const items = [...overlay.querySelectorAll("button, input, select, [tabindex]")]
          .filter(el => !el.disabled && el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (overlay) return; // typing must not reach the keypad behind a panel
      if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      // Enter/Space on a focused button activates that button natively;
      // running equals() too would double-act (equals, then the key input).
      if (e.key === "Enter" && /BUTTON|A/.test(document.activeElement.tagName)) return;
      if (/^[0-9.+\-*/()^%!]$/.test(e.key)) { e.preventDefault(); input(e.key); }
      else if (/^[a-zA-Z]$/.test(e.key)) { e.preventDefault(); input(e.key.toLowerCase()); }
      else if (e.key === "Enter" || e.key === "=") { e.preventDefault(); equals(); }
      else if (e.key === "Backspace") { e.preventDefault(); backspace(); }
    });
    let startX = null;
    document.addEventListener("touchstart", e => { startX = e.touches[0].clientX; }, { passive: true });
    document.addEventListener("touchend", e => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      if (startX >= 48 && dx > 70) openDrawer(); // 48px+ only: the screen edge belongs to the Android Back gesture
      if (dx < -70 && $("#drawer").classList.contains("on")) closeDrawer();
      startX = null;
    }, { passive: true });
  }

  buildGuide();
  buildThemes();
  buildConverter();
  buildProgrammer();
  wire();
  applyTheme();
  buildPad();
  syncOverlays();
  render(false);

  /* ---- Back law (2026-12-17) ----
     Root Back asks Stay/Exit; internal Back is immediate unless a form
     has unsaved edits or an operation is running, then it asks
     Discard/Keep editing. The Android shell calls window.__arjBack()
     before any WebView history step and only falls back to history when
     this returns "back". Exit goes through the native bridge so the
     activity finishes cleanly (no orphaned workers). */
  (function (appPro) {
    var CFG = { pro: appPro, app: "CalcForge Pro", exclude: "#sheet-settings",
      layerSel: ".sheet, .panel",
      layerOpen: function () { return !!document.querySelector(".sheet.on, #drawer.on") ||
        (mode !== "basic" && mode !== "sci"); },
      closeLayer: function () { closeSheets(); closeDrawer();
        if (mode !== "basic" && mode !== "sci") { mode = CFG.pro ? "sci" : "basic"; buildPad(); } } };
    var initial = new WeakMap(), dirty = new Set(), dialog = null;
    function excluded(el) {
      if (!el || !el.matches || !el.matches("input,textarea,select")) return true;
      var t = (el.type || "").toLowerCase();
      if (["search","file","hidden","range","color","button","submit","reset"].indexOf(t) >= 0) return true;
      if (/search/i.test(el.id || "") || /search/i.test(el.className || "")) return true;
      if (CFG.exclude && el.closest(CFG.exclude)) return true;
      return false;
    }
    function val(el) {
      return (el.type === "checkbox" || el.type === "radio") ? String(el.checked) : String(el.value);
    }
    document.addEventListener("focusin", function (e) {
      if (!excluded(e.target) && !initial.has(e.target)) initial.set(e.target, val(e.target));
    }, true);
    function track(e) {
      var el = e.target;
      if (excluded(el)) return;
      if (!initial.has(el)) initial.set(el, el.defaultValue !== undefined && el.type !== "checkbox" && el.type !== "radio" && el.tagName !== "SELECT" ? String(el.defaultValue) : val(el));
      if (val(el) !== initial.get(el)) dirty.add(el); else dirty.delete(el);
    }
    document.addEventListener("input", track, true);
    document.addEventListener("change", track, true);
    function dirtyEls() {
      var out = [];
      dirty.forEach(function (el) {
        if (el.isConnected && val(el) !== initial.get(el) && el.getClientRects().length) out.push(el);
      });
      return out;
    }
    function inLayer(el) { return !!(CFG.layerSel && el.closest(CFG.layerSel)); }
    function closeDialog() { if (dialog) { dialog.remove(); dialog = null; } }
    function showDialog(title, message, stayLabel, actLabel, onAct) {
      closeDialog();
      var wrap = document.createElement("div");
      wrap.className = "arj-back-dialog";
      wrap.setAttribute("role", "alertdialog");
      wrap.setAttribute("aria-modal", "true");
      wrap.setAttribute("aria-label", title);
      wrap.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(5,5,8,.72);box-sizing:border-box";
      var card = document.createElement("div");
      card.style.cssText = "max-width:420px;width:100%;box-sizing:border-box;background:linear-gradient(160deg,#17171d,#0b0b0f);border:1px solid rgba(212,175,55,.55);border-radius:18px;padding:22px;color:#f5f0e6;box-shadow:0 24px 60px rgba(0,0,0,.6);font:inherit";
      var h = document.createElement("h2");
      h.textContent = title;
      h.style.cssText = "margin:0 0 10px;font-size:1.25rem;color:#e8c766";
      var p = document.createElement("p");
      p.textContent = message;
      p.style.cssText = "margin:0 0 20px;line-height:1.5;color:#e9e4d8";
      var row = document.createElement("div");
      row.style.cssText = "display:flex;gap:12px;flex-wrap:wrap";
      var stay = document.createElement("button");
      stay.type = "button"; stay.textContent = stayLabel;
      stay.style.cssText = "flex:1;min-height:48px;border-radius:12px;border:1px solid rgba(212,175,55,.7);background:#101014;color:#e8c766;font:inherit;font-weight:700;cursor:pointer;padding:10px 14px";
      var act = document.createElement("button");
      act.type = "button"; act.textContent = actLabel;
      act.style.cssText = "flex:1;min-height:48px;border-radius:12px;border:0;background:linear-gradient(145deg,#e0202e,#8f0f1a);color:#fff;font:inherit;font-weight:700;cursor:pointer;padding:10px 14px";
      stay.addEventListener("click", closeDialog);
      act.addEventListener("click", function () { closeDialog(); onAct(); });
      wrap.addEventListener("click", function (e) { if (e.target === wrap) closeDialog(); });
      /* Keyboard must not reach the keypad behind the modal dialog:
         only Tab (trapped between Stay/act), Enter/Space on its own
         buttons and Escape (handled by the Back-law capture) act. */
      wrap.addEventListener("keydown", function (e) {
        e.stopPropagation();
        if (e.key === "Tab") {
          e.preventDefault();
          (document.activeElement === stay ? act : stay).focus();
        } else if (e.key !== "Enter" && e.key !== " " && e.key !== "Escape") {
          e.preventDefault();
        }
      });
      row.append(stay, act); card.append(h, p, row); wrap.append(card);
      document.body.append(wrap); dialog = wrap;
      stay.focus();
    }
    function exitApp() {
      var names = ["ChatForgeNative","NoteForgeNative","TaskForgeNative","HealthForgeNative","ArjoNativeSave","ArjNative"];
      for (var i = 0; i < names.length; i++) {
        var b = window[names[i]];
        if (b && typeof b.exitApp === "function") { b.exitApp(); return; }
      }
    }
    function rootExit() {
      var warn = CFG.rootWarn ? CFG.rootWarn() : null;
      var outside = dirtyEls().filter(function (el) { return !inLayer(el); });
      var msg = warn || (outside.length
        ? "You have unsaved text on this screen. Exit " + CFG.app + " and lose it, or stay?"
        : "Exit " + CFG.app + "?");
      showDialog("Exit " + CFG.app + "?", msg, "Stay", "Exit", exitApp);
      return "handled";
    }
    function discardPrompt() {
      showDialog("Discard unsaved changes?",
        "This form has unsaved changes. Discard them and go back, or keep editing?",
        "Keep editing", "Discard", function () {
          dirtyEls().forEach(function (el) { dirty.delete(el); });
          CFG.closeLayer();
        });
      return "handled";
    }
    window.__arjRootExit = rootExit;
    window.__arjBack = function () {
      if (dialog) { closeDialog(); return "handled"; }
      var layerDirty = dirtyEls().filter(inLayer);
      if (CFG.layerOpen() && layerDirty.length) return discardPrompt();
      if (CFG.layerOpen()) {
        if (CFG.viaHistory && CFG.viaHistory()) return "back";
        CFG.closeLayer(); return "handled";
      }
      if (CFG.nonRoot && CFG.nonRoot()) {
        if (CFG.nonRootViaHistory) return "back";
        CFG.goRoot(); return "handled";
      }
      return rootExit();
    };
    /* Same guard for the sheet/modal close controls and Escape: closing
       a dirty form must not silently discard it either. */
    document.addEventListener("click", function (e) {
      if (dialog || !CFG.layerOpen()) return;
      var t = e.target.closest("[data-close],[data-close-sheet],#sheetClose,#modalClose,.sheet-scrim,#modalScrim,#sheetScrim,[aria-label='Close'],[aria-label='Close dialog']");
      if (t && dirtyEls().filter(inLayer).length) {
        e.preventDefault(); e.stopPropagation(); discardPrompt();
      }
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (dialog) { e.preventDefault(); e.stopPropagation(); closeDialog(); return; }
      if (CFG.layerOpen() && dirtyEls().filter(inLayer).length) {
        e.preventDefault(); e.stopPropagation(); discardPrompt();
      }
    }, true);
  })(CFG.pro);
})();
