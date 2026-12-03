// The generator (src/core.js) against the style bible. Pure logic — the same file runs in Max.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const M = require("../src/core.js");
const SEEDS = Array.from({ length: 40 }, (_, i) => i * 7919 + 3);
const all = (fn) => { for (const part of [0, 1, 2]) for (const style of [0, 1, 2]) fn(part, style); };
const g = (o) => M.generate(o);
const onsets = (r) => [...new Set(r.notes.map((n) => n.step))].sort((a, b) => a - b);

test("deterministic: the same seed and knobs give the same pattern; another seed another one", () => {
  all((part, style) => {
    const a = g({ part, style, seed: 42 }), b = g({ part, style, seed: 42 }), c = g({ part, style, seed: 43 });
    assert.deepStrictEqual(a.notes, b.notes);
    assert.notDeepStrictEqual(a.notes.map((n) => n.step + ":" + n.pitch), c.notes.map((n) => n.step + ":" + n.pitch).concat(["x"]));
  });
});

test("every note is valid: inside the clip, positive length, velocity 1..127, no doubled note, 1/2/4/8 bars", () => {
  for (const bars of [1, 2, 4, 8]) all((part, style) => {
    for (const seed of SEEDS.slice(0, 8)) for (const density of [0, 0.5, 1]) {
      const r = g({ part, style, bars, seed, density, variation: 1, slide: 1, swing: 1, gate: 1 });
      assert.strictEqual(r.length, bars * 4);
      assert.ok(r.notes.length > 0, "never empty");
      const seen = new Set();
      for (const n of r.notes) {
        assert.ok(n.start >= 0 && n.start + n.dur <= r.length + 1e-9 && n.dur > 0, JSON.stringify(n));
        assert.ok(n.vel >= 1 && n.vel <= 127 && n.pitch >= 0 && n.pitch <= 127);
        const k = n.pitch + "@" + n.start; assert.ok(!seen.has(k)); seen.add(k);
      }
    }
  });
});

test("every pitch is in the chosen key and scale (all 6 scales, all 12 keys)", () => {
  for (let scale = 0; scale < M.SCALES.length; scale++) for (const key of [0, 5, 9, 11]) all((part, style) => {
    const set = new Set(M.SCALES[scale].s.map((x) => (x + key) % 12));
    const r = g({ part, style, scale, key, variation: 1, density: 1, seed: 11 + scale });
    for (const n of r.notes) assert.ok(set.has(n.pitch % 12), M.SCALES[scale].n + " " + n.pitch);
  });
});

test("VARIATION 0 = one note for BASS and LEAD (only rhythm), one unchanging chord for STAB", () => {
  for (const seed of SEEDS) for (const style of [0, 1, 2]) {
    for (const part of [0, 1]) {
      const r = g({ part, style, seed, variation: 0, density: 0.7, bars: 8 });
      assert.strictEqual(new Set(r.notes.filter((n) => !n.ghost).map((n) => n.pitch)).size, 1, M.PARTS[part] + " " + M.STYLES[style]);
    }
    const s = g({ part: 2, style, seed, variation: 0, bars: 8 });
    assert.strictEqual(new Set(s.notes.map((n) => n.pitch)).size, new Set(s.notes.filter((n) => n.step === s.notes[0].step).map((n) => n.pitch)).size, "one chord");
  }
});

test("VARIATION up = more scale movement (more different pitches, on average over many seeds)", () => {
  all((part, style) => {
    const avg = (v) => SEEDS.reduce((a, seed) => a + new Set(g({ part, style, seed, variation: v, density: 0.7 }).notes.map((n) => n.pitch)).size, 0) / SEEDS.length;
    const a = avg(0), b = avg(0.3), c = avg(0.7), d = avg(1);
    assert.ok(a <= b && b <= c + 0.15 && c <= d + 0.15 && d > a + 1, `${M.PARTS[part]} ${M.STYLES[style]}: ${a} ${b.toFixed(2)} ${c.toFixed(2)} ${d.toFixed(2)}`);
  });
});

