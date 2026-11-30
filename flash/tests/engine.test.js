// The real engine (gen/flash.genexpr) run in node through tools/genexpr.js (which also lints the gen~
// rules FLOCK learned in Max). NOT Max: proves the maths and logic.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path");
const { GenPatch } = require("../tools/genexpr");
const SRC = fs.readFileSync(path.join(__dirname, "..", "gen", "flash.genexpr"), "utf8");
const SR = 48000;
function eng(params = {}, sr = SR, seed = 5) {
  const g = new GenPatch(SRC, { sr, seed });
  for (const [k, v] of Object.entries(params)) g.set(k, v);
  g.run(32);
  g.k = 0; g.off = 0; g.note = 60;
  g.on = (note = 60, vel = 1, n = 0) => { g.note = note; g.set("knote", note); g.set("kvel", vel); g.k += 1; g.set("ktrig", g.k); return g.run(n); };
  g.release = (n = 0, note = g.note) => { g.set("koffp", note); g.off += 1; g.set("koffn", g.off); return g.run(n); };
  return g;
}
const rms = (x, a, b) => { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return Math.sqrt(e / (b - a)); };
const db = (v) => 20 * Math.log10(v + 1e-12);
const peak = (x, a = 0, b = x.length) => { let p = 0; for (let i = a; i < b; i++) p = Math.max(p, Math.abs(x[i])); return p; };
// energy above / below a frequency (one-pole split): how bright a window is
function hiShare(x, a, b, fc = 2000) {
  const k = 1 - Math.exp(-2 * Math.PI * fc / SR); let lp = 0, eh = 0, et = 0;
  for (let i = a; i < b; i++) { lp += (x[i] - lp) * k; const h = x[i] - lp; eh += h * h; et += x[i] * x[i]; }
  return eh / (et + 1e-20);
}
const pure = { air_amt: 0, tn_amt: 0, gt_amt: 0, pan: 0, drv: 0, crush: 0, verb: 0, rnd_amt: 0, sw_norm: 0 };

test("silent at load and until the first note (no sound when the device is dropped on a track)", () => {
  const o = eng().run(SR);
  assert.strictEqual(peak(o[0]), 0);
  assert.strictEqual(peak(o[1]), 0);
});

test("SYNC LENGTH = beats of Live's tempo: 4 bars at 120 BPM reach the top at 8 s (progress out 3)", () => {
  const g = eng(Object.assign({ len: 0.667, crv: 0.5, sw_sync: 1 }, pure));
  g.set("bpm", 120);
  const o = g.on(60, 1, Math.round(8.5 * SR));
  const at = (s) => o[2][Math.round(s * SR)];
  assert.ok(Math.abs(at(4) - 0.5) < 0.01, "half way at 4 s: " + at(4));
  assert.ok(at(7.9) < 0.995 && at(8.2) > 0.999, "top at 8 s");
  const g2 = eng(Object.assign({ len: 0.667, crv: 0.5 }, pure)); g2.set("bpm", 140);
  const o2 = g2.on(60, 1, Math.round(7 * SR));
  assert.ok(Math.abs(o2[2][Math.round(16 * 60 / 140 / 2 * SR)] - 0.5) < 0.01, "follows the tempo");
});

test("every LENGTH step is a musical length: 1, 1.5, 2, 3, 4 ... 64 beats", () => {
  const want = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];
  for (let i = 0; i < 13; i++) {
    const v = (i + 0.5) / 12.999, g = eng(Object.assign({ len: v, crv: 0.5 }, pure)); g.set("bpm", 240);   // 0.25 s per beat
    const o = g.on(60, 1, Math.round((want[i] * 0.25 * 0.5) * SR) + 1);
    assert.ok(Math.abs(o[2][o[2].length - 1] - 0.5) < 0.03, `step ${i}: ${want[i]} beats`);   // (6 ms progress glide)
  }
});

test("free LENGTH (SYNC off): 0.25 .. 32 s", () => {
  const g = eng(Object.assign({ len: 0.5, crv: 0.5, sw_sync: 0 }, pure));   // 0.25 * 2^3.5 = 2.83 s
  const o = g.on(60, 1, Math.round(1.414 * SR));
  assert.ok(Math.abs(o[2][o[2].length - 1] - 0.5) < 0.01);
});

