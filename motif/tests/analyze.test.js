// The real-track analyser (tools/analyze.js) on files the generator writes: it must read back what we know is there.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), os = require("os");
const A = require("../tools/analyze.js");
const M = require("../src/core.js");
function smf(notes, bpm) {   // a minimal format-0 file
  const T = 480, ev = [], vlq = (n) => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
  for (const n of notes) { ev.push([Math.round(n.start * T), 0x90, n.pitch, n.vel]); ev.push([Math.round((n.start + n.dur) * T), 0x80, n.pitch, 0]); }
  ev.sort((a, b) => a[0] - b[0] || (a[1] === 0x80 ? -1 : 1));
  const tr = [0, 0xff, 0x51, 3, ...[16, 8, 0].map((s) => (Math.round(60e6 / bpm) >> s) & 255)]; let t = 0;
  for (const e of ev) { tr.push(...vlq(e[0] - t), e[1], e[2], e[3]); t = e[0]; }
  tr.push(0, 0xff, 0x2f, 0);
  const len = Buffer.alloc(4); len.writeUInt32BE(tr.length);
  return Buffer.concat([Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 1, 0xe0]), Buffer.from("MTrk"), len, Buffer.from(tr)]);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "motif-"));
function file(o, bpm = 126) { const r = M.generate(o), f = path.join(tmp, "t" + Math.random().toString(36).slice(2) + ".mid"); fs.writeFileSync(f, smf(r.notes, bpm)); return { r, a: A.analyze(f) }; }

test("reads back tempo, bars, key and scale, onsets per bar", () => {
  const { r, a } = file({ part: 0, style: 0, key: 9, scale: 0, variation: 0.5, density: 0.6, seed: 4, swing: 0 }, 128);
  assert.strictEqual(Math.round(a.bpm), 128);
  assert.strictEqual(a.bars, 4);
  assert.strictEqual(a.key, "A"); assert.strictEqual(a.scale, "MINOR");
  assert.strictEqual(a.onsets, new Set(r.notes.map((n) => n.step)).size);
});

test("techno bass reads 0 % on the kick steps; the step weights show where the line lives", () => {
  const { a } = file({ part: 0, style: 2, seed: 8, density: 0.8, swing: 0 });
  assert.strictEqual(a.onKick, 0);
  for (const s of [0, 4, 8, 12]) assert.strictEqual(a.stepWeights[s], 0);
});

test("finds the cycle of a MINIMAL lead (polymeter) and the chords of a stab", () => {
  const { r, a } = file({ part: 1, style: 0, seed: 12, density: 0.5, swing: 0 });
  assert.strictEqual(a.cycle, +r.arch.match(/cycle (\d+)/)[1]);
  const s = file({ part: 2, style: 0, seed: 3, swing: 0 }).a;
  assert.ok(s.chordNotes >= 3.5, "4-note chords: " + s.chordNotes);
});

test("measures swing on the odd 16ths and legato overlaps", () => {
  const { a } = file({ part: 0, style: 0, seed: 21, density: 1, swing: 1 });
  assert.ok(Math.abs(a.swingOdd16 - 0.5) < 0.02, "1/8 beat = half a 16th: " + a.swingOdd16);
  const l = file({ part: 0, style: 1, seed: 22, density: 1, variation: 1, slide: 1, swing: 0 }).a;
  assert.ok(l.legato > 5, "legato " + l.legato);
});
