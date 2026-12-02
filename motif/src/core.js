// MOTIF — pattern generator core (ES5: it runs inside Max's [jsui] and in node for the tests).
// MOTIF.generate(opts) -> { notes: [{ pitch, start, dur, vel, step, ghost }], length (beats), bars, name, ... }
// Everything is deterministic for a given seed + knobs: moving a knob changes the pattern step by step
// (more density = the same notes + more; more variation = the same rhythm, more pitches), a new seed = a new pattern.
//
// THE STYLE BIBLE (sources and reasoning: docs/STYLE_RESEARCH.md)
//  techno bass (MINIMAL, ORG TECHNO): the first 16th of every beat is the kick's — the bass never sits on it;
//    offbeat 8ths and rolling 16ths between kicks; ghost notes much softer; an octave flick at the end of a bar;
//    short notes. MINIMAL: few elements, repetition, micro-changes at phrase ends, skeletal syncopation.
//  ORG HOUSE (115-122 BPM): rounder, longer notes, syncopated groove that may touch the downbeat, more melodic
//    (5th, b7, b3, octave), Phrygian dominant / Phrygian colours, arpeggiated plucks, 2-bar call and answer.
//  leads: MINIMAL = short motifs in odd cycles (3, 5, 6, 7 sixteenths) running against the 4/4 grid (polymeter);
//    ORG HOUSE = arpeggios over a chord, call and answer; ORG TECHNO = hypnotic 16th ostinato in groups (3+3+2 ...).
//  stabs: MINIMAL = dub-style minor 7th chord, one or two short offbeat hits (or a 3/16 - 5/16 cycle);
//    ORG HOUSE = plucked 7th / 9th chords on offbeats and syncopations; ORG TECHNO = short percussive 5ths / sus.
// VARIATION 0 = one note (bass, lead) / one chord (stab), only rhythm; higher = more scale movement.
var MOTIF = (function () {
  "use strict";
  var PARTS = ["BASS", "LEAD", "STAB"];
  var STYLES = ["MINIMAL", "ORG HOUSE", "ORG TECHNO"];
  var STYLE_BPM = ["124-130", "115-122", "122-128"];
  var SCALES = [
    { n: "MINOR", s: [0, 2, 3, 5, 7, 8, 10] },
    { n: "MAJOR", s: [0, 2, 4, 5, 7, 9, 11] },
    { n: "DORIAN", s: [0, 2, 3, 5, 7, 9, 10] },
    { n: "PHRYGIAN", s: [0, 1, 3, 5, 7, 8, 10] },
    { n: "PHRYG DOM", s: [0, 1, 4, 5, 7, 8, 10] },
    { n: "HARM MINOR", s: [0, 2, 3, 5, 7, 8, 11] }
  ];
  var KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var BARS = [1, 2, 4, 8];

  // ---------- a stable hash: the same numbers in Max and in node (32-bit integer maths, ES5) ----------
  function mul32(a, b) { return ((((a >>> 16) * b) & 0xffff) * 65536 + (a & 0xffff) * b) >>> 0; }
  function mix(h) { h = (h ^ (h >>> 16)) >>> 0; h = mul32(h, 0x85ebca6b); h = (h ^ (h >>> 13)) >>> 0; h = mul32(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; }
  // R(seed, salt, a, b) -> 0..1, stable
  // MUTATE: with a mutation number, about a fifth of the small decisions (which steps, which pitch, accents) are
  // drawn from another stream — a pattern close to this one, not a new one. The big choices (the groove archetype,
  // the cycle, the arp order: pick()) stay. 0 = the pattern of the seed itself.
  var MUT = 0;
  function R(seed, salt, a, b) {
    if (MUT > 0 && Rraw(seed ^ 0x5bd1e995, salt + 1000 * MUT, a, b) < 0.2) seed = (seed + MUT * 104729) >>> 0;
    return Rraw(seed, salt, a, b);
  }
  function Rraw(seed, salt, a, b) {
    var h = mix((seed >>> 0) ^ 0x9e3779b9);
    h = mix(h ^ mul32((salt | 0) + 1, 0x27d4eb2f));
    h = mix(h ^ mul32(((a | 0) + 7) >>> 0, 0x165667b1));
    h = mix(h ^ mul32(((b | 0) + 13) >>> 0, 0xd3a2646c));
    return h / 4294967296;
  }
  function pick(seed, salt, n) { return Math.floor(Rraw(seed, salt, 0, 0) * n) % n; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

  // ---------- rhythm archetypes: weights for the 16 sixteenths of a bar (0 = beat 1, 4 = beat 2 ...) ----------
  // weight 1 = the backbone (accented), less = filled in as DENSITY grows. Kick steps: 0, 4, 8, 12.
  function W(list) { var w = [], i; for (i = 0; i < 16; i++) w.push(0); for (i = 0; i < list.length; i += 2) w[list[i]] = list[i + 1]; return w; }
  var ARCH = {
    BASS: [
      [ // MINIMAL
        { n: "offbeat", w: W([2, 1, 6, 1, 10, 1, 14, 1, 15, 0.45, 3, 0.35, 11, 0.35, 7, 0.3, 13, 0.2, 9, 0.15, 5, 0.12]) },
        { n: "skeletal", w: W([3, 1, 10, 1, 6, 0.7, 15, 0.75, 13, 0.55, 7, 0.3, 11, 0.25, 1, 0.2, 14, 0.15]) },
        { n: "bounce", w: W([2, 1, 3, 0.7, 10, 1, 11, 0.7, 14, 0.55, 7, 0.35, 6, 0.3, 15, 0.3]) },
        { n: "rolling", w: W([2, 1, 6, 1, 10, 1, 14, 1, 1, 0.6, 3, 0.65, 5, 0.55, 7, 0.65, 9, 0.6, 11, 0.65, 13, 0.55, 15, 0.7]) }
      ],
      [ // ORG HOUSE
        { n: "offbeat long", w: W([2, 1, 6, 0.9, 10, 1, 14, 0.9, 15, 0.35, 7, 0.3, 11, 0.2]) },
        { n: "syncopated", w: W([0, 0.35, 3, 0.65, 6, 1, 10, 1, 13, 0.6, 14, 0.5, 8, 0.25, 15, 0.3]) },
        { n: "call-answer", w: W([2, 1, 6, 0.6, 10, 1, 11, 0.6, 13, 0.7, 14, 0.8, 15, 0.5, 7, 0.25]) },
        { n: "anticipation", w: W([0, 0.5, 7, 1, 10, 0.9, 14, 0.8, 3, 0.45, 15, 0.6, 11, 0.3]) }
      ],
      [ // ORG TECHNO
        { n: "rolling 3/16", w: W([1, 0.75, 2, 1, 3, 0.85, 5, 0.75, 6, 1, 7, 0.85, 9, 0.75, 10, 1, 11, 0.85, 13, 0.75, 14, 1, 15, 0.85]) },
        { n: "offbeat+pickup", w: W([2, 1, 6, 1, 10, 1, 14, 1, 15, 0.7, 7, 0.4, 3, 0.35, 11, 0.4]) },
        { n: "gallop", w: W([2, 1, 3, 0.9, 6, 1, 7, 0.9, 10, 1, 11, 0.9, 14, 1, 15, 0.9, 1, 0.3, 9, 0.3]) }
      ]
    ],
    STAB: [
      [ // MINIMAL (dub): one or two short offbeat chords
        { n: "dub offbeat", w: W([2, 1, 10, 0.75, 13, 0.45, 6, 0.35, 15, 0.3]) },
        { n: "dub late", w: W([3, 1, 11, 0.6, 14, 0.45, 7, 0.3]) },
        { n: "cycle", cycle: true }
      ],
      [ // ORG HOUSE: plucked chords on offbeats and syncopations
        { n: "offbeats", w: W([2, 1, 6, 0.8, 10, 1, 14, 0.8, 7, 0.35, 15, 0.4]) },
        { n: "push", w: W([3, 1, 6, 0.7, 10, 0.85, 13, 0.6, 15, 0.45, 0, 0.3]) },
        { n: "charleston", w: W([0, 1, 6, 1, 10, 0.6, 14, 0.5, 12, 0.3]) }
      ],
      [ // ORG TECHNO: short percussive hits
        { n: "perc", w: W([3, 1, 6, 0.8, 11, 1, 14, 0.7, 9, 0.35, 15, 0.3]) },
        { n: "cycle", cycle: true },
        { n: "offbeat", w: W([2, 1, 10, 1, 6, 0.6, 14, 0.6, 15, 0.3]) }
      ]
    ],
    LEADARP: [ // ORG HOUSE arpeggio rhythms
      { n: "16ths", w: W([0, 0.9, 1, 0.5, 2, 1, 3, 0.6, 4, 0.8, 5, 0.5, 6, 1, 7, 0.6, 8, 0.85, 9, 0.5, 10, 1, 11, 0.6, 12, 0.8, 13, 0.5, 14, 1, 15, 0.65]) },
      { n: "dotted 3/16", w: W([0, 1, 3, 1, 6, 1, 9, 1, 12, 1, 15, 0.8, 2, 0.4, 10, 0.4, 13, 0.35, 7, 0.3]) },
      { n: "8ths+pickups", w: W([0, 1, 2, 0.95, 4, 0.8, 6, 0.95, 8, 0.85, 10, 0.95, 12, 0.8, 14, 0.95, 15, 0.45, 7, 0.4, 11, 0.35]) }
    ]
  };
  var GROUPS = [[3, 3, 2], [3, 3, 3, 3, 4], [3, 3, 2, 3, 3, 2], [4, 3, 3, 3, 3], [2, 3, 3]];   // ORG TECHNO lead groupings

  // ---------- pitch: candidates by "distance from the root"; VARIATION reveals them in this order ----------
  // d = scale degree (0 = root), o = octave offset, c = cost (0..1)
  var PITCH = {
    BASS: [
      [{ d: 0, o: 1, c: 0.12 }, { d: 4, o: 0, c: 0.3 }, { d: 6, o: -1, c: 0.4 }, { d: 2, o: 0, c: 0.5 }, { d: 3, o: 0, c: 0.6 }, { d: 1, o: 0, c: 0.75 }, { d: 5, o: -1, c: 0.85 }],
      [{ d: 4, o: 0, c: 0.18 }, { d: 0, o: 1, c: 0.2 }, { d: 6, o: -1, c: 0.3 }, { d: 2, o: 0, c: 0.35 }, { d: 3, o: 0, c: 0.45 }, { d: 5, o: -1, c: 0.55 }, { d: 1, o: 0, c: 0.6 }],
      [{ d: 0, o: 1, c: 0.1 }, { d: 4, o: 0, c: 0.3 }, { d: 1, o: 0, c: 0.4 }, { d: 6, o: -1, c: 0.42 }, { d: 2, o: 0, c: 0.5 }, { d: 4, o: -1, c: 0.6 }, { d: 3, o: 0, c: 0.7 }]
    ],
    LEAD: [
      [{ d: 4, o: 0, c: 0.15 }, { d: 0, o: 1, c: 0.2 }, { d: 6, o: 0, c: 0.3 }, { d: 2, o: 0, c: 0.35 }, { d: 1, o: 1, c: 0.5 }, { d: 3, o: 0, c: 0.6 }, { d: 2, o: 1, c: 0.7 }],
      [{ d: 4, o: 0, c: 0.12 }, { d: 0, o: 1, c: 0.15 }, { d: 2, o: 0, c: 0.25 }, { d: 6, o: 0, c: 0.35 }, { d: 1, o: 1, c: 0.45 }, { d: 2, o: 1, c: 0.55 }, { d: 3, o: 0, c: 0.6 }, { d: 5, o: 0, c: 0.7 }],
      [{ d: 0, o: 1, c: 0.1 }, { d: 4, o: 0, c: 0.25 }, { d: 2, o: 0, c: 0.35 }, { d: 6, o: 0, c: 0.4 }, { d: 1, o: 0, c: 0.5 }, { d: 4, o: 1, c: 0.6 }, { d: 3, o: 0, c: 0.7 }]
    ]
  };
  // chord progressions (scale-degree roots per bar of a 4-bar loop), by style; VARIATION chooses how far from i
  var PROG = [
    [[0, 0, 0, 0], [0, 0, 3, 0], [0, 5, 0, 6], [0, 3, 5, 6]],          // MINIMAL: mostly static (dub)
    [[0, 0, 0, 0], [0, 5, 6, 0], [0, 6, 5, 6], [0, 3, 6, 5]],          // ORG HOUSE: i-VI-VII, i-VII-VI ...
    [[0, 0, 0, 0], [0, 0, 1, 0], [0, 6, 0, 5], [0, 3, 0, 6]]           // ORG TECHNO: pedal, b2 colour
  ];
  var CHORD = [[0, 2, 4, 6], [0, 2, 4, 6, 8], [0, 4, 7]];              // stab shapes: 7th (dub), 9th, 5th + octave (dyad)

  // which progression: below `from` the chord stays (i); then the gentlest move; from 0.65 any of the others
  function progIdx(p, salt, from) { return p.variation < from ? 0 : p.variation < 0.65 ? 1 : 1 + pick(p.seed, salt, 3); }
  // does this set of hits inside a cycle of L repeat with a shorter period?
  function subPeriod(hits, L) {
    for (var q = 1; q < L; q++) {
      if (L % q) continue;
      var same = true;
      for (var k = 0; k < L && same; k++) if ((hits.indexOf(k) >= 0) !== (hits.indexOf((k + q) % L) >= 0)) same = false;
      if (same) return true;
    }
    return false;
  }
  function degPitch(scale, root, d, o) {
    var s = SCALES[scale].s, oc = Math.floor(d / 7);
    return root + s[((d % 7) + 7) % 7] + 12 * (oc + (o || 0));
  }
  // choose a pitch candidate for a note: below the VARIATION gate it is the root; above it, one of the
  // candidates whose cost the VARIATION allows (cheaper ones more likely)
  function choose(cands, v, u1, u2) {
    // how often a note leaves the root: 0 at VARIATION 0 (one note), then 35 % already at 20 %, up to 90 %
    if (v <= 0 || u1 >= Math.min(0.9, 0.15 + v)) return null;
    var lim = 0.25 + 0.85 * v, tot = 0, i, ok = [];
    for (i = 0; i < cands.length; i++) if (cands[i].c <= lim) { ok.push(cands[i]); tot += 1.15 - cands[i].c; }
    if (!ok.length) return cands[0];
    var x = u2 * tot;
    for (i = 0; i < ok.length; i++) { x -= 1.15 - ok[i].c; if (x <= 0) return ok[i]; }
    return ok[ok.length - 1];
  }
  // the hits of one bar: the top steps by score (weight with a small stable jitter); DENSITY sets how many
  function selectSteps(w, density, seed, salt, minHits) {
    var cand = [], i;
    for (i = 0; i < 16; i++) if (w[i] > 0) cand.push({ s: i, sc: w[i] * (0.8 + 0.4 * R(seed, salt, i, 0)) });
    cand.sort(function (a, b) { return b.sc - a.sc || a.s - b.s; });
    var n = Math.round(minHits + density * (cand.length - minHits));
    n = clamp(n, Math.min(minHits, cand.length), cand.length);
    var out = [];
    for (i = 0; i < n; i++) out.push(cand[i].s);
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function normalize(o) {
    var p = {};
    p.part = clamp(Math.round(o.part || 0), 0, 2);
    p.style = clamp(Math.round(o.style || 0), 0, 2);
    p.key = clamp(Math.round(o.key || 0), 0, 11);
    p.scale = clamp(Math.round(o.scale || 0), 0, SCALES.length - 1);
    p.oct = clamp(Math.round(o.oct || 0), -2, 2);
    p.bars = BARS.indexOf(o.bars) >= 0 ? o.bars : 4;
    p.density = clamp(o.density === undefined ? 0.5 : +o.density, 0, 1);
    p.variation = clamp(o.variation === undefined ? 0.5 : +o.variation, 0, 1);
    p.prob = clamp(o.prob === undefined ? 0 : +o.prob, 0, 1);
    p.gate = clamp(o.gate === undefined ? 0.5 : +o.gate, 0, 1);
    p.accent = clamp(o.accent === undefined ? 0.5 : +o.accent, 0, 1);
    p.swing = clamp(o.swing === undefined ? 0 : +o.swing, 0, 1);
    p.slide = clamp(o.slide === undefined ? 0 : +o.slide, 0, 1);
    p.seed = Math.max(0, Math.round(o.seed || 1)) % 1000000;
    p.mut = Math.max(0, Math.round(o.mut || 0));
    return p;
  }

  // ---------- the parts: each returns events { step (0 .. bars*16), pitch, acc (0..1 accent weight), ghost } ----------
  function phraseMutate(steps, w, b, p, salt) {
    // the end of a phrase (every 4th bar, and the last bar) may change in its last beat: a note added or dropped
    var end = (b % 4 === 3) || (b === p.bars - 1 && p.bars > 1);
    if (!end || R(p.seed, salt, b, 1) > 0.25 + 0.6 * p.variation) return steps;
    var out = steps.slice(), c = 12 + Math.floor(R(p.seed, salt, b, 2) * 4), at = out.indexOf(c);
    if (at >= 0 && out.length > 2) out.splice(at, 1);
    else if (at < 0 && w[c] > 0) { out.push(c); out.sort(function (a, x) { return a - x; }); }
    return out;
  }

  function bassPart(p) {
    var arch = ARCH.BASS[p.style], a = arch[pick(p.seed, 3, arch.length)], ev = [], b, i;
    var techno = p.style !== 1, root = 36 + p.key + 12 * p.oct;
    var base = selectSteps(a.w, p.density, p.seed, 11, 2);
    var cands = PITCH.BASS[p.style];
    for (b = 0; b < p.bars; b++) {
      var steps = phraseMutate(base, a.w, b, p, 31);
      for (i = 0; i < steps.length; i++) {
        var s = steps[i], c = choose(cands, p.variation, R(p.seed, 21, s, 0), R(p.seed, 22, s, 0));
        // the turnaround: at the end of a phrase the last note may move (5th or octave) when VARIATION allows
        if (c === null && i === steps.length - 1 && p.variation > 0 && (b % 2 === 1 || b === p.bars - 1) && R(p.seed, 23, b, s) < 0.6 * p.variation + 0.15)
          c = R(p.seed, 24, b, 0) < 0.5 ? { d: 0, o: 1 } : { d: 4, o: 0 };
        // the techno octave flick: the last note of the bar jumps an octave (from VARIATION 10 %)
        if (c === null && techno && i === steps.length - 1 && p.variation >= 0.1 && R(p.seed, 25, 0, 0) < 0.55) c = { d: 0, o: 1 };
        ev.push({ step: b * 16 + s, pitch: c ? degPitch(p.scale, root, c.d, c.o) : root, acc: a.w[s] });
      }
      // ghost notes (techno): soft 16ths next to the backbone, never on a kick step, from DENSITY 65 %
      if (techno && p.density > 0.65) {
        for (s = 1; s < 16; s++) {
          if (s % 4 === 0 || steps.indexOf(s) >= 0) continue;
          if (R(p.seed, 41, s, 0) < (p.density - 0.65) * 1.6) ev.push({ step: b * 16 + s, pitch: root, acc: 0, ghost: true });
        }
      }
    }
    return { ev: ev, arch: a.n };
  }

  function leadPart(p) {
    var root = 60 + p.key + 12 * p.oct, ev = [], total = p.bars * 16, s, i, c;
    var cands = PITCH.LEAD[p.style];
    if (p.style === 0) {
      // MINIMAL: a short motif in an odd cycle (3, 5, 6 or 7 sixteenths) that runs against the bar (polymeter)
      var L = [3, 5, 6, 7][pick(p.seed, 51, 4)], hits = [0], order = [];
      for (i = 1; i < L; i++) order.push({ k: i, r: R(p.seed, 52, i, 0) });
      order.sort(function (x, y) { return x.r - y.r; });
      var n = Math.round((0.2 + 0.7 * p.density) * (L - 1));   // the anchor + more hits as DENSITY grows
      for (i = 0; i < n; i++) hits.push(order[i].k);
      // the motif must really be L long: a hit set that repeats faster (6 with 0, 2, 4 = every 2) gets one more hit
      while (subPeriod(hits, L) && hits.length < L) { for (i = 0; i < order.length; i++) if (hits.indexOf(order[i].k) < 0) { hits.push(order[i].k); break; } }
      var pit = [];
      // the first note of the cycle is always the tonic: the motif keeps its anchor however far VARIATION goes
      for (i = 0; i < L; i++) { c = i === 0 ? null : choose(cands, p.variation, R(p.seed, 53, i, 0), R(p.seed, 54, i, 0)); pit.push(c ? degPitch(p.scale, root, c.d, c.o) : root); }
      for (s = 0; s < total; s++) if (hits.indexOf(s % L) >= 0) ev.push({ step: s, pitch: pit[s % L], acc: s % L === 0 ? 1 : 0.5 });
      return { ev: ev, arch: "cycle " + L + "/16" };
    }
    if (p.style === 1) {
      // ORG HOUSE: an arpeggio over the bar's chord. VARIATION adds chord tones one by one (root, 5th, octave,
      // 3rd, 7th, 9th, 11th), then moves the chord along a progression; bar 2 of each pair answers bar 1.
      var ar = ARCH.LEADARP[pick(p.seed, 61, ARCH.LEADARP.length)], st = selectSteps(ar.w, p.density, p.seed, 62, 3);
      var pool = [[0, 0], [4, 0], [0, 1], [2, 0], [6, 0], [8, 0], [10, 0]], size = 1 + Math.floor(p.variation * 6.99);
      var mode = pick(p.seed, 63, 4), prog = PROG[1][progIdx(p, 65, 0.4)];
      for (var b = 0; b < p.bars; b++) {
        var chordRoot = prog[b % 4], answer = b % 2 === 1 && p.variation > 0.15, tones = [];
        for (i = 0; i < size; i++) tones.push(pool[i]);
        tones.sort(function (x, y) { return (x[0] + 7 * x[1]) - (y[0] + 7 * y[1]); });
        for (i = 0; i < st.length; i++) {
          var k = i, len = tones.length, idx;
          var md = answer && st[i] >= 8 ? (mode + 1) % 4 : mode;
          if (md === 0) idx = k % len;                                         // up
          else if (md === 1) idx = len - 1 - (k % len);                        // down
          else if (md === 2) { var per = Math.max(1, 2 * len - 2); idx = k % per; if (idx >= len) idx = per - idx; }   // up-down
          else idx = Math.floor(R(p.seed, 64, k, b % 2) * len);                // a fixed random order
          var t = tones[idx];
          ev.push({ step: b * 16 + st[i], pitch: degPitch(p.scale, root, chordRoot + t[0], t[1]), acc: ar.w[st[i]] >= 0.95 ? 1 : 0.4 });
        }
      }
      return { ev: ev, arch: "arp " + ar.n };
    }
    // ORG TECHNO: a hypnotic 16th ostinato in groups (3+3+2 ...): every group starts with an accent;
    // DENSITY fills the groups, VARIATION gives the group notes their own pitches
    var g = GROUPS[pick(p.seed, 71, GROUPS.length)], cyc = 0, starts = [];
    for (i = 0; i < g.length; i++) { starts.push(cyc); cyc += g[i]; }
    var gp = [];
    // the ostinato starts on the tonic (its anchor); the other group starts may take the octave
    for (i = 0; i < cyc; i++) { c = i === 0 ? null : choose(cands, p.variation, R(p.seed, 72, i, 0), R(p.seed, 73, i, 0)); gp.push(c ? degPitch(p.scale, root, c.d, c.o) : root); }
    for (s = 0; s < total; s++) {
      var pos = s % cyc, isStart = starts.indexOf(pos) >= 0;
      if (isStart || R(p.seed, 74, pos, 0) < 0.15 + 0.85 * p.density) ev.push({ step: s, pitch: gp[pos], acc: isStart ? 1 : 0.35 });
    }
    return { ev: ev, arch: "groups " + g.join("+") };
  }

  function stabPart(p) {
    var arch = ARCH.STAB[p.style], a = arch[pick(p.seed, 81, arch.length)], ev = [], b, i, steps;
    var shape = CHORD[p.style === 0 ? 0 : p.style === 1 ? (R(p.seed, 82, 0, 0) < 0.5 ? 0 : 1) : 2];
    var root = 48 + p.key + 12 * p.oct;
    var prog = PROG[p.style][progIdx(p, 83, 0.35)];
    var cycL = [3, 5, 6][pick(p.seed, 84, 3)], cycHits = [];
    if (a.cycle) {
      cycHits = [0];
      if (p.density > 0.5 && cycL > 3) cycHits.push(Math.floor(cycL / 2) + 1);
    }
    var base = a.cycle ? null : selectSteps(a.w, p.density * 0.85, p.seed, 85, 1);
    for (b = 0; b < p.bars; b++) {
      steps = [];
      if (a.cycle) { for (i = 0; i < 16; i++) if (cycHits.indexOf((b * 16 + i) % cycL) >= 0) steps.push(i); }
      else steps = phraseMutate(base, a.w, b, p, 86);
      var deg = prog[b % 4];
      // voicing: VARIATION 25 %+ inverts the chord (lower tones an octave up) for movement inside the same register
      var inv = p.variation >= 0.25 && p.style !== 2 ? Math.floor(R(p.seed, 87, b, 0) * 3) : 0, notes = [];   // (a 5th + octave is not inverted)
      for (i = 0; i < shape.length; i++) {
        var d = deg + shape[i] + (i < inv ? 7 : 0);
        notes.push(degPitch(p.scale, root, d, 0));
      }
      notes.sort(function (x, y) { return x - y; });
      // keep the chord in its home register (around the root's 5th): it never drifts up or down over the bars
      var home = root + 7, shift = Math.round((home - (notes[0] + notes[notes.length - 1]) / 2) / 12) * 12;
      for (i = 0; i < notes.length; i++) notes[i] += shift;
      for (i = 0; i < steps.length; i++) for (var k = 0; k < notes.length; k++) ev.push({ step: b * 16 + steps[i], pitch: notes[k], acc: a.cycle ? (i === 0 ? 1 : 0.6) : a.w[steps[i]], chord: true });
    }
    return { ev: ev, arch: a.cycle ? "cycle " + cycL + "/16" : a.n };
  }

  // ---------- timing, length, velocity ----------
  function render(p, part) {
    var ev = part.ev, total = p.bars * 16, i, j, out = [];
    ev.sort(function (x, y) { return x.step - y.step || x.pitch - y.pitch; });
    // distinct onsets (chords share one)
    var onsets = [];
    for (i = 0; i < ev.length; i++) if (!onsets.length || onsets[onsets.length - 1] !== ev[i].step) onsets.push(ev[i].step);
    var cap = p.part === 1 ? 2 : 4;   // the longest a note may get (16ths): leads stay short, bass / stabs may sustain
    // GATE per style: MINIMAL a little tighter, ORG HOUSE rounder and longer (never past the next note)
    var frac = (0.12 + 0.88 * p.gate) * [0.85, 1.2, 1][p.style], organic = p.style === 1 ? 1 : p.style === 2 ? 0.5 : 0;
    // SWING 0 = exactly on the grid (every style); up to 100 % the off 16ths move late, up to 1/8 beat (= 75 % MPC swing).
    // No random timing anywhere: the groove comes from the notes, the swing knob alone moves them in time.
    var swingD = 0.125 * p.swing;
    var lastPitch = {};
    for (i = 0; i < ev.length; i++) {
      var e = ev[i], oi = onsets.indexOf(e.step), next = oi + 1 < onsets.length ? onsets[oi + 1] : onsets[0] + total;
      var gap = next - e.step, dur = Math.max(0.12, Math.min(Math.min(cap, gap) * frac, gap * 0.97));
      if (e.ghost) dur = Math.min(dur, 0.5);
      // SLIDE (bass / lead): this note runs into the next one (legato: a mono synth glides) if the pitch changes
      if (p.part !== 2 && p.slide > 0 && !e.ghost && gap <= 3 && R(p.seed, 91, e.step, 0) < p.slide) {
        var np = null;
        for (j = i + 1; j < ev.length; j++) if (ev[j].step === next && !ev[j].ghost) { np = ev[j].pitch; break; }
        if (np !== null && np !== e.pitch) dur = gap + 0.1;
      }
      var vel;
      if (e.ghost) vel = 46 - 16 * p.accent;
      else if (e.acc >= 0.95) vel = 100 + 27 * p.accent;
      else vel = 100 - 45 * p.accent * (1 - e.acc);
      vel += Math.round((R(p.seed, 92, e.step, e.pitch) - 0.5) * 6 * (0.4 + organic));
      var start = e.step * 0.25 + (e.step % 2 === 1 ? swingD : 0);
      start = clamp(start, 0, total * 0.25 - 0.01);
      dur = dur * 0.25;
      if (start + dur > total * 0.25) dur = total * 0.25 - start;
      var pitch = clamp(e.pitch, 0, 127);
      var key = pitch + "@" + e.step;
      if (lastPitch[key]) continue;      // never two of the same note at once
      lastPitch[key] = 1;
      // PROBABILITY: each note gets its own chance to play (a chord shares one); the backbone holds on longer,
      // ghost notes go first. 0 = every note always plays.
      var chance = 1;
      if (p.prob > 0) chance = clamp(1 - p.prob * (0.3 + 0.7 * R(p.seed, 95, e.step, 0)) * (e.ghost ? 1.3 : e.acc >= 0.95 ? 0.55 : 1), 0.02, 1);
      out.push({ pitch: pitch, start: Math.round(start * 10000) / 10000, dur: Math.round(dur * 10000) / 10000, vel: clamp(Math.round(vel), 1, 127), step: e.step, ghost: !!e.ghost, chance: Math.round(chance * 100) / 100 });
    }
    return out;
  }

  function generate(o) {
    var p = normalize(o || {});
    MUT = p.mut;
    var part = p.part === 0 ? bassPart(p) : p.part === 1 ? leadPart(p) : stabPart(p);
    var notes = render(p, part);
    return {
      notes: notes, length: p.bars * 4, bars: p.bars, params: p, arch: part.arch,
      name: PARTS[p.part] + " " + STYLES[p.style] + " " + KEYS[p.key] + " " + SCALES[p.scale].n.toLowerCase() + " #" + p.seed,
      bpm: STYLE_BPM[p.style]
    };
  }

  return { generate: generate, PARTS: PARTS, STYLES: STYLES, SCALES: SCALES, KEYS: KEYS, BARS: BARS, STYLE_BPM: STYLE_BPM, R: R, degPitch: degPitch, ARCH: ARCH };
})();
if (typeof module !== "undefined" && module.exports) module.exports = MOTIF;