test("it RISES: louder and brighter along the build (filter FROM -> TO, SWELL)", () => {
  const g = eng(Object.assign({ len: 0.5, crv: 0.5 }, pure)); g.set("bpm", 120);   // 2 bars = 4 s
  const o = g.on(60, 1, 4 * SR), w = SR / 4;
  const a = rms(o[0], SR / 2, SR / 2 + w), b = rms(o[0], 2 * SR, 2 * SR + w), c = rms(o[0], 4 * SR - w, 4 * SR);
  assert.ok(db(b) > db(a) + 6 && db(c) > db(b) + 6, `level ${db(a).toFixed(1)} < ${db(b).toFixed(1)} < ${db(c).toFixed(1)}`);
  const ha = hiShare(o[0], SR / 2, SR / 2 + w), hc = hiShare(o[0], 4 * SR - w, 4 * SR);
  assert.ok(hc > ha * 20, `brighter: ${ha.toExponential(1)} -> ${hc.toFixed(3)}`);
});

test("CURVE: early (0) is near the top by a quarter, late (1) is still low at three quarters", () => {
  for (const [crv, at, lo, hi] of [[0, 0.25, 0.8, 1], [1, 0.75, 0, 0.12], [0.5, 0.5, 0.49, 0.51]]) {
    const g = eng(Object.assign({ len: 0.5, crv }, pure)); g.set("bpm", 120);
    const o = g.on(60, 1, Math.round(at * 4 * SR));
    const v = o[2][o[2].length - 1];
    assert.ok(v >= lo && v <= hi, `CURVE ${crv} at ${at}: ${v.toFixed(3)}`);
  }
});

test("GATE mode: holds at the top while the note is held; note-off releases within RELEASE; then silence", () => {
  const g = eng(Object.assign({ len: 0.35, crv: 0.5, rel: 0.5 }, pure)); g.set("bpm", 120);   // 1 bar = 2 s; release 0.32 s
  const o = g.on(60, 1, 3 * SR);
  assert.ok(o[2][3 * SR - 1] > 0.999 && o[3][3 * SR - 1] === 1, "holds at the top, state build");
  assert.ok(db(rms(o[0], 2.5 * SR, 3 * SR)) > -30, "still sounding while held");
  const r = g.release(SR);
  assert.strictEqual(r[3][100], 2, "state release");
  const rlen = 0.01 * Math.pow(2, 5);
  assert.strictEqual(r[3][Math.round((rlen + 0.01) * SR)], 0, "idle after RELEASE");
  assert.ok(peak(r[0], Math.round((rlen + 0.02) * SR)) < 1e-6, "silent after the release (no reverb here)");
});

test("a note-off of ANOTHER note does not release (legato: the newest note rules)", () => {
  const g = eng(Object.assign({ len: 0.35 }, pure));
  g.on(60, 1, SR / 2);
  g.on(64, 1, SR / 2);
  const r = g.release(SR / 2, 60);          // the old note lets go
  assert.strictEqual(r[3][SR / 2 - 1], 1, "still building");
  const r2 = g.release(SR, 64);
  assert.strictEqual(r2[3][100], 2);
});

test("a note shorter than one audio block (on + off together) still ends", () => {
  const g = eng(Object.assign({ len: 0.35, rel: 0.2 }, pure));
  g.note = 60; g.set("knote", 60); g.k += 1; g.set("ktrig", g.k); g.set("koffp", 60); g.off += 1; g.set("koffn", g.off);
  const o = g.run(SR);
  assert.strictEqual(o[3][SR - 1], 0, "idle");
});

test("1SHOT: the note-off is ignored; the rise runs its full length, then releases by itself", () => {
  const g = eng(Object.assign({ len: 0.35, crv: 0.5, rel: 0.3, sw_shot: 1 }, pure)); g.set("bpm", 120);
  g.on(60, 1, SR / 4);
  const r = g.release(Math.round(1.7 * SR));
  assert.strictEqual(r[3][Math.round(1.6 * SR)], 1, "still building after the note-off");
  const r2 = g.run(SR);
  assert.strictEqual(r2[3][SR - 1], 0, "released by itself at the end");
});

