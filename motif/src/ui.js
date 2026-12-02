// MOTIF — panel + clip writer for [jsui] (mgraphics, ES5). Concatenated after src/core.js by tools/build_device.py.
// Every setting lives in a hidden live.dial (a Live parameter: saved with the set, automatable). The panel sends
// "<name> <value>" to it and gets "p <name> <value>" back. "liveinit" (after live.thisdevice) enables LiveAPI.
// The device writes MIDI CLIPS into its own track (Session view): WRITE = a new clip in the selected empty slot
// (or the first empty one); LINK on = every change rewrites that clip at once, so you hear it while it loops.

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;
inlets = 1;
outlets = 1;

// <SPEC>
// </SPEC>

var W0 = 700, H0 = 169;
var C = { bg: [0.10, 0.10, 0.11, 1], panel: [0.155, 0.155, 0.17, 1], ink: [0.87, 0.87, 0.88, 1], mid: [0.56, 0.57, 0.6, 1],
  dim: [0.36, 0.37, 0.4, 1], line: [0.27, 0.28, 0.31, 1], accent: [1.0, 0.62, 0.26, 1], teal: [0.36, 0.82, 0.74, 1],
  pink: [0.96, 0.46, 0.62, 1], screen: [0.065, 0.065, 0.075, 1] };
var V = {};                                  // current values by name
(function () { for (var i = 0; i < SPEC.length; i++) V[SPEC[i].n] = SPEC[i].d; })();
function specOf(n) { for (var i = 0; i < SPEC.length; i++) if (SPEC[i].n === n) return SPEC[i]; return null; }

var gen = null, dirty = true, hits = [], drag = null, hover = null, scaleF = 1;
var status = "WRITE puts the pattern into a clip", statusCol = C.mid;
var seedHist = [];
var target = -1, live = false;               // target: the clip slot (index on this track) LINK rewrites

function opts() {
  return { part: V.part, style: V.style, key: V.key, scale: V.scale, oct: V.oct - 2, bars: MOTIF.BARS[V.bars], density: V.density,
    variation: V.variation, gate: V.gate, accent: V.accent, swing: V.swing, slide: V.slide, seed: V.seed };
}
function regen() { gen = MOTIF.generate(opts()); dirty = true; }
regen();

// ---------- messages from the patch ----------
function p(name, v) {
  if (!V.hasOwnProperty(name)) return;
  var old = V[name]; V[name] = +v;
  if (name !== "link") { regen(); if (old !== +v) scheduleWrite(); }
  dirty = true;
}
function send(name, v) { outlet(0, name, v); }
function setp(name, v) {   // a value from the panel: to the live.dial (it comes back as "p")
  var s = specOf(name); v = Math.max(s.lo, Math.min(s.hi, v)); if (s.int) v = Math.round(v);
  send(name, v);
}