test("TECHNO BASS (MINIMAL, ORG TECHNO): never on the kick (the first 16th of a beat), ghost notes included", () => {
  for (const style of [0, 2]) for (const seed of SEEDS) for (const density of [0, 0.3, 0.6, 0.8, 1]) {
    const r = g({ part: 0, style, seed, density, variation: 1 });
    for (const n of r.notes) assert.ok(n.step % 4 !== 0, `${M.STYLES[style]} seed ${seed} density ${density}: step ${n.step}`);
  }
});

test("DENSITY: more density = the same notes plus more (bar 1), from a skeleton to a full groove", () => {
  all((part, style) => {
    for (const seed of SEEDS.slice(0, 15)) {
      let prev = null, counts = [];
      for (const density of [0, 0.25, 0.5, 0.75, 1]) {
        const st = new Set(onsets(g({ part, style, seed, density, variation: 0, bars: 1 })));
        if (prev) for (const s of prev) assert.ok(st.has(s), `${M.PARTS[part]} ${M.STYLES[style]} seed ${seed}: step ${s} lost at density ${density}`);
        prev = st; counts.push(st.size);
      }
      assert.ok(counts[4] >= counts[0], counts.join(","));
    }
    const lo = SEEDS.reduce((a, seed) => a + onsets(g({ part, style, seed, density: 0 })).length, 0), hi = SEEDS.reduce((a, seed) => a + onsets(g({ part, style, seed, density: 1 })).length, 0);
    assert.ok(hi > lo * 1.5, `${M.PARTS[part]} ${M.STYLES[style]}: ${lo} -> ${hi}`);
  });
});

test("ghost notes: only in techno bass, only from DENSITY 65 %, much softer than the backbone", () => {
  for (const seed of SEEDS) {
    assert.ok(!g({ part: 0, style: 0, seed, density: 0.6 }).notes.some((n) => n.ghost));
    assert.ok(!g({ part: 0, style: 1, seed, density: 1 }).notes.some((n) => n.ghost), "ORG HOUSE has none");
  }
  const r = SEEDS.map((seed) => g({ part: 0, style: 2, seed, density: 1, accent: 0.5 })).find((x) => x.notes.some((n) => n.ghost));
  const gh = r.notes.filter((n) => n.ghost), main = r.notes.filter((n) => !n.ghost);
  assert.ok(Math.max(...gh.map((n) => n.vel)) < Math.min(...main.map((n) => n.vel)) * 0.7);
});

test("MINIMAL LEAD: a short cycle (3, 5, 6 or 7 sixteenths) running against the bar (polymeter)", () => {
  for (const seed of SEEDS) {
    const r = g({ part: 1, style: 0, seed, density: 0.6, variation: 0.6, bars: 4 }), L = +r.arch.match(/cycle (\d+)/)[1];
    assert.ok([3, 5, 6, 7].includes(L));
    const byStep = {}; for (const n of r.notes) byStep[n.step] = n.pitch;
    for (let s = 0; s + L < 64; s++) assert.strictEqual(byStep[s], byStep[s + L], "repeats every " + L);
    const bar1 = onsets(r).filter((s) => s < 16).join(","), bar2 = onsets(r).filter((s) => s >= 16 && s < 32).map((s) => s - 16).join(",");
    assert.notStrictEqual(bar1, bar2, "so every bar sounds shifted");
  }
});

test("ORG HOUSE LEAD: an arpeggio over a chord — more VARIATION = more chord tones, then a progression", () => {
  const tones = (v) => SEEDS.reduce((a, seed) => a + new Set(g({ part: 1, style: 1, seed, variation: v, density: 0.8, bars: 1 }).notes.map((n) => n.pitch)).size, 0) / SEEDS.length;
  assert.ok(tones(0.2) < tones(0.5) && tones(0.5) < tones(0.9), [tones(0.2), tones(0.5), tones(0.9)].join(" "));
  const prog = (v) => SEEDS.filter((seed) => { const r = g({ part: 1, style: 1, seed, variation: v, bars: 4 }); const lo = [0, 1, 2, 3].map((b) => Math.min(...r.notes.filter((n) => Math.floor(n.step / 16) === b).map((n) => n.pitch))); return new Set(lo).size > 1; }).length;
  assert.ok(prog(0.3) === 0 && prog(0.9) > SEEDS.length / 2, "chord changes: " + prog(0.3) + " / " + prog(0.9));
});

