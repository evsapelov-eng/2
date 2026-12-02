// MOTIF — analysis of REAL tracks: reads .mid files (e.g. a bass / lead / stab line taken from a track with Live's
// stem separation + "Convert Bass / Melody to new MIDI track"), measures what the generator needs and prints a
// report + an archetype the generator can use (16 step weights, pitch degrees, note lengths, accents, cycle).
//
//   node tools/analyze.js <file.mid | folder> [--key A] [--scale minor] [--json out.json]
//
// Everything is measured on a 16th grid (the clip's own start = bar 1, beat 1). NOT the device.
"use strict";
const fs = require("fs"), path = require("path");
const M = require("../src/core.js");

// ---------- a small standard MIDI file reader: notes of all tracks, in beats ----------
function readMidi(buf) {
  let p = 0;
  const u32 = () => { const v = buf.readUInt32BE(p); p += 4; return v; }, u16 = () => { const v = buf.readUInt16BE(p); p += 2; return v; };
  if (buf.toString("ascii", 0, 4) !== "MThd") throw new Error("not a MIDI file");
  p = 4; const hl = u32(), fmt = u16(), ntr = u16(), div = u16(); p = 8 + hl;
  if (div & 0x8000) throw new Error("SMPTE time division is not supported");
  const notes = [], tempos = [];
  for (let t = 0; t < ntr; t++) {
    if (buf.toString("ascii", p, p + 4) !== "MTrk") throw new Error("bad track");
    p += 4; const len = u32(), end = p + len; let tick = 0, run = 0; const on = {};
    const vlq = () => { let v = 0, b; do { b = buf[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    while (p < end) {
      tick += vlq();
      let st = buf[p];
      if (st & 0x80) p++; else st = run;
      if (st === 0xff) { const ty = buf[p++], l = vlq(); if (ty === 0x51) tempos.push([tick, 60e6 / ((buf[p] << 16) | (buf[p + 1] << 8) | buf[p + 2])]); p += l; continue; }
      if (st === 0xf0 || st === 0xf7) { p += vlq(); continue; }
      run = st;
      const hi = st & 0xf0, d1 = buf[p++], d2 = hi === 0xc0 || hi === 0xd0 ? 0 : buf[p++];
      const k = (st & 15) * 128 + d1;
      if (hi === 0x90 && d2 > 0) (on[k] = on[k] || []).push([tick, d2]);
      else if (hi === 0x80 || (hi === 0x90 && d2 === 0)) { const s = (on[k] || []).shift(); if (s) notes.push({ pitch: d1, start: s[0] / div, dur: (tick - s[0]) / div, vel: s[1] }); }
    }
    p = end;
  }
  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return { notes, bpm: tempos.length ? tempos[0][1] : null, format: fmt };
}

const SCALE_KEYS = { minor: 0, major: 1, dorian: 2, phrygian: 3, phrygdom: 4, "phrygian-dominant": 4, harmminor: 5, "harmonic-minor": 5 };
// key + scale together: every (tonic, scale) pair is scored by how many of the notes (by length) fit the scale,
// plus how much the line rests on that tonic (long notes, the lowest notes, downbeats, the first and last note);
// a tie keeps the first scale of the list (minor before major: techno lines are mostly minor)
function keyScale(notes, forceKey, forceScale) {
  const pcW = new Array(12).fill(0);
  const lo = Math.min(...notes.map((n) => n.pitch));
  for (const n of notes) pcW[n.pitch % 12] += n.dur * (n.pitch - lo < 7 ? 1.5 : 1) * (Math.abs(n.start % 1) < 0.01 ? 1.3 : 1);
  const mx = Math.max(...pcW), first = notes[0].pitch % 12, last = notes[notes.length - 1].pitch % 12;
  const totalDur = notes.reduce((a, n) => a + n.dur, 0);
  let best = null;
  for (let t = 0; t < 12; t++) {
    if (forceKey !== undefined && t !== forceKey) continue;
    for (let s = 0; s < M.SCALES.length; s++) {
      if (forceScale !== undefined && s !== forceScale) continue;
      const set = new Set(M.SCALES[s].s.map((x) => (x + t) % 12));
      const fit = notes.reduce((a, n) => a + (set.has(n.pitch % 12) ? n.dur : 0), 0) / totalDur;
      const score = fit * 2 + 0.5 * pcW[t] / mx + (first === t ? 0.1 : 0) + (last === t ? 0.05 : 0);
      if (!best || score > best.score + 1e-9) best = { key: t, scale: s, fit, score };
    }
  }
  return best;
}

// a note's 16th step, aware of swing: inside each 8th (two 16ths) a note up to 0.6 step late is the even 16th
// (laid back), from there to 1.8 it is the odd 16th — straight (1.0) or swung (up to 1.5 = 75 %) — and later is the
// next even 16th. Returns [step, offset from the straight grid in steps].
function snap(beats) {
  const x = beats * 4, e = 2 * Math.floor(x / 2), f = x - e;
  if (f < 0.6) return [e, f];
  if (f < 1.8) return [e + 1, f - 1];
  return [e + 2, f - 2];
}
// the shortest repeating cycle (in 16ths) of the onset pattern: 3 .. 64 steps, at least 85 % agreement
function cycle(steps, total) {
  const on = new Array(total).fill(0); for (const s of steps) if (s < total) on[s] = 1;
  for (let L = 2; L <= Math.min(64, total / 2); L++) {
    let same = 0, n = 0;
    for (let i = 0; i + L < total; i++) { n++; if (on[i] === on[i + L]) same++; }
    if (n && same / n >= 0.85) return L;
  }
  return null;
}

function analyze(file, o = {}) {
  const midi = readMidi(fs.readFileSync(file)), notes = midi.notes;
  if (!notes.length) throw new Error("no notes");
  const total = Math.max(16, Math.ceil((Math.max(...notes.map((n) => n.start + n.dur)) * 4) / 16) * 16);   // whole bars, in 16ths
  const bars = total / 16;
  const ks = keyScale(notes, o.key, o.scale);
  // onsets on the 16th grid (and how far off the grid = swing / looseness)
  for (const n of notes) { const q = snap(n.start); n.step = q[0]; n.off = q[1]; }
  const onsets = [...new Set(notes.map((n) => n.step))].sort((a, b) => a - b);
  const offs = notes.filter((n) => n.step % 2 === 0).map((n) => n.off);
  const oddOff = notes.filter((n) => n.step % 2 === 1).map((n) => n.off);
  const hist = new Array(16).fill(0), velAt = Array.from({ length: 16 }, () => []);
  for (const s of onsets) hist[s % 16]++;
  for (const n of notes) velAt[n.step % 16].push(n.vel);
  const w = hist.map((h) => Math.round((h / bars) * 100) / 100);
  const chordy = notes.length / onsets.length;
  // pitch: scale degrees relative to the tonic, and the octave relative to the line's tonic register
  const sc = M.SCALES[ks.scale].s, degs = {};
  const rootPitch = (() => { const t = notes.filter((n) => (n.pitch - ks.key + 120) % 12 === 0); return t.length ? Math.min(...t.map((n) => n.pitch)) : notes[0].pitch; })();
  for (const n of notes) {
    const rel = n.pitch - rootPitch, pc = ((rel % 12) + 12) % 12, oct = Math.floor(rel / 12), d = sc.indexOf(pc);
    const k = d >= 0 ? "d" + d + (oct ? (oct > 0 ? "+" : "") + oct : "") : "chromatic " + pc;
    degs[k] = (degs[k] || 0) + 1;
  }
  const lens = notes.map((n) => Math.round(n.dur * 4 * 4) / 4);   // in 16ths, to a 1/64
  const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : 0; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const kickShare = onsets.filter((s) => s % 4 === 0).length / onsets.length;
  const vels = notes.map((n) => n.vel);
  return {
    file: path.basename(file), bpm: midi.bpm, bars, notes: notes.length, onsets: onsets.length,
    key: M.KEYS[ks.key], scale: M.SCALES[ks.scale].n, scaleFit: Math.round(ks.fit * 100),
    notesPerBar: Math.round((onsets.length / bars) * 10) / 10, chordNotes: Math.round(chordy * 10) / 10,
    onKick: Math.round(kickShare * 100), cycle: cycle(onsets, total),
    stepWeights: w,
    accents: velAt.map((v) => (v.length ? Math.round(mean(v)) : 0)),
    lengthMedian16: median(lens), lengthMean16: Math.round(mean(lens) * 100) / 100,
    legato: Math.round((notes.filter((n, i) => notes.some((m) => m !== n && m.start > n.start && m.start < n.start + n.dur - 1e-6)).length / notes.length) * 100),
    swingOdd16: Math.round(mean(oddOff) * 1000) / 1000, looseness: Math.round(Math.sqrt(mean(offs.map((x) => x * x))) * 1000) / 1000,
    velocity: { min: Math.min(...vels), max: Math.max(...vels), mean: Math.round(mean(vels)) },
    degrees: Object.fromEntries(Object.entries(degs).sort((a, b) => b[1] - a[1]))
  };
}

function report(r) {
  const grid = r.stepWeights.map((x, i) => (x >= 0.75 ? "X" : x >= 0.4 ? "x" : x > 0 ? "." : i % 4 === 0 ? "|" : " ")).join("");
  return [
    `== ${r.file}  (${r.bars} bars${r.bpm ? ", " + Math.round(r.bpm * 10) / 10 + " BPM" : ""})`,
    `key ${r.key} ${r.scale} (${r.scaleFit}% of the notes in it)   ${r.notesPerBar} onsets per bar   ${r.chordNotes > 1.4 ? "chords: " + r.chordNotes + " notes" : "single line"}`,
    `16ths  [${grid}]   X = in 75 %+ of the bars, x = 40 %+, . = sometimes, | = an empty kick step`,
    `on the kick step: ${r.onKick}% of the onsets   cycle: ${r.cycle ? r.cycle + " sixteenths" : "none (through-composed)"}`,
    `length: median ${r.lengthMedian16} sixteenths, mean ${r.lengthMean16}   legato overlaps ${r.legato}%   swing ${Math.round(50 + 50 * Math.max(0, r.swingOdd16))}% (50 = straight, 75 = max)   looseness ${r.looseness} step`,
    `velocity ${r.velocity.min}..${r.velocity.max} (mean ${r.velocity.mean})   per step: ${r.accents.join(" ")}`,
    `degrees (d0 = tonic, +1 = an octave up): ${Object.entries(r.degrees).map(([k, v]) => k + " " + v).join(", ")}`,
    `archetype: { n: "${r.file.replace(/\.mid$/i, "")}", w: [${r.stepWeights.map((x) => Math.round(x / Math.max(...r.stepWeights) * 100) / 100).join(", ")}] }`
  ].join("\n");
}

module.exports = { readMidi, analyze, report, keyScale, cycle, snap };
if (require.main === module) {
  const args = process.argv.slice(2), o = {};
  const ki = args.indexOf("--key"); if (ki >= 0) { o.key = M.KEYS.indexOf(args[ki + 1].toUpperCase()); args.splice(ki, 2); }
  const si = args.indexOf("--scale"); if (si >= 0) { o.scale = SCALE_KEYS[args[si + 1].toLowerCase()]; args.splice(si, 2); }
  const ji = args.indexOf("--json"); let jout = null; if (ji >= 0) { jout = args[ji + 1]; args.splice(ji, 2); }
  const files = [];
  for (const a of args) { if (fs.statSync(a).isDirectory()) for (const f of fs.readdirSync(a).sort()) { if (/\.midi?$/i.test(f)) files.push(path.join(a, f)); } else files.push(a); }
  if (!files.length) { console.log("usage: node tools/analyze.js <file.mid | folder> [--key A] [--scale minor] [--json out.json]"); process.exit(1); }
  const out = [];
  for (const f of files) { try { const r = analyze(f, o); out.push(r); console.log(report(r) + "\n"); } catch (e) { console.log("== " + path.basename(f) + ": " + e.message + "\n"); } }
  if (jout) fs.writeFileSync(jout, JSON.stringify(out, null, 1));
}
