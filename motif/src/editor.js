// MOTIF — the big note editor, its own window (a [jsui] in a sub-patcher; tools/build_device.py). ES5.
// From the panel: "ed load <steps> <key> <scale> <edited>", "ed n <pitch> <step> <start> <dur> <vel> <kind>" x n
// (kind 0 = generated, 1 = yours, 2 = ghost), "ed done", "ed pos <step|-1>". To the panel: "edadd <pitch> <step> <len>",
// "edlen <pitch> <step> <len>", "eddel <pitch> <step>", "edclear".
// Click an empty cell = a new note (drag right = longer); click a note = remove it. The keys on the left scroll the
// octaves (drag up / down, or the arrows); FIT centres the pattern.

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;
inlets = 1;
outlets = 1;

var C = { bg: [0.155, 0.155, 0.155, 1], well: [0.095, 0.095, 0.095, 1], ctl: [0.235, 0.235, 0.235, 1], ctlHi: [0.285, 0.285, 0.285, 1],
  edge: [0.07, 0.07, 0.07, 1], rule: [0.215, 0.215, 0.215, 1], ink: [0.90, 0.90, 0.90, 1], label: [0.63, 0.63, 0.63, 1],
  dim: [0.42, 0.42, 0.42, 1], faint: [0.30, 0.30, 0.30, 1], accent: [1.0, 0.63, 0.23, 1], onInk: [0.10, 0.10, 0.10, 1] };
var KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
var SCALES = [[0, 2, 3, 5, 7, 8, 10], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 9, 10], [0, 1, 3, 5, 7, 8, 10], [0, 1, 4, 5, 7, 8, 10], [0, 2, 3, 5, 7, 8, 11]];
var ROWS = 30;                               // visible rows (2.5 octaves); Shift + wheel: 12 .. 60

var notes = [], incoming = [], steps = 64, key = 9, scale = 0, editedFlag = 0, posStep = -1;
var viewLo = 36, fitted = false;             // the lowest visible pitch (fractional: the keys scroll smoothly)
var vS = 0, vN = 64;                         // the visible time: from step vS, vN steps wide (the wheel zooms it)
var hits = [], hover = null, hoverCell = null, drag = null, dirty = true, G = null;

// ---------- messages ----------
function ed() {
  var a = arrayfromargs(arguments), m = a[0];
  if (m === "load") { var was = steps; steps = +a[1]; key = +a[2]; scale = +a[3]; editedFlag = +a[4]; incoming = []; if (steps !== was || vN > steps) { vS = 0; vN = steps; } clampView(); }
  else if (m === "n") incoming.push({ pitch: +a[1], step: +a[2], start: +a[3], dur: +a[4], vel: +a[5], kind: +a[6] });
  else if (m === "done") { notes = incoming; if (!fitted) { fit(); fitted = true; } dirty = true; }
  else if (m === "pos") { if (+a[1] !== posStep) { posStep = +a[1]; dirty = true; } }
}
function fit() {
  if (!notes.length) return;
  var lo = 127, hi = 0;
  for (var i = 0; i < notes.length; i++) { lo = Math.min(lo, notes[i].pitch); hi = Math.max(hi, notes[i].pitch); }
  viewLo = Math.max(0, Math.min(127 - ROWS + 1, Math.round((lo + hi) / 2 - ROWS / 2)));
  vS = 0; vN = steps;
}
// ---------- the view: zoom (wheel) and scroll ----------
function clampView() { vN = Math.max(8, Math.min(steps, vN)); vS = Math.max(0, Math.min(steps - vN, vS)); }
function zoomAt(frac, factor) {   // frac = where the mouse is across the grid (0..1): that step stays in place
  var at = vS + frac * vN;
  vN = vN * factor; clampView();
  vS = at - frac * vN; clampView(); dirty = true;
}
function rowsZoom(d, frac) {   // more / fewer rows; the row under the mouse stays
  var at = viewLo + ROWS * (1 - frac);
  ROWS = Math.max(12, Math.min(60, ROWS + d));
  viewLo = Math.max(0, Math.min(127 - ROWS + 1, at - ROWS * (1 - frac))); dirty = true;
}
function X(st) { return G.gx + (st - vS) / vN * G.gw; }
function Y(pitch) { return G.gy + (G.hi - pitch) * G.rowH; }   // the top of a pitch's row (G.hi may be fractional)
function scroll(d) { viewLo = Math.max(0, Math.min(127 - ROWS + 1, viewLo + d)); dirty = true; }