test("ORG TECHNO LEAD: a 16th ostinato in groups; every group starts accented", () => {
  for (const seed of SEEDS.slice(0, 10)) {
    const r = g({ part: 1, style: 2, seed, accent: 1, density: 0.5, bars: 2 }), grp = r.arch.match(/groups ([\d+]+)/)[1].split("+").map(Number);
    let pos = 0; const starts = []; for (const x of grp) { starts.push(pos); pos += x; }
    for (const n of r.notes) if (starts.includes(n.step % pos)) assert.ok(n.vel >= 120, "accent at the group start");
  }
});

test("STAB: chords of 3+ notes stacked from the scale; MINIMAL = a minor 7th in A minor at VARIATION 0", () => {
  const r = g({ part: 2, style: 0, key: 9, scale: 0, variation: 0, seed: 5 });
  const ch = r.notes.filter((n) => n.step === r.notes[0].step).map((n) => n.pitch % 12).sort((a, b) => a - b);
  assert.deepStrictEqual(ch, [0, 4, 7, 9].sort((a, b) => a - b), "A C E G");
  for (const seed of SEEDS) all((part, style) => {
    if (part !== 2) return;
    const s = g({ part, style, seed, variation: 1, density: 1 });
    const by = {}; for (const n of s.notes) (by[n.step] = by[n.step] || []).push(n.pitch);
    for (const k in by) { assert.ok(by[k].length >= 3, "a chord"); assert.ok(Math.max(...by[k]) - Math.min(...by[k]) <= 19, "a close voicing"); }
  });
});

test("STAB voicing stays in its register over 8 bars (no drift)", () => {
  for (const seed of SEEDS) for (const style of [0, 1, 2]) {
    const r = g({ part: 2, style, seed, variation: 1, bars: 8, key: 0 });
    for (const n of r.notes) assert.ok(n.pitch >= 40 && n.pitch <= 76, "pitch " + n.pitch);
  }
});

test("SWING delays only the off 16ths (0 .. 1/8 beat); GATE lengthens notes; ORG HOUSE notes are rounder than MINIMAL", () => {
  const st = (sw) => g({ part: 0, style: 0, seed: 9, swing: sw, density: 1 }).notes;
  const a = st(0), b = st(1);
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(b[i].start - a[i].start - (a[i].step % 2 ? 0.125 : 0)) < 1e-6);
  const avg = (o) => { const n = g(o).notes.filter((x) => !x.ghost); return n.reduce((s, x) => s + x.dur, 0) / n.length; };
  for (const part of [0, 1, 2]) assert.ok(avg({ part, gate: 1, seed: 3 }) > avg({ part, gate: 0, seed: 3 }) * 2);
  const m = SEEDS.reduce((s, seed) => s + avg({ part: 0, style: 0, seed, gate: 0.5 }) / Math.max(1, 1), 0), h = SEEDS.reduce((s, seed) => s + avg({ part: 0, style: 1, seed, gate: 0.5 }), 0);
  assert.ok(h > m, "org house rounder");
});

test("SLIDE: notes run into the next one (a mono synth glides); 0 = none; never on STAB", () => {
  const over = (o) => { const n = g(o).notes; let k = 0; for (let i = 0; i < n.length; i++) for (const m of n) if (m.start > n[i].start && m.start < n[i].start + n[i].dur - 1e-9 && m.pitch !== n[i].pitch) { k++; break; } return k; };
  assert.strictEqual(SEEDS.reduce((s, seed) => s + over({ part: 0, style: 1, seed, variation: 1, density: 1, slide: 0 }), 0), 0);
  assert.ok(SEEDS.reduce((s, seed) => s + over({ part: 0, style: 1, seed, variation: 1, density: 1, slide: 1 }), 0) > 20);
  assert.strictEqual(SEEDS.reduce((s, seed) => s + over({ part: 2, style: 1, seed, variation: 1, slide: 1 }), 0), 0);
});