// ---------- LiveAPI: write / rewrite clips ----------
function liveinit() { live = true; status = "ready: WRITE = a new clip on this track"; dirty = true; }
function api(path) { return new LiveAPI(null, path); }
function trackPath() { return api("this_device canonical_parent").unquotedpath; }
function slotEmpty(tp, i) { return +api(tp + " clip_slots " + i).get("has_clip") === 0; }
function findSlot(tp) {
  // the selected (highlighted) slot, if it is on this track and empty; else the first empty slot; else a new scene
  try {
    var hl = api("live_set view highlighted_clip_slot").unquotedpath;
    var m = hl && hl.indexOf(tp + " clip_slots ") === 0 ? +hl.substr((tp + " clip_slots ").length) : -1;
    if (m >= 0 && slotEmpty(tp, m)) return m;
  } catch (e) { }
  var n = api(tp).getcount("clip_slots"), i;
  for (i = 0; i < n; i++) if (slotEmpty(tp, i)) return i;
  api("live_set").call("create_scene", -1);
  return n;
}
function noteDicts(g) {
  var out = [];
  for (var i = 0; i < g.notes.length; i++) { var x = g.notes[i]; out.push({ pitch: x.pitch, start_time: x.start, duration: x.dur, velocity: x.vel, mute: 0 }); }
  return out;
}
function putNotes(clip, g) {
  var notes = noteDicts(g);
  try { clip.call("remove_notes_extended", 0, 128, -1, g.length + 64); } catch (e1) { }
  try { clip.call("add_new_notes", { notes: notes }); return; } catch (e2) { }
  // older Live: the set_notes protocol
  clip.call("select_all_notes"); clip.call("replace_selected_notes");
  clip.call("notes", notes.length);
  for (var i = 0; i < notes.length; i++) clip.call("note", notes[i].pitch, notes[i].start_time.toFixed(4), notes[i].duration.toFixed(4), notes[i].velocity, 0);
  clip.call("done");
}
function setLength(clip, len) {
  var cur = +clip.get("loop_end");
  if (len > cur) { clip.set("end_marker", len); clip.set("loop_end", len); } else { clip.set("loop_end", len); clip.set("end_marker", len); }
}
function writeNew() {
  if (!live) { status = "Live is not ready yet"; statusCol = C.pink; dirty = true; return -1; }
  try {
    var tp = trackPath(), slot = findSlot(tp), cs = api(tp + " clip_slots " + slot);
    cs.call("create_clip", gen.length);
    var clip = api(tp + " clip_slots " + slot + " clip");
    clip.set("name", gen.name);
    putNotes(clip, gen);
    target = slot;
    if (+api("live_set").get("is_playing") === 1) cs.call("fire");
    status = "clip in slot " + (slot + 1) + (V.link > 0.5 ? " - LINK: changes go into it" : ""); statusCol = C.teal;
  } catch (e) { status = "not written: " + e; statusCol = C.pink; if (typeof post === "function") post("MOTIF: " + e + "\n"); }
  dirty = true;
  return target;
}
function rewrite() {
  if (!live || target < 0 || V.link <= 0.5) return;
  try {
    var tp = trackPath();
    if (slotEmpty(tp, target)) { status = "the linked clip is gone - WRITE makes a new one"; statusCol = C.pink; target = -1; dirty = true; return; }
    var clip = api(tp + " clip_slots " + target + " clip");
    setLength(clip, gen.length);
    putNotes(clip, gen);
    clip.set("name", gen.name);
    status = "slot " + (target + 1) + " updated"; statusCol = C.teal;
  } catch (e) { status = "not updated: " + e; statusCol = C.pink; }
  dirty = true;
}
// a knob drag changes many values: the clip is rewritten at most every 120 ms, after the last change
var pending = false;
var writer = new Task(function () { if (pending) { pending = false; rewrite(); } }, this);
writer.interval = 120;
function scheduleWrite() { if (target >= 0 && V.link > 0.5) { pending = true; writer.cancel(); writer.schedule(120); } }

var frame = new Task(function () { if (dirty) { dirty = false; mgraphics.redraw(); } }, this);
frame.interval = 40;
frame.repeat();
function notifydeleted() { frame.cancel(); writer.cancel(); }

// ---------- actions ----------
function newSeed() { seedHist.push(V.seed); if (seedHist.length > 50) seedHist.shift(); setp("seed", 1 + Math.floor(Math.random() * 999998)); }
function backSeed() { if (seedHist.length) setp("seed", seedHist.pop()); }

// ---------- drawing ----------
function col(c, a) { mgraphics.set_source_rgba(c[0], c[1], c[2], a === undefined ? c[3] : a); }
function rect(x, y, w, h, c, fill, a) { col(c, a); mgraphics.set_line_width(1); if (fill) { mgraphics.rectangle(x, y, w, h); mgraphics.fill(); } else { mgraphics.rectangle(x + 0.5, y + 0.5, w - 1, h - 1); mgraphics.stroke(); } }
function font(s, b) { mgraphics.select_font_face(b ? "Ableton Sans Bold" : "Ableton Sans Medium"); mgraphics.set_font_size(s); }
function text(s, x, y, size, c, b) { font(size, b); col(c); mgraphics.move_to(x, y); mgraphics.show_text(s); }
function tw(s, size, b) { font(size, b); return mgraphics.text_measure(s)[0]; }
function textC(s, cx, y, size, c, b) { text(s, cx - tw(s, size, b) / 2, y, size, c, b); }
function textR(s, rx, y, size, c, b) { text(s, rx - tw(s, size, b), y, size, c, b); }
function line(x1, y1, x2, y2, c, lw, a) { col(c, a); mgraphics.set_line_width(lw || 1); mgraphics.move_to(x1, y1); mgraphics.line_to(x2, y2); mgraphics.stroke(); }
function arc(cx, cy, r, a0, a1, c, lw) {
  col(c); mgraphics.set_line_width(lw || 1);
  var n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.08));
  for (var i = 0; i <= n; i++) { var t = a0 + (a1 - a0) * i / n, x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r; if (i === 0) mgraphics.move_to(x, y); else mgraphics.line_to(x, y); }
  mgraphics.stroke();
}
function hit(o) { hits.push(o); }
function button(x, y, w, h, lab, on, kind, name, size, oncol) {
  rect(x, y, w, h, on ? (oncol || C.accent) : C.panel, true);
  rect(x, y, w, h, on ? (oncol || C.accent) : C.line, false);
  textC(lab, x + w / 2, y + h / 2 + 3.2, size || 8, on ? C.bg : C.ink, true);
  hit({ x: x, y: y, w: w, h: h, kind: kind, name: name });
}