test("FALL: during the release the sweep goes back down (downlifter); FALL 0 holds the top", () => {
  const run = (fall) => { const g = eng(Object.assign({ len: 0.02, crv: 0.5, rel: 0.8, fall }, pure)); g.set("bpm", 120); g.on(60, 1, SR); const r = g.release(2 * SR); return r[2]; };
  const p1 = run(1), p0 = run(0);
  assert.ok(p1[Math.round(1.5 * SR)] < 0.6, "FALL 100 %: down to " + p1[Math.round(1.5 * SR)].toFixed(2));
  assert.ok(p0[Math.round(1.5 * SR)] > 0.99, "FALL 0: stays at the top");
});

test("MAN: the rise follows RIDE (not time) while the note is held", () => {
  const g = eng(Object.assign({ sw_man: 1, ride: 0.2 }, pure));
  const o = g.on(60, 1, SR);
  assert.ok(Math.abs(o[2][SR - 1] - 0.2) < 0.01);
  g.set("ride", 0.9);
  const o2 = g.run(SR / 2);
  assert.ok(Math.abs(o2[2][SR / 2 - 1] - 0.9) < 0.01, "follows the knob");
  assert.ok(rms(o2[0], SR / 4, SR / 2) > rms(o[0], SR / 2, SR) * 3, "louder at the top of the ride");
});

test("TONE: the MIDI note is the pitch; RISE takes it up to +36 st at the top", () => {
  const hz = (x, a, b) => { a = Math.round(a); b = Math.round(b); let n = 0; for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n / ((b - a) / SR); };
  const p = Object.assign({}, pure, { nz_amt: 0, tn_amt: 1, tn_spr: 0, f_from: 1, f_to: 1, swell: 0, width: 0, tn_rise: 0.333, len: 0.35, crv: 0.5 });
  const g = eng(p); g.set("bpm", 120);
  const o = g.on(57, 1, 3 * SR);   // A3 = 220 Hz; +12 st at the top
  const f0 = hz(o[0], 0.02 * SR, 0.12 * SR), f1 = hz(o[0], 2.2 * SR, 2.9 * SR);
  assert.ok(Math.abs(f0 - 220) < 5, "start " + f0.toFixed(1));
  assert.ok(Math.abs(f1 - 440) < 8, "top " + f1.toFixed(1));
});

test("SHEP: the Shepard layer sounds and keeps its level while it glides (no gap, no jump)", () => {
  const p = Object.assign({}, pure, { nz_amt: 0, tn_amt: 1, sw_shep: 1, tn_rise: 1, f_from: 1, f_to: 1, swell: 0, len: 0.5, crv: 0.5 });
  const g = eng(p); g.set("bpm", 120);
  const o = g.on(60, 1, 4 * SR), w = SR / 4, lv = [];
  for (let t = 0.25; t < 3.9; t += 0.25) lv.push(db(rms(o[0], Math.round(t * SR), Math.round(t * SR) + w)));
  assert.ok(Math.max(...lv) - Math.min(...lv) < 4, "level spread " + (Math.max(...lv) - Math.min(...lv)).toFixed(1) + " dB");
});

test("GATE chop: RATE 1/8 at 120 BPM = 4 cuts per second; ACCEL doubles it during the build", () => {
  const cuts = (x, a, b) => { a = Math.round(a); b = Math.round(b); const k = 1 - Math.exp(-2 * Math.PI * 30 / SR); let e = 0, on = false, n = 0; for (let i = a; i < b; i++) { e += (Math.abs(x[i]) - e) * k; const o = e > 0.02; if (o && !on) n++; on = o; } return n; };
  const p = Object.assign({}, pure, { gt_amt: 1, gt_rate: 0.4, gt_acc: 0, swell: 0, f_from: 0.9, f_to: 0.9, len: 0.5, crv: 0.5, width: 0 });
  const g = eng(p); g.set("bpm", 120);
  const o = g.on(60, 1, 4 * SR);
  assert.ok(Math.abs(cuts(o[0], 0, 2 * SR) - 8) <= 1, "1/8: " + cuts(o[0], 0, 2 * SR) + " in 2 s");
  const g2 = eng(Object.assign({}, p, { gt_acc: 0.3 })); g2.set("bpm", 120);   // one doubling, half way
  const o2 = g2.on(60, 1, 4 * SR);
  assert.ok(Math.abs(cuts(o2[0], 2.05 * SR, 3.95 * SR) - 15) <= 2, "after the doubling: " + cuts(o2[0], 2.05 * SR, 3.95 * SR));
});