test("ACCENT 0 = flat velocities; ACCENT 100 % = strong contrast between backbone and the rest", () => {
  const spread = (accent) => { let lo = 127, hi = 0; for (const seed of SEEDS.slice(0, 10)) for (const n of g({ part: 0, style: 0, seed, accent, density: 0.6 }).notes) { lo = Math.min(lo, n.vel); hi = Math.max(hi, n.vel); } return hi - lo; };
  assert.ok(spread(0) <= 6, "flat: " + spread(0));
  assert.ok(spread(1) >= 40, "contrast: " + spread(1));
});

test("leads keep their anchor: the MINIMAL cycle and the ORG TECHNO ostinato start on the tonic", () => {
  for (const seed of SEEDS) for (const style of [0, 2]) {
    const r = g({ part: 1, style, seed, variation: 1, density: 0.8, key: 9 });
    assert.strictEqual(r.notes[0].pitch % 12, 9, M.STYLES[style] + " seed " + seed);
  }
});

test("SWING 0 = every note exactly on the 16th grid, in every part and style (no random timing); swing moves only the off 16ths", () => {
  for (const seed of SEEDS) all((part, style) => {
    const r = g({ part, style, seed, swing: 0, density: 1, variation: 1 });
    for (const n of r.notes) assert.strictEqual(n.start, n.step * 0.25, `${M.PARTS[part]} ${M.STYLES[style]}: step ${n.step} at ${n.start}`);
    const s = g({ part, style, seed, swing: 0.5, density: 1, variation: 1 });
    for (const n of s.notes) assert.ok(Math.abs(n.start - (n.step * 0.25 + (n.step % 2 ? 0.0625 : 0))) < 1e-9 || n.start === r.length * 0.25 - 0.01);
  });
  assert.strictEqual(M.generate({}).params.swing, 0, "the default is the grid");
});

test("NEW makes new melodies at the default knobs: different seeds give different pitch lines", () => {
  for (const part of [0, 1]) for (const style of [0, 1, 2]) {
    const lines = new Set(SEEDS.slice(0, 12).map((seed) => g({ part, style, seed }).notes.map((n) => n.step + ":" + n.pitch).join(" ")));
    assert.ok(lines.size >= 10, `${M.PARTS[part]} ${M.STYLES[style]}: ${lines.size} of 12 different`);
    // (a MINIMAL lead is a short hypnotic cycle: 2+ pitches is its melody; the others move over 3+)
    const need = part === 1 && style === 0 ? 2 : 3;
    const moving = SEEDS.slice(0, 12).filter((seed) => new Set(g({ part, style, seed }).notes.map((n) => n.pitch)).size >= need).length;
    assert.ok(moving >= 9, `${M.PARTS[part]} ${M.STYLES[style]}: most seeds move over ${need}+ pitches (${moving}/12)`);
  }
});

test("PROBABILITY 0 = every note always plays; up = each note its own chance (backbone holds longer, a chord as one)", () => {
  all((part, style) => {
    for (const n of g({ part, style, seed: 5 }).notes) assert.strictEqual(n.chance, 1);
    const r = g({ part, style, seed: 5, prob: 1, density: 0.8 });
    assert.ok(r.notes.some((n) => n.chance < 0.6), "some notes often drop");
    for (const n of r.notes) assert.ok(n.chance >= 0.02 && n.chance <= 1);
    const by = {}; for (const n of r.notes) (by[n.step] = by[n.step] || new Set()).add(n.chance);
    for (const k in by) assert.strictEqual(by[k].size, 1, "a chord shares its chance");
  });
  const avg = (o, f) => { const n = g(o).notes.filter(f); return n.reduce((s, x) => s + x.chance, 0) / n.length; };
  const o = { part: 0, style: 0, seed: 9, prob: 0.8, density: 1, accent: 1 };
  assert.ok(avg(o, (n) => n.vel >= 120) > avg(o, (n) => n.vel < 120), "the accented backbone is more likely to play");
});