var A0 = Math.PI * 0.75, A1 = Math.PI * 2.25;
function knob(cx, cy, r, name, lab, valtxt) {
  var v = V[name], a = A0 + (A1 - A0) * v, act = hover === name || (drag && drag.name === name);
  arc(cx, cy, r * 0.82, A0, A1, C.line, 3);
  arc(cx, cy, r * 0.82, A0, a, C.accent, 3);
  line(cx, cy, cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82, C.ink, 1.8);
  textC(lab, cx, cy + r + 11, 7, act ? C.ink : C.mid, true);
  textC(valtxt, cx, cy + r + 21, 7.5, C.accent, true);
  hit({ x: cx - r - 8, y: cy - r - 6, w: 2 * r + 16, h: 2 * r + 30, kind: "knob", name: name });
}
// a < VALUE > selector
function stepper(x, y, w, lab, val, name) {
  text(lab, x, y - 3, 6.5, C.mid, true);
  rect(x, y, w, 15, C.panel, true); rect(x, y, w, 15, C.line, false);
  textC("<", x + 6, y + 11, 8, C.mid, true); textR(">", x + w - 3, y + 11, 8, C.mid, true);
  textC(val, x + w / 2, y + 11, 7.5, C.ink, true);
  hit({ x: x, y: y, w: w / 2, h: 15, kind: "step", name: name, d: -1 });
  hit({ x: x + w / 2, y: y, w: w / 2, h: 15, kind: "step", name: name, d: 1 });
}

function drawLogo(x, y) {
  text("MOTIF", x, y, 16, C.ink, true);
  var w = tw("MOTIF", 16, true);
  for (var i = 0; i < 4; i++) rect(x + w + 5 + i * 5, y - 4 - (i % 2 ? 6 : 2), 3, i % 2 ? 8 : 4, C.accent, true);   // four little steps
}

var LX = 8, LW = 112, DX = 126, DW = 330, KX = 462;
function paintLeft() {
  rect(0, 0, LX + LW + 2, H0, C.bg, true);
  drawLogo(LX + 2, 22);
  text("PART", LX, 37, 6.5, C.mid, true);
  for (var i = 0; i < 3; i++) button(LX + i * 38, 40, 36, 17, MOTIF.PARTS[i], V.part === i, "part", "part" + i, 7.5);
  text("STYLE", LX, 70, 6.5, C.mid, true);
  for (i = 0; i < 3; i++) button(LX, 73 + i * 20, LW, 17, MOTIF.STYLES[i], V.style === i, "style", "style" + i, 7.5, C.teal);
  textC(MOTIF.STYLE_BPM[V.style] + " BPM", LX + LW / 2, 145, 7, C.mid, true);
  textC(gen.arch, LX + LW / 2, 157, 7, C.dim, true);
}

// the pattern as a piano roll: every bar, beat lines (the kick), notes shaded by velocity, ghost notes dim
function paintDisplay() {
  var x0 = DX, y0 = 6, w = DW, h = 112;
  rect(x0, y0, w, h, C.screen, true); rect(x0, y0, w, h, C.line, false);
  var ns = gen.notes, total = gen.length, lo = 127, hi = 0, i;
  for (i = 0; i < ns.length; i++) { lo = Math.min(lo, ns[i].pitch); hi = Math.max(hi, ns[i].pitch); }
  if (!ns.length) { lo = 60; hi = 60; }
  lo -= 2; hi += 2; if (hi - lo < 12) { var mid = (hi + lo) / 2; lo = Math.floor(mid - 6); hi = lo + 12; }
  var gx = x0 + 6, gw = w - 12, gy = y0 + 16, gh = h - 22, rowH = gh / (hi - lo + 1);
  for (i = 0; i <= total; i++) {   // beats and bars
    var lx = gx + i / total * gw;
    line(lx, gy, lx, gy + gh, i % 4 === 0 ? C.mid : C.line, 1, i % 4 === 0 ? 0.6 : 0.45);
  }
  for (i = lo; i <= hi; i++) if (((i - gen.params.key) % 12 + 12) % 12 === 0) rect(gx, gy + (hi - i) * rowH, gw, rowH, C.accent, true, 0.07);   // tonic rows
  for (i = 0; i < ns.length; i++) {
    var n = ns[i], nx = gx + n.start / total * gw, nw = Math.max(1.5, n.dur / total * gw), ny = gy + (hi - n.pitch) * rowH;
    rect(nx, ny + 0.5, nw, Math.max(2, rowH - 1), n.ghost ? C.mid : C.accent, true, n.ghost ? 0.45 : 0.35 + 0.65 * n.vel / 127);
  }
  text(gen.bars + (gen.bars === 1 ? " BAR" : " BARS") + "   " + MOTIF.KEYS[gen.params.key] + " " + MOTIF.SCALES[gen.params.scale].n, x0 + 6, y0 + 11, 7.5, C.ink, true);
  textR(ns.length + " notes   #" + gen.params.seed, x0 + w - 6, y0 + 11, 7.5, C.mid, true);
  // the selectors under the roll
  var sy = y0 + h + 14;
  stepper(DX, sy, 50, "KEY", MOTIF.KEYS[V.key], "key");
  stepper(DX + 56, sy, 90, "SCALE", MOTIF.SCALES[V.scale].n, "scale");
  stepper(DX + 152, sy, 50, "OCTAVE", (V.oct - 2 > 0 ? "+" : "") + (V.oct - 2), "oct");
  stepper(DX + 208, sy, 54, "LENGTH", MOTIF.BARS[V.bars] + (V.bars ? " bars" : " bar"), "bars");
  textR(status, DX + DW, sy + 33, 7, statusCol, false);
  button(DX + 268, sy, 62, 15, "LINK", V.link > 0.5, "link", "link", 7.5, C.teal);
}

