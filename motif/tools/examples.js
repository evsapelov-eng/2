// Example patterns as standard MIDI files (drag them into Live) + a rough audio sketch over a 4/4 kick and an offbeat
// hat, so the groove can be judged before the device is opened. The sketch synth is crude on purpose. NOT the device.
"use strict";
const fs = require("fs"), path = require("path");
const M = require("../src/core.js");
const OUT = path.join(__dirname, "..", "examples");
function vlq(n) { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; }
function smf(notes, bpm, name) {
  const T = 480, ev = [];
  for (const n of notes) { ev.push([Math.round(n.start * T), 0x90, n.pitch, n.vel]); ev.push([Math.round((n.start + n.dur) * T), 0x80, n.pitch, 0]); }
  ev.sort((a, b) => a[0] - b[0] || (a[1] === 0x80 ? -1 : 1));
  const tr = [0, 0xff, 0x03, name.length, ...Buffer.from(name, "ascii"), 0, 0xff, 0x51, 3, ...[16, 8, 0].map((s) => (Math.round(60e6 / bpm) >> s) & 255)];
  let t = 0; for (const e of ev) { tr.push(...vlq(e[0] - t), e[1], e[2], e[3]); t = e[0]; }
  tr.push(0, 0xff, 0x2f, 0);
  const hd = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, T >> 8, T & 255]);
  const len = Buffer.alloc(4); len.writeUInt32BE(tr.length);
  return Buffer.concat([hd, Buffer.from("MTrk"), len, Buffer.from(tr)]);
}
const SR = 44100;
function sketch(r, bpm, part, loops) {
  const beat = 60 / bpm, n = Math.round(r.length * beat * loops * SR), L = new Float64Array(n);
  for (let lp = 0; lp < loops; lp++) for (let b = 0; b < r.length; b++) {   // kick on every beat, hat on the offbeat
    const t0 = Math.round(((lp * r.length + b) * beat) * SR);
    for (let i = 0; i < SR * 0.25 && t0 + i < n; i++) { const t = i / SR; L[t0 + i] += 0.7 * Math.sin(2 * Math.PI * (50 * t + 90 * 0.03 * (1 - Math.exp(-t / 0.03)))) * Math.exp(-t / 0.12); }
    const h0 = t0 + Math.round(beat / 2 * SR);
    for (let i = 0; i < SR * 0.04 && h0 + i < n; i++) L[h0 + i] += 0.08 * (Math.random() * 2 - 1) * Math.exp(-i / SR / 0.012);
  }
  for (let lp = 0; lp < loops; lp++) for (const x of r.notes) {
    const t0 = Math.round(((lp * r.length + x.start) * beat) * SR), d = x.dur * beat, f = 440 * Math.pow(2, (x.pitch - 69) / 12), a = x.vel / 127;
    let ph = 0, lpf = 0;
    const len = Math.round((d + (part === 0 ? 0.02 : 0.15)) * SR);
    for (let i = 0; i < len && t0 + i < n; i++) {
      const t = i / SR, env = (t < d ? 1 : Math.exp(-(t - d) / 0.03)) * Math.min(1, t / 0.003) * (part === 0 ? 1 : Math.exp(-t / (part === 1 ? 0.18 : 0.25)));
      ph = (ph + f / SR) % 1;
      const saw = 2 * ph - 1, cut = part === 0 ? 0.08 + 0.25 * a * Math.exp(-t / 0.08) : 0.25 + 0.3 * Math.exp(-t / 0.05);
      lpf += (saw - lpf) * cut;
      L[t0 + i] += (part === 0 ? 0.45 : part === 1 ? 0.18 : 0.09) * a * env * lpf;
    }
  }
  let pk = 0; for (const v of L) pk = Math.max(pk, Math.abs(v)); for (let i = 0; i < n; i++) L[i] *= 0.9 / pk;
  return L;
}
function wav(file, L) {
  const n = L.length, b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(file, b);
}
if (require.main === module) {
  fs.mkdirSync(OUT, { recursive: true });
  const BPM = [126, 120, 125], all = [];
  const SET = [   // part, style, scale, variation, density, seed, label
    [0, 0, 0, 0, 0.5, 11, "one-note"], [0, 0, 0, 0.45, 0.7, 12, "moving"],
    [0, 1, 4, 0.2, 0.5, 21, "phrygdom-low"], [0, 1, 4, 0.6, 0.6, 22, "phrygdom-melodic"],
    [0, 2, 3, 0.15, 0.6, 31, "phrygian-rolling"], [0, 2, 0, 0.5, 0.85, 32, "driving"],
    [1, 0, 0, 0.5, 0.5, 41, "cycle"], [1, 1, 4, 0.7, 0.7, 51, "arp"], [1, 2, 0, 0.55, 0.6, 61, "ostinato"],
    [2, 0, 0, 0.2, 0.3, 71, "dub"], [2, 1, 0, 0.7, 0.5, 81, "plucked"], [2, 2, 3, 0.3, 0.5, 91, "perc"]
  ];
  for (const [part, style, scale, variation, density, seed, label] of SET) {
    const r = M.generate({ part, style, scale, key: 9, variation, density, seed, bars: 4, swing: style === 0 ? 0.35 : 0.2, gate: 0.5, accent: 0.6, slide: part === 0 && style === 1 ? 0.3 : 0 });
    const name = `${M.PARTS[part]}_${M.STYLES[style].replace(" ", "")}_${label}`.toLowerCase();
    fs.writeFileSync(path.join(OUT, name + ".mid"), smf(r.notes, BPM[style], name));
    all.push(sketch(r, BPM[style], part, 2), new Float64Array(Math.round(0.6 * SR)));
    console.log(name.padEnd(36), r.arch.padEnd(16), r.notes.length + " notes");
  }
  const tot = all.reduce((s, x) => s + x.length, 0), cat = new Float64Array(tot); let k = 0; for (const x of all) { cat.set(x, k); k += x.length; }
  wav(path.join(OUT, "sketch.wav"), cat);
}