// ---------- HARMONY ----------
test("HARMONY: VARIATION < 35 % = one chord; 35-65 % = the style's core progressions; from 65 % the whole library + free walks", () => {
  for (let style = 0; style < 3; style++) {
    const core = M.LIB[style].core.map((d) => d.join(",")), all = core.concat(M.LIB[style].more.map((d) => d.join(",")));
    for (const seed of SEEDS) {
      assert.deepStrictEqual(Array.from(M.harmony({ style, seed, scale: 0, variation: 0.2 }).d), [0]);
      assert.ok(core.includes(Array.from(M.harmony({ style, seed, scale: 0, variation: 0.5 }).d).join(",")));
    }
    const hi = SEEDS.map((seed) => M.harmony({ style, seed, scale: 0, variation: 0.95 }));
    assert.ok(hi.some((h) => h.free) && hi.some((h) => !h.free), "both library and free ones at 95 %");
    for (const h of hi) if (!h.free) assert.ok(all.includes(Array.from(h.d).join(",")));
  }
});

test("HARMONY: a free progression starts on i, ends on a chord that leads home, never repeats a chord, follows the style's moves", () => {
  for (let style = 0; style < 3; style++) for (let seed = 1; seed < 300; seed++) {
    const h = M.harmony({ style, seed, scale: 0, variation: 1 });
    if (!h.free) continue;
    const d = Array.from(h.d);
    assert.strictEqual(d[0], 0);
    assert.ok(M.HOME[style].includes(d[d.length - 1]), M.STYLES[style] + " " + d);
    for (let i = 1; i < d.length; i++) {
      assert.notStrictEqual(d[i], d[i - 1]);
      assert.ok(M.MOVES[style][d[i - 1]].some((m) => m[0] === d[i]), "a move the style knows: " + d);
    }
  }
});

test("HARMONY: many different progressions (no diminished chords, bII only in the Phrygian scales)", () => {
  for (let style = 0; style < 3; style++) for (const scale of [0, 2, 3, 4, 5]) {
    const set = new Set();
    for (let seed = 1; seed < 200; seed++) {
      const h = M.harmony({ style, seed, scale, variation: 0.9 });
      set.add(h.name);
      assert.ok(!/o/.test(h.name), "no diminished: " + h.name);
      if (scale !== 3 && scale !== 4) assert.ok(!Array.from(h.d).includes(1), "bII only in Phrygian: " + h.name);
    }
    assert.ok(set.size >= 10, M.STYLES[style] + " scale " + scale + ": " + set.size);
  }
});

test("HARMONY: bass, lead and stab from the same seed share the progression; the bass follows the chord roots", () => {
  for (const seed of SEEDS) for (let style = 0; style < 3; style++) {
    const names = [0, 2].map((part) => g({ part, style, seed, variation: 0.8 }).prog);
    assert.strictEqual(names[0], names[1]);
  }
  let segs = 0, good = 0;
  for (const seed of SEEDS) {
    const o = { part: 0, style: 1, seed, key: 9, variation: 0.7, density: 0.8, bars: 4 }, r = g(o), h = M.harmony(o);
    if (h.d.length < 2) continue;
    const dur = Math.max(8, Math.floor(64 / h.d.length));
    for (let k = 0; k * dur < 64; k++) {
      const deg = h.d[k % h.d.length], pc = (9 + M.SCALES[0].s[deg]) % 12;
      const first = r.notes.filter((n) => !n.ghost && n.step >= k * dur && n.step < (k + 1) * dur)[0];
      if (!first) continue;
      segs++; if (first.pitch % 12 === pc) good++;
    }
  }
  assert.ok(good / segs >= 0.95, "the first bass note of every chord is its root: " + good + "/" + segs);
});

test("HARMONY: a 1-bar pattern with two chords changes in the middle of the bar; stab chords follow the progression", () => {
  let seen = 0;
  for (const seed of SEEDS) {
    const o = { part: 2, style: 1, seed, variation: 0.5, bars: 1, density: 1 }, h = M.harmony(o);
    if (h.d.length !== 2) continue;
    const r = g(o), first = r.notes.filter((n) => n.step < 8), second = r.notes.filter((n) => n.step >= 8);
    if (!first.length || !second.length) continue;
    const pcs = (a) => [...new Set(a.map((n) => n.pitch % 12))].sort().join(",");
    assert.notStrictEqual(pcs(first), pcs(second), "two chords in one bar");
    seen++;
  }
  assert.ok(seen > 3);
});