function pct(v) { return Math.round(v * 100) + "%"; }
function paintKnobs() {
  var cols = [KX + 22, KX + 70, KX + 118], r = 14;
  knob(cols[0], 30, r, "density", "DENSITY", pct(V.density));
  knob(cols[1], 30, r, "variation", "VARIATION", V.variation <= 0 ? "one note" : pct(V.variation));
  knob(cols[2], 30, r, "gate", "GATE", pct(V.gate));
  knob(cols[0], 98, r, "accent", "ACCENT", pct(V.accent));
  knob(cols[1], 98, r, "swing", "SWING", Math.round(50 + 25 * V.swing) + "%");
  knob(cols[2], 98, r, "slide", "SLIDE", V.part === 2 ? "-" : V.slide <= 0 ? "off" : pct(V.slide));
  var bx = KX + 148, bw = W0 - bx - 8;
  button(bx, 12, bw, 30, "NEW", false, "new", "new", 10);
  button(bx, 48, bw, 16, "BACK", false, "back", "back", 7.5);
  if (!seedHist.length) rect(bx, 48, bw, 16, C.bg, true, 0.55);
  button(bx, 72, bw, 30, "WRITE", false, "write", "write", 10, C.teal);
  textC("new clip", bx + bw / 2, 113, 6.5, C.dim, false);
}

function paint() {
  var sz = mgraphics.size;
  scaleF = Math.min(sz[0] / W0, sz[1] / H0); if (!(scaleF > 0)) scaleF = 1;
  mgraphics.scale(scaleF, scaleF);
  hits = [];
  rect(0, 0, W0, H0, C.bg, true);
  safe(paintLeft); safe(paintDisplay); safe(paintKnobs);
}
var lastError = "", reported = {};
function safe(fn) { try { fn(); } catch (e) { var m = "MOTIF panel: " + e; lastError = m; if (!reported[m]) { reported[m] = 1; if (typeof post === "function") post(m + "\n"); } } }

// ---------- mouse ----------
function find(x, y) { for (var i = hits.length - 1; i >= 0; i--) { var h = hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; }
function onclick(x, y) {
  x /= scaleF; y /= scaleF;
  var h = find(x, y); if (!h) return;
  if (h.kind === "knob") drag = { name: h.name, y0: y, v0: V[h.name] };
  else if (h.kind === "part") setp("part", +h.name.slice(4));
  else if (h.kind === "style") setp("style", +h.name.slice(5));
  else if (h.kind === "step") { var s = specOf(h.name), v = V[h.name] + h.d; if (v > s.hi) v = s.lo; if (v < s.lo) v = s.hi; setp(h.name, v); }
  else if (h.kind === "new") newSeed();
  else if (h.kind === "back") backSeed();
  else if (h.kind === "write") writeNew();
  else if (h.kind === "link") setp("link", V.link > 0.5 ? 0 : 1);
  dirty = true;
}
function ondrag(x, y, but, cmd, shift) {
  if (!drag) return;
  y /= scaleF;
  setp(drag.name, Math.round(Math.max(0, Math.min(1, drag.v0 + (drag.y0 - y) * (shift ? 0.0008 : 0.008))) * 1000) / 1000);
  if (!but) drag = null;
}
function ondblclick(x, y) { var h = find(x / scaleF, y / scaleF); if (h && h.kind === "knob") setp(h.name, specOf(h.name).d); }
function onidle(x, y) { var h = find(x / scaleF, y / scaleF), k = h ? h.name : null; if (k !== hover) { hover = k; dirty = true; } }
function onidleout() { if (hover) { hover = null; dirty = true; } }
function onresize() { dirty = true; }
