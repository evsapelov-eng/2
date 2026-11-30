// Offline render of the real engine (gen/flash.genexpr via tools/genexpr.js) — every panel preset:
// a note held for the whole build at 128 BPM, then let go (release + tail) → renders/flash_demo.wav + numbers. NOT Max.
"use strict";
const fs = require("fs"), path = require("path");
const { GenPatch } = require("./genexpr");
const { boot } = require("./preview");
const SR = 48000, BPM = 128, SRC = fs.readFileSync(path.join(__dirname, "..", "gen", "flash.genexpr"), "utf8");
function presetValues(i) {   // what the panel sends for preset i
  const ui = boot(); ui.out.length = 0; ui.ctx.loadPreset(i);
  const o = {}; for (const [, n, v] of ui.out) o[n] = v; return { name: ui.ctx.presetName, vals: o, count: ui.ctx.PRESETS.length, ui };
}
function lenSec(vals) { const ui = boot(); ui.ctx.bpm = BPM; return ui.ctx.M.lenSec(vals.len, vals.sw_sync); }
// one rise: note-on, hold `hold` s (default: the build length), note-off, then `tail` s
function renderRise(vals, { note = 60, vel = 1, hold, tail = 2, seed = 3, ride } = {}) {
  const g = new GenPatch(SRC, { sr: SR, seed });
  for (const [k, v] of Object.entries(vals)) g.set(k, v);
  g.set("bpm", BPM);
  g.run(64);
  g.set("knote", note); g.set("kvel", vel); g.set("ktrig", 1);
  const L = lenSec(vals), h = hold === undefined ? L : hold;
  let a;
  if (ride) {   // MAN: RIDE from 0 to 1 over the hold
    const parts = [], steps = 40;
    for (let k = 0; k < steps; k++) { g.set("ride", k / (steps - 1)); parts.push(g.run(Math.round(h * SR / steps))); }
    a = [0, 1, 2, 3].map((c) => cat(parts.map((x) => x[c])));
  } else a = g.run(Math.round(h * SR));
  g.set("koffp", note); g.set("koffn", 1);
  const b = g.run(Math.round(tail * SR));
  return { L: cat([a[0], b[0]]), R: cat([a[1], b[1]]), prog: cat([a[2], b[2]]), state: cat([a[3], b[3]]), hold: h, len: L };
}
function cat(a) { const n = a.reduce((s, x) => s + x.length, 0), r = new Float64Array(n); let k = 0; for (const x of a) { r.set(x, k); k += x.length; } return r; }
function wav(file, L, R) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
  fs.writeFileSync(file, b);
}
// brightness: the share of energy in the first difference (a crude spectral centroid), in a window
function bright(x, a, b) { let e = 0, d = 0; for (let i = a + 1; i < b; i++) { e += x[i] * x[i]; d += (x[i] - x[i - 1]) ** 2; } return e > 0 ? Math.sqrt(d / e) * SR / (2 * Math.PI) : 0; }
function rmsDb(x, a, b) { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return 10 * Math.log10(e / (b - a) + 1e-20); }
module.exports = { presetValues, renderRise, lenSec, bright, rmsDb, SR, BPM, wav };
if (require.main === module) {
  const only = process.argv[2];
  const allL = [], allR = [], n = presetValues(0).count;
  for (let i = 0; i < n; i++) {
    const p = presetValues(i);
    if (only && !p.name.toLowerCase().includes(only.toLowerCase())) continue;
    const man = p.vals.sw_man > 0.5;
    const r = renderRise(p.vals, man ? { hold: 6, ride: true } : {});
    const H = Math.round(r.hold * SR), w = Math.round(0.4 * SR);
    let pk = 0; for (const v of r.L) pk = Math.max(pk, Math.abs(v));
    const q = (f) => Math.min(H - w, Math.max(0, Math.round(f * H)));
    console.log(p.name.padEnd(12), "len", r.len.toFixed(1) + "s", "peak", pk.toFixed(2),
      "| level dB 10/50/95%:", [0.1, 0.5, 0.95].map((f) => rmsDb(r.L, q(f), q(f) + w).toFixed(1)).join(" / "),
      "| Hz:", [0.1, 0.5, 0.95].map((f) => Math.round(bright(r.L, q(f), q(f) + w))).join(" / "),
      "| tail -1s dB", rmsDb(r.L, r.L.length - SR, r.L.length).toFixed(1));
    allL.push(r.L); allR.push(r.R);
  }
  const out = path.join(__dirname, "..", "renders", only ? "flash_" + only.toLowerCase().replace(/\W+/g, "_") + ".wav" : "flash_demo.wav");
  wav(out, cat(allL), cat(allR));
  console.log("wrote", path.relative(process.cwd(), out));
}