test("RANDOM: every rise is different with the default cables; RANDOM 0 makes them alike", () => {
  const two = (rnd) => { const g = eng({ rnd_amt: rnd, len: 0.35, verb: 0, sw_norm: 0 }, SR, 9); g.set("bpm", 240); const a = g.on(60, 1, SR); g.release(SR / 2); const b = g.on(60, 1, SR); return [a[0], b[0]]; };
  let [a, b] = two(1);
  const d = Math.abs(db(hiShare(a, SR / 2, SR)) - db(hiShare(b, SR / 2, SR)));
  assert.ok(d > 0.3, "different colour: " + d.toFixed(2) + " dB");
  [a, b] = two(0);
  assert.ok(Math.abs(db(rms(a, SR / 2, SR)) - db(rms(b, SR / 2, SR))) < 0.5);
});

test("a retrigger at the top does not click (the progress and level glide)", () => {
  const g = eng(Object.assign({ len: 0.35, swell: 1 }, pure, { nz_amt: 0, tn_amt: 1 })); g.set("bpm", 240);
  g.on(60, 1, SR);
  const before = g.run(1)[0][0];
  const o = g.on(60, 1, 400);
  let mx = Math.abs(o[0][0] - before); for (let i = 1; i < 400; i++) mx = Math.max(mx, Math.abs(o[0][i] - o[0][i - 1]));
  assert.ok(mx < 0.2, "max step " + mx.toFixed(3));
});