var tick = new Task(function () { if (dirty) { dirty = false; mgraphics.redraw(); } }, this);
tick.interval = 33;
tick.repeat();
function notifydeleted() { tick.cancel(); }

// ---------- drawing helpers (the panel's visual language) ----------
function col(c, a) { mgraphics.set_source_rgba(c[0], c[1], c[2], a === undefined ? c[3] : a); }
function rect(x, y, w, h, c, a) { col(c, a); mgraphics.rectangle(x, y, w, h); mgraphics.fill(); }
function rr(x, y, w, h, r) {
  var k = 0.5523 * r;
  mgraphics.move_to(x + r, y); mgraphics.line_to(x + w - r, y); mgraphics.curve_to(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
  mgraphics.line_to(x + w, y + h - r); mgraphics.curve_to(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
  mgraphics.line_to(x + r, y + h); mgraphics.curve_to(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
  mgraphics.line_to(x, y + r); mgraphics.curve_to(x, y + r - k, x + r - k, y, x + r, y);
}
function box(x, y, w, h, c, a) { col(c, a); rr(x, y, w, h, 2); mgraphics.fill(); }
function frame(x, y, w, h, c) { col(c); mgraphics.set_line_width(1); rr(x + 0.5, y + 0.5, w - 1, h - 1, 2); mgraphics.stroke(); }
function font(s, b) { mgraphics.select_font_face(b ? "Ableton Sans Bold" : "Ableton Sans Medium"); mgraphics.set_font_size(s); }
function text(s, x, y, size, c, b) { font(size, b); col(c); mgraphics.move_to(x, y); mgraphics.show_text(s); }
function tw(s, size, b) { font(size, b); return mgraphics.text_measure(s)[0]; }
function textC(s, cx, y, size, c, b) { text(s, cx - tw(s, size, b) / 2, y, size, c, b); }
function textR(s, rx, y, size, c, b) { text(s, rx - tw(s, size, b), y, size, c, b); }
function line(x1, y1, x2, y2, c, lw, a) { col(c, a); mgraphics.set_line_width(lw || 1); mgraphics.move_to(x1, y1); mgraphics.line_to(x2, y2); mgraphics.stroke(); }
function tri(x, y, s, up, c) { col(c); if (up) { mgraphics.move_to(x - s, y + s * 0.5); mgraphics.line_to(x + s, y + s * 0.5); mgraphics.line_to(x, y - s * 0.6); } else { mgraphics.move_to(x - s, y - s * 0.5); mgraphics.line_to(x + s, y - s * 0.5); mgraphics.line_to(x, y + s * 0.6); } mgraphics.fill(); }
function hit(o) { hits.push(o); }
function button(x, y, w, h, lab, kind, enabled, glyph) {
  var hv = hover === kind && enabled;
  box(x, y, w, h, hv ? C.ctlHi : C.ctl); frame(x, y, w, h, C.edge);
  if (glyph) tri(x + w / 2, y + h / 2, 3.2, glyph === "up", enabled ? C.ink : C.dim);
  else textC(lab, x + w / 2, y + h / 2 + 3.4, 9.5, enabled ? C.ink : C.dim, false);
  hit({ x: x, y: y, w: w, h: h, kind: kind, name: kind });
}
function closeButton(x, y, w, h) {
  var hv = hover === "close";
  box(x, y, w, h, hv ? C.ctlHi : C.ctl); frame(x, y, w, h, C.edge);
  var cx = x + 12, cy = y + h / 2, c = C.ink;   // two arrows pointing in: collapse
  line(cx - 5, cy - 5, cx - 1, cy - 1, c, 1.2); line(cx - 1, cy - 4, cx - 1, cy - 1, c, 1.2); line(cx - 4, cy - 1, cx - 1, cy - 1, c, 1.2);
  line(cx + 5, cy + 5, cx + 1, cy + 1, c, 1.2); line(cx + 1, cy + 4, cx + 1, cy + 1, c, 1.2); line(cx + 4, cy + 1, cx + 1, cy + 1, c, 1.2);
  text("Close", x + 24, y + h / 2 + 3.4, 9.5, C.ink, false);
  hit({ x: x, y: y, w: w, h: h, kind: "close", name: "close" });
}
// the logo in pixels, like the sequencer's own cells: a 5 x 7 pixel font for MOTIF and four "faders" (columns of
// cells of different heights) in front of it; every cell a small white square on a 2 px grid
var PIXFONT = {
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  I: ["111", "010", "010", "010", "010", "010", "111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"]
};
function pixelLogo(x, top, c) {   // returns the x where the word ends
  var P = 2.3, S = 1.85, r, k, i, w;   // cell pitch and size: solid little cubes with a thin gap
  var fad = [2, 5, 3, 7];                 // the four faders, in cells (7 = the full height of the letters)
  for (i = 0; i < 4; i++) for (r = 0; r < fad[i]; r++) rect(x + i * 2 * P, top + (6 - r) * P, S, S, c);
  var cx = x + 4 * 2 * P + 2 * P, word = "MOTIF";
  for (k = 0; k < word.length; k++) {
    var g = PIXFONT[word.charAt(k)];
    for (r = 0; r < 7; r++) for (i = 0; i < g[r].length; i++) if (g[r].charAt(i) === "1") rect(cx + i * P, top + r * P, S, S, c);
    w = g[0].length; cx += (w + 1) * P;
  }
  return cx - P;
}
function noteName(p) { return KEYS[p % 12] + (Math.floor(p / 12) - 2); }
function inScale(p) { return SCALES[scale].indexOf(((p - key) % 12 + 12) % 12) >= 0; }

function paint() {
  var sz = mgraphics.size, W = sz[0], H = sz[1], i;
  hits = [];
  rect(0, 0, W, H, C.bg);
  // top bar: logo, what this is, the tools
  var wend = pixelLogo(12, 6, C.ink);
  text("Sequencer \u00b7 Editor", wend + 9, 20, 11, C.label, false);
  var bx = W - 12;
  // Close: back to the device (the panel's expand icon opens this window again)
  bx -= 70; closeButton(bx, 8, 70, 18);
  bx -= 84; button(bx, 8, 80, 18, "Clear edits", "clear", editedFlag > 0);
  bx -= 44; button(bx, 8, 40, 18, "Fit", "fit", true);
  bx -= 26; button(bx, 8, 22, 18, "", "down", viewLo > 0, "down");
  bx -= 26; button(bx, 8, 22, 18, "", "up", viewLo < 127 - ROWS + 1, "up");
  // legend
  rect(bx - 118, 12, 10, 8, C.accent); text("pattern", bx - 104, 19.5, 9, C.label, false);
  rect(bx - 58, 12, 10, 8, C.ink); col(C.accent); mgraphics.set_line_width(1); mgraphics.rectangle(bx - 57.5, 12.5, 9, 7); mgraphics.stroke(); text("yours", bx - 44, 19.5, 9, C.label, false);

  // the roll
  var x0 = 10, y0 = 34, w = W - 20, h = H - 56, KW = 46, RH = 18;
  text("Click: add / remove \u00b7 drag: longer \u00b7 wheel: zoom \u00b7 Shift+wheel: rows \u00b7 drag ruler / keys: scroll", 12, H - 8, 9, C.dim, false);

  box(x0, y0, w, h, C.well);
  var gx = x0 + KW + 1, gw = w - KW - 2, gy = y0 + RH, gh = h - RH - 1, rowH = gh / ROWS, hi = viewLo + ROWS - 1;
  G = { gx: gx, gy: gy, gw: gw, gh: gh, rowH: rowH, hi: hi, kx: x0, kw: KW, y0: y0, rh: RH };
  // rows: the view can stop between two rows (smooth scrolling), so the edge rows are cut to the grid
  var cr = function (x, y, ww, hh, c, a) { var t = Math.max(y, gy), b = Math.min(y + hh, gy + gh); if (b > t) rect(x, t, ww, b - t, c, a); };
  for (var pch = Math.floor(viewLo); pch <= Math.ceil(hi); pch++) {
    var ry = Y(pch), pc = ((pch % 12) + 12) % 12, black = [1, 3, 6, 8, 10].indexOf(pc) >= 0;
    cr(x0 + 1, ry, KW - 1, rowH - 0.5, black ? [0.13, 0.13, 0.13, 1] : [0.36, 0.36, 0.36, 1]);
    if (pc === 0 && ry >= gy - 1 && ry + rowH <= gy + gh + 1) text(noteName(pch), x0 + 5, ry + rowH / 2 + 3.2, 8.5, black ? C.label : C.onInk, false);
    if (black) cr(gx, ry, gw, rowH, [0.075, 0.075, 0.075, 1]);
    if (!inScale(pch)) cr(gx, ry, gw, rowH, [0, 0, 0, 1], 0.28);          // out of the scale: darker
    if (((pc - key) % 12 + 12) % 12 === 0) cr(gx, ry, gw, rowH, C.accent, 0.08);
    if (pc === 0 && ry + rowH > gy && ry + rowH < gy + gh) line(gx, ry + rowH, gx + gw, ry + rowH, C.faint, 1, 0.8);
  }
  hit({ x: x0, y: gy, w: KW, h: gh, kind: "keys", name: "keys" });
  var px16 = gw / vN;   // pixels per 16th at this zoom
  for (i = Math.ceil(vS); i <= vS + vN; i++) {
    var lx = X(i);
    if (i % 16 === 0) line(lx, gy, lx, gy + gh, C.faint, 1, 1);
    else if (i % 4 === 0) line(lx, gy, lx, gy + gh, C.rule, 1, 0.9);
    else if (px16 >= 5) line(lx, gy, lx, gy + gh, C.rule, 1, 0.35);
  }
  rect(x0 + 1, y0 + 1, w - 2, RH - 1, [0.13, 0.13, 0.13, 1]);
  for (i = 0; i < steps; i += 4) {   // the ruler: bars (numbers), beats (ticks); "1.2" style labels when zoomed in
    if (i < vS - 0.01 || i > vS + vN) continue;
    var bxx = X(i);
    if (i % 16 === 0) { line(bxx, y0 + 3, bxx, y0 + RH, C.label, 1, 0.8); text(String(i / 16 + 1), bxx + 4, y0 + 13, 9.5, C.label, false); }
    else { line(bxx, y0 + RH - 5, bxx, y0 + RH, C.dim, 1, 0.8); if (px16 * 4 >= 34) text((Math.floor(i / 16) + 1) + "." + (i % 16 / 4 + 1), bxx + 3, y0 + 13, 8.5, C.dim, false); }
  }
  if (vN < steps) {   // where the view is in the whole pattern: a thin bar under the ruler
    rect(gx, y0 + RH - 2, gw, 2, C.faint, 1);                                           // the track
    rect(gx + vS / steps * gw, y0 + RH - 2, Math.max(6, vN / steps * gw), 2, C.accent, 0.8);   // the visible part
  }
  hit({ x: gx, y: y0, w: gw, h: RH, kind: "ruler", name: "ruler" });
  hit({ x: gx, y: gy, w: gw, h: gh, kind: "grid", name: "grid" });
  if (hover === "grid" && hoverCell) cr(X(hoverCell[1]), Y(hoverCell[0]), px16, rowH, C.ink, 0.12);
  // notes
  for (i = 0; i < notes.length; i++) {
    var n = notes[i];
    if (n.pitch < Math.floor(viewLo) || n.pitch > Math.ceil(hi)) continue;
    var ns4 = n.start * 4, ne4 = (n.start + n.dur) * 4;
    if (ne4 <= vS || ns4 >= vS + vN) continue;               // outside the zoomed view
    var nx = Math.max(gx, X(ns4)), nr = Math.min(gx + gw, X(ne4)), nw = Math.max(3, nr - nx - 1), ny = Y(n.pitch) + 1, nh = Math.max(2, rowH - 2);
    var nt = Math.max(ny, gy), nb = Math.min(ny + nh, gy + gh); if (nb - nt < 1) continue; ny = nt; nh = nb - nt;   // cut at the edges
    var k = n.kind === 2 ? 0.35 : 0.45 + 0.55 * n.vel / 127;
    if (n.kind === 1) rect(nx, ny, nw, nh, C.ink, 0.95);
    else rect(nx, ny, nw, nh, [C.accent[0] * k + 0.12 * (1 - k), C.accent[1] * k + 0.12 * (1 - k), C.accent[2] * k + 0.12 * (1 - k), 1]);
    col(n.kind === 1 ? C.accent : C.edge); mgraphics.set_line_width(1); mgraphics.rectangle(nx + 0.5, ny + 0.5, nw - 1, nh - 1); mgraphics.stroke();
  }
  // notes above / below the view: small marks at the edges
  var above = 0, below = 0;
  for (i = 0; i < notes.length; i++) { if (notes[i].pitch > hi + 0.5) above++; if (notes[i].pitch < viewLo - 0.5) below++; }
  if (above) { tri(x0 + KW / 2, gy + 6, 3, true, C.accent); }
  if (below) { tri(x0 + KW / 2, gy + gh - 6, 3, false, C.accent); }
  if (posStep >= 0 && posStep >= vS && posStep < vS + vN) { var px = X(posStep + 0.5); line(px, gy, px, gy + gh, C.ink, 1, 0.55); }
  frame(x0, y0, w, h, C.edge);
}

// ---------- mouse ----------
function find(x, y) { for (var i = hits.length - 1; i >= 0; i--) { var h = hits[i]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; }
function cellAt(x, y) {
  if (!G || x < G.gx || x > G.gx + G.gw || y < G.gy || y > G.gy + G.gh) return null;
  return [Math.max(0, Math.min(127, Math.ceil(G.hi - (y - G.gy) / G.rowH - 1e-9))), Math.min(steps - 1, Math.floor(vS + (x - G.gx) / G.gw * vN))];
}
function noteAt(pitch, step) {
  for (var i = 0; i < notes.length; i++) { var n = notes[i]; if (n.pitch === pitch && n.step <= step && step < n.step + Math.max(1, Math.round(n.dur * 4))) return n; }
  return null;
}
function onclick(x, y) {
  var h = find(x, y); if (!h) return;
  if (h.kind === "grid") {
    var c = cellAt(x, y); if (!c) return;
    var n = noteAt(c[0], c[1]);
    if (n) outlet(0, "eddel", n.pitch, n.step);
    else { outlet(0, "edadd", c[0], c[1], 1); drag = { kind: "len", pitch: c[0], step: c[1] }; }
  }
  else if (h.kind === "keys") drag = { kind: "scroll", y0: y, lo0: viewLo };
  else if (h.kind === "ruler") drag = { kind: "pan", x0: x, s0: vS };
  else if (h.kind === "up") scroll(12);
  else if (h.kind === "down") scroll(-12);
  else if (h.kind === "fit") { fit(); }
  else if (h.kind === "clear" && editedFlag > 0) outlet(0, "edclear");
  else if (h.kind === "close") outlet(0, "close");   // the sub-patcher closes its window (wclose)
  dirty = true;
}
function ondrag(x, y, but) {
  if (!drag) return;
  if (drag.kind === "len") {
    var st = Math.floor(vS + (x - G.gx) / G.gw * vN);
    if (st >= drag.step) outlet(0, "edlen", drag.pitch, drag.step, st - drag.step + 1);
  } else if (drag.kind === "pan") {   // drag the ruler: move along the pattern
    vS = drag.s0 - (x - drag.x0) / G.gw * vN; clampView(); dirty = true;
  } else if (drag.kind === "scroll") {   // drag the keys: down = higher notes come into view
    // like grabbing the keyboard: it follows the mouse smoothly (drag down = the notes move down, higher ones come in)
    viewLo = Math.max(0, Math.min(127 - ROWS + 1, drag.lo0 + (y - drag.y0) / G.rowH));
    dirty = true;
  }
  if (!but) drag = null;
}
function onidle(x, y) {
  var h = find(x, y), k = h ? h.name : null;
  if (k !== hover) { hover = k; dirty = true; }
  if (k === "grid") { var c = cellAt(x, y); if (!hoverCell || !c || c[0] !== hoverCell[0] || c[1] !== hoverCell[1]) { hoverCell = c; dirty = true; } }
}
// the mouse wheel (Max: onwheel(x, y, wheel_inc_x, wheel_inc_y, cmd, shift, caps, option, ctrl)):
// over the grid = zoom in / out in time around the mouse; Shift = more / fewer rows; over the keys = scroll the
// octaves; a sideways wheel (trackpad) = move along the pattern
function onwheel(x, y, wx, wy, cmd, shift) {
  if (!G) return;
  var h = find(x, y), k = h ? h.kind : null;
  if (k === "keys") { scroll(wy > 0 ? 2 : wy < 0 ? -2 : 0); return; }
  if (k !== "grid" && k !== "ruler") return;
  var fx = Math.max(0, Math.min(1, (x - G.gx) / G.gw));
  if (Math.abs(wx) > Math.abs(wy)) { vS += (wx > 0 ? -1 : 1) * Math.max(1, vN / 8); clampView(); dirty = true; return; }
  if (shift) { rowsZoom(wy > 0 ? -2 : 2, Math.max(0, Math.min(1, (y - G.gy) / G.gh))); return; }
  if (wy > 0) zoomAt(fx, 0.8); else if (wy < 0) zoomAt(fx, 1.25);
}
function onidleout() { hover = null; hoverCell = null; dirty = true; }
function onresize() { dirty = true; }