test("never above 0 dBFS and never NaN, every knob at max or at 0 (44.1 / 48 / 96 kHz)", () => {
  const names = SRC.match(/^Param (\w+)\(/gm).map((m) => m.slice(6, -1)).filter((n) => !/^(k|v_|r_|bpm)/.test(n) && !["vel_amt", "note_amt", "rnd_amt"].includes(n));
  for (const sr of [44100, 48000, 96000]) for (const v of [0, 1]) {
    const p = {}; for (const n of names) p[n] = v;
    const g = eng(p, sr); g.set("bpm", 999);
    const o = g.on(127, 1, sr / 2), r = g.release(sr / 2, 127);
    for (const x of [o, r]) for (const ch of [0, 1]) for (const s of x[ch]) assert.ok(Number.isFinite(s) && Math.abs(s) <= 1, "sr " + sr + " v " + v);
  }
});

test("WIDTH 0 = mono (L = R); WIDTH up = a wide stereo image", () => {
  const side = (o) => { let m = 0, s = 0; for (let i = SR / 2; i < SR; i++) { m += (o[0][i] + o[1][i]) ** 2; s += (o[0][i] - o[1][i]) ** 2; } return 10 * Math.log10(s / m + 1e-30); };
  const mono = eng(Object.assign({}, pure, { width: 0, len: 0.35 })).on(60, 1, SR);
  for (let i = 0; i < SR; i += 13) assert.strictEqual(mono[0][i], mono[1][i]);
  const wide = eng(Object.assign({}, pure, { width: 1, len: 0.35 })).on(60, 1, SR);
  assert.ok(side(wide) > -12, "side " + side(wide).toFixed(1) + " dB");
});

test("VERB: reverb sounds during the rise and in the TAIL; VERB 0 is dry", () => {
  const run = (verb) => { const g = eng(Object.assign({}, pure, { verb, size: 0.8, len: 0.35, rel: 0.8 })); g.set("bpm", 240); g.on(60, 1, SR); return g.release(2 * SR)[0]; };
  const dry = run(0), wet = run(1), diff = dry.map((v, i) => wet[i] - v);
  const rel = db(rms(diff, 0.5 * SR, SR)) - db(rms(dry, 0.5 * SR, SR));
  assert.ok(rel > -12, "reverb in the tail: " + rel.toFixed(1) + " dB");
});

test("TAIL rules everything after the note-off, reverb included: minimum = cut (silent in ~30 ms), long = a slow fade", () => {
  const after = (rel) => { const g = eng(Object.assign({}, pure, { verb: 1, size: 1, len: 0.35, rel, drv: 0 })); g.set("bpm", 240); g.on(60, 1, 2 * SR); const top = db(rms(g.run(SR / 10)[0], 0, SR / 10)); const r = g.release(11 * SR); return (t0, t1) => db(rms(r[0], Math.round(t0 * SR), Math.round(t1 * SR))) - top; };
  const cut = after(0);
  assert.ok(cut(0.03, 0.06) < -60, "TAIL min: nothing left after 30 ms (" + cut(0.03, 0.06).toFixed(1) + " dB)");
  const mid = after(0.5);   // 0.32 s
  assert.ok(mid(0.05, 0.1) > -20 && mid(0.4, 0.5) < -50, "0.32 s: " + mid(0.05, 0.1).toFixed(1) + " / " + mid(0.4, 0.5).toFixed(1));
  const long = after(1);    // 10 s
  assert.ok(long(2, 2.5) > -20 && long(5, 5.5) > long(8, 8.5) + 5 && long(10.3, 10.8) < -60, "10 s: a slow fade to silence");
});

test("WARP: COMB rings at the tone pitch (a peak at the note's harmonics); RING adds new, inharmonic partials", () => {
  const amp = (x, f, a, b) => { let re = 0, im = 0; for (let i = a; i < b; i++) { const ph = 2 * Math.PI * f * i / SR; re += x[i] * Math.cos(ph); im += x[i] * Math.sin(ph); } return Math.hypot(re, im) / (b - a); };
  const p = Object.assign({}, pure, { tn_rise: 0, f_from: 1, f_to: 1, swell: 0, len: 0.35, width: 0 });
  const dry = eng(Object.assign({}, p, { comb: 0 })).on(57, 1, SR)[0], wet = eng(Object.assign({}, p, { comb: 1, cfb: 0.9 })).on(57, 1, SR)[0];
  const ratio = (x) => amp(x, 440, SR / 2, SR) / amp(x, 330, SR / 2, SR);   // A3 = 220 Hz: 440 is a harmonic, 330 is not
  assert.ok(ratio(wet) > ratio(dry) * 3, "comb peak " + ratio(dry).toFixed(2) + " -> " + ratio(wet).toFixed(2));
  const t = Object.assign({}, p, { nz_amt: 0, tn_amt: 1, tn_spr: 0 });
  const r0 = eng(t).on(57, 1, SR)[0], r1 = eng(Object.assign({}, t, { ring: 1 })).on(57, 1, SR)[0];
  // 220 x 2.5 = 550: the fundamental's sidebands at 330 and 770 Hz
  assert.ok(amp(r1, 770, SR / 2, SR) > amp(r0, 770, SR / 2, SR) * 5, "ring sidebands");
});

test("NORM: two sounds 20 dB apart come out much closer; the rise still grows", () => {
  const top = (p) => { const g = eng(Object.assign({ len: 0.35, crv: 0.5, verb: 0, rnd_amt: 0 }, p)); g.set("bpm", 120); g.run(2 * SR); const o = g.on(60, 1, 2 * SR); return [db(rms(o[0], 1.75 * SR, 2 * SR)), db(rms(o[0], 0.25 * SR, 0.5 * SR))]; };
  const quiet = { nz_amt: 0.3, air_amt: 0, f_to: 0.5 }, loud = { nz_amt: 1, air_amt: 0, f_to: 1 };
  const d0 = top(Object.assign({ sw_norm: 0 }, loud))[0] - top(Object.assign({ sw_norm: 0 }, quiet))[0];
  const [lt, lb] = top(Object.assign({ sw_norm: 1 }, loud)), d1 = lt - top(Object.assign({ sw_norm: 1 }, quiet))[0];
  assert.ok(d0 > 18 && d1 < d0 * 0.55, `apart ${d0.toFixed(1)} dB -> ${d1.toFixed(1)} dB`);
  assert.ok(lt > lb + 12, "still a rise: " + lb.toFixed(1) + " -> " + lt.toFixed(1));
});
