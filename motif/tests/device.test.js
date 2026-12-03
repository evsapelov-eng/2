// The device: the generated patch (static) and the panel writing clips into a FAKE Live set (tools/preview.js).
// NOT Max, NOT Live: proves the wiring and the logic of the LiveAPI calls.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), cp = require("child_process");
const { boot, fakeLive, bundleText } = require("../tools/preview");
const { bootEditor, feed } = require("../tools/preview");
const vmRun = (a, code) => require("vm").runInContext(code, a.ctx);
const M = require("../src/core.js");
const ROOT = path.join(__dirname, "..");
cp.execFileSync("python3", [path.join(ROOT, "tools", "build_device.py")]);
const pat = JSON.parse(fs.readFileSync(path.join(ROOT, "max", "motif_main.maxpat"), "utf8")).patcher;
const boxes = Object.fromEntries(pat.boxes.map((b) => [b.box.id, b.box]));
const one = (t) => { const r = pat.boxes.map((b) => b.box).filter((b) => b.text === t); assert.strictEqual(r.length, 1, t); return r[0]; };
const links = (from, o) => pat.lines.map((l) => l.patchline).filter((l) => l.source[0] === from.id && l.source[1] === o).map((l) => boxes[l.destination[0]]);
const ui = pat.boxes.map((b) => b.box).find((b) => b.maxclass === "jsui");

test("patch: MIDI passes through (midiin -> midiout); every setting is a Live parameter that reports to the panel", () => {
  const aj = links(one("midiin"), 0)[0];
  assert.ok(/^js motif_arp_\d+_\d+_\d+\.js$/.test(aj.text), "midiin -> the arp script");
  assert.ok(links(aj, 0).includes(one("midiout")), "-> midiout");
  const spec = JSON.parse(cp.execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'tools');import spec;print(json.dumps(spec.SPEC))"], { cwd: ROOT }));
  const dials = pat.boxes.map((b) => b.box).filter((b) => b.maxclass === "live.dial" || b.maxclass === "live.text");
  assert.strictEqual(dials.length, spec.length);
  for (const [n, , lo, hi, d] of spec) {
    const dl = dials.find((x) => x.varname === n), va = dl.saved_attribute_attributes.valueof;
    assert.deepStrictEqual([va.parameter_mmin, va.parameter_mmax, va.parameter_initial[0]], [lo, hi, d], n);
    assert.ok(links(dl, 0).some((b) => b.text === "prepend p " + n && links(b, 0).includes(ui)), n);
  }
  const ltd = one("live.thisdevice"), df = links(ltd, 0)[0], msg = links(df, 0)[0];
  assert.strictEqual(df.text, "deferlow"); assert.strictEqual(msg.text, "liveinit"); assert.ok(links(msg, 0).includes(ui));
});

test("the .amxd says MIDI effect ('mmmm'); the jsui file is ASCII and versioned", () => {
  const b = cp.execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'tools');import build_device as d;sys.stdout.buffer.write(d.amxd_bytes({'patcher':{}})[:12])"], { cwd: ROOT });
  assert.strictEqual(b.toString("latin1"), "ampf\x04\x00\x00\x00mmmm");
  assert.ok(/^[\x00-\x7f]*$/.test(bundleText()));
  assert.strictEqual(ui.filename, "motif_" + JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"))).version.replace(/\./g, "_") + ".js");
});

test("the panel draws in every part and style without an error (ES5 only, like Max's jsui)", () => {
  for (let part = 0; part < 3; part++) for (let style = 0; style < 3; style++) {
    const a = boot("setp('part', " + part + "); setp('style', " + style + "); setp('variation', 0.8);");
    a.svg(); assert.strictEqual(a.ctx.lastError, "");
  }
});

test("the panel's pattern IS the generator's (same knobs -> same notes)", () => {
  const a = boot("setp('part', 1); setp('style', 2); setp('density', 0.7); setSeed(777); setp('key', 3);");
  const want = M.generate({ part: 1, style: 2, density: 0.7, seed: 777, key: 3, scale: 0, oct: 0, bars: 4, variation: 0.5, gate: 0.5, accent: 0.5, swing: 0, prob: 0 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.ctx.gen.notes)), want.notes);
});
test("WRITE: a copy in a new clip (the selected empty slot, else the first empty one), all the notes, named, not launched", () => {
  const L = fakeLive(4); L.highlighted = "live_set tracks 0 clip_slots 2";
  const a = boot("liveinit();", L);
  a.ctx.writeNew();
  const c = L.slots[2];
  assert.ok(c, "slot 3");
  assert.strictEqual(c.loop_end, 16);
  assert.strictEqual(c.notes.length, a.ctx.gen.notes.length);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.notes[0])), { pitch: a.ctx.gen.notes[0].pitch, start_time: a.ctx.gen.notes[0].start, duration: a.ctx.gen.notes[0].dur, velocity: a.ctx.gen.notes[0].vel, mute: 0, probability: 1 });
  assert.ok(/^BASS MINIMAL A minor( [ivIVb]+(-[ivIVbo]+)+)? #1$/.test(c.name), c.name);
  assert.ok(!c.fired, "a copy is not launched");
  a.ctx.writeNew();
  assert.ok(L.slots[0], "selected slot full -> the first empty one");
});

// ---------- PLAYBACK: Live plays MOTIF's own clip ----------
test("Play: makes the own clip ('ostinato live'), writes the pattern into it and launches it; Stop stops it", () => {
  const L = fakeLive(4), a = boot("liveinit();", L);
  a.svg();
  const pb = a.ctx.hits.filter((h) => h.kind === "play")[0];
  a.ctx.onclick(pb.x + 5, pb.y + 5);
  const k = L.slots.findIndex((c) => c && c.name === "ostinato live");
  assert.ok(k >= 0, "the clip exists");
  assert.strictEqual(L.slots[k].notes.length, a.ctx.gen.notes.length);
  assert.ok(L.slots[k].fired, "launched");
  assert.strictEqual(a.ctx.V.play, 1);
  L.notify("playing_slot_index", k);
  assert.strictEqual(a.ctx.playerPlaying, true);
  a.svg(); a.ctx.onclick(pb.x + 5, pb.y + 5);
  assert.ok(!L.slots[k].fired && L.stops === 1, "stopped");
  assert.strictEqual(a.ctx.V.play, 0);
});

test("every change goes into MOTIF's clip while it loops: knobs, New, your notes, Shift, the length", () => {
  const L = fakeLive(4), a = boot("liveinit();", L);
  a.ctx.launch(true); a.flush();
  const k = a.ctx.player, now = () => JSON.stringify(L.slots[k].notes);
  let before = now(); a.ctx.setp("variation", 0.9); a.flush(); assert.notStrictEqual(now(), before, "a knob");
  before = now(); a.ctx.newSeed(); a.flush(); assert.notStrictEqual(now(), before, "New");
  before = now(); a.ctx.edadd(100, 1, 1); a.flush(); assert.notStrictEqual(now(), before, "your note");
  before = now(); a.ctx.nudge(1); a.flush(); assert.notStrictEqual(now(), before, "Shift");
  a.ctx.setp("bars", 3); a.flush();
  assert.strictEqual(L.slots[k].loop_end, 32); assert.strictEqual(L.slots[k].end_marker, 32);
  assert.strictEqual(L.slots[k].notes.length, a.ctx.gen.notes.length);
  assert.strictEqual(L.slots[k].name, "ostinato live", "it keeps its name");
});

test("the space bar: with Play on, Live's transport start launches MOTIF's clip (after the observer, not inside it)", () => {
  const L = fakeLive(4), a = boot("liveinit();", L);
  a.ctx.setp("play", 1);
  const k = a.ctx.player; L.slots[k].fired = false; const f0 = L.fires;
  L.notify("is_playing", 1);
  assert.strictEqual(L.fires, f0, "not from inside the callback");
  vmRun(a, "var q = later; later = []; for (var i = 0; i < q.length; i++) q[i]();");
  assert.ok(L.slots[k].fired, "launched just after");
  // Play off: the transport start does nothing
  a.ctx.stopPlayer(); L.notify("is_playing", 0); L.slots[k].fired = false;
  L.notify("is_playing", 1); vmRun(a, "var q = later; later = []; for (var i = 0; i < q.length; i++) q[i]();");
  assert.ok(!L.slots[k].fired);
});

test("MOTIF finds its clip again by name when the set loads; a deleted clip is made again on Play", () => {
  const L = fakeLive(4); L.slots[3] = { name: "MOTIF live", notes: [], loop_end: 16, end_marker: 16 };   // a set made with the earlier name
  const a = boot("liveinit();", L);
  assert.strictEqual(a.ctx.player, 3);
  L.slots[3] = null; a.ctx.setp("density", 1); a.flush();
  assert.strictEqual(a.ctx.player, -1, "gone: nothing is written anywhere");
  assert.ok(L.slots.every((x) => x === null));
  a.ctx.launch(true);
  assert.ok(L.slots.some((c) => c && c.name === "ostinato live" && c.fired));
});
test("WRITE with every slot full makes a new scene", () => {
  const L = fakeLive(2); L.slots = [{ notes: [] }, { notes: [] }];
  const a = boot("liveinit();", L);
  a.ctx.writeNew();
  assert.ok(L.calls.some((c) => c[0] === "create_scene"));
  assert.strictEqual(L.slots.length, 3); assert.ok(L.slots[2].notes.length > 0);
});

test("before Live is ready (no liveinit) WRITE does nothing and says why", () => {
  const L = fakeLive(4), a = boot("", L);
  assert.strictEqual(a.ctx.writeNew(), -1);
  assert.ok(L.slots.every((x) => x === null));
});

test("NEW = a new seed, BACK = the one before (up to 50)", () => {
  const a = boot();
  const s0 = a.ctx.V.seed; a.ctx.newSeed(); const s1 = a.ctx.V.seed;
  assert.notStrictEqual(s1, s0);
  a.ctx.newSeed(); a.ctx.backSeed(); assert.strictEqual(a.ctx.V.seed, s1);
  a.ctx.backSeed(); assert.strictEqual(a.ctx.V.seed, s0);
});

// ---------- LIVE PLAYBACK ----------
const pb = pat.boxes.map((b) => b.box);
test("the panel shows Live's tempo and a Play button — no suggested tempo, no groove label, no Link", () => {
  const L = fakeLive(4); L.tempo = 123.5;
  const a = boot("liveinit();", L), svg = a.svg();
  assert.ok(svg.includes(">123.5 BPM<") && svg.includes(">Play<"));
  assert.ok(!svg.includes(">Groove<") && !/124-130/.test(svg) && !svg.includes(">Link<"));
});
test("no panel message name is also a parameter name (the patch routes parameters first)", () => {
  const spec = JSON.parse(cp.execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'tools');import spec;print(json.dumps([s[0] for s in spec.SPEC]))"], { cwd: ROOT }));
  for (const m of ["ed", "openeditor", "editsdata", "seeddata", "seedval", "edits"]) assert.ok(!spec.includes(m), m);
  assert.ok(!spec.includes("seed"), "the seed is not a Live dial (it lives in a pattr)");
});
test("NEW makes a new pattern at once and keeps it: the seed is not a Live dial that could send the old one back", () => {
  const a = boot("", null, true);
  const before = JSON.stringify(a.ctx.gen.notes), s0 = a.ctx.V.seed;
  a.ctx.newSeed();
  assert.notStrictEqual(JSON.stringify(a.ctx.gen.notes), before, "a new pattern");
  assert.notStrictEqual(a.ctx.V.seed, s0);
  const sd = a.out.filter((m) => m[1] === "seeddata").pop();
  assert.strictEqual(sd[2], a.ctx.V.seed, "saved in the set (pattr)");
  a.ctx.p("seed", 1); assert.notStrictEqual(a.ctx.V.seed, 1, "nothing named 'seed' can undo it");
  for (let i = 0; i < 20; i++) { const s = a.ctx.V.seed; a.ctx.newSeed(); assert.notStrictEqual(a.ctx.V.seed, s); }
  const b = boot(); b.ctx.seedval(sd[2]); assert.strictEqual(b.ctx.V.seed, sd[2], "restored when the set loads");
  a.ctx.setp("density", 1); assert.strictEqual(a.ctx.V.density, 1);
});
test("your notes: click an empty cell in the roll = a note (drag = longer), click a note = gone; knobs keep the edits", () => {
  const a = boot("setp('density', 0.3);");
  a.svg();
  const g = a.ctx.rollG, cell = (pitch, step) => [g.gx + (step + 0.5) / g.steps * g.gw, g.gy + (g.hi - pitch + 0.5) * g.rowH];
  // a free cell: pitch = the top row, step 1
  const pitch = g.hi, step = 1;
  assert.strictEqual(a.ctx.noteAt(pitch, step), null);
  let [x, y] = cell(pitch, step);
  a.ctx.onclick(x, y);
  const [x2] = cell(pitch, step + 3); a.ctx.ondrag(x2, y, 1); a.ctx.ondrag(x2, y, 0);
  const mine = Array.from(a.ctx.gen.notes).filter((n) => n.user)[0];
  assert.ok(mine && mine.pitch === pitch && mine.step === step);
  assert.ok(Math.abs(mine.dur - 4 * 0.25 * 0.92) < 1e-9, "4 sixteenths long");
  // remove a generated note
  a.svg();
  const gnote = Array.from(a.ctx.gen.notes).filter((n) => !n.user)[0], g2 = a.ctx.rollG;
  a.ctx.onclick(g2.gx + (gnote.step + 0.2) / g2.steps * g2.gw, g2.gy + (g2.hi - gnote.pitch + 0.5) * g2.rowH);
  assert.ok(!Array.from(a.ctx.gen.notes).some((n) => n.pitch === gnote.pitch && n.step === gnote.step && !n.user), "removed");
  // a knob: edits stay
  a.ctx.setp("gate", 0.9);
  assert.ok(Array.from(a.ctx.gen.notes).some((n) => n.user && n.pitch === pitch));
  assert.ok(!Array.from(a.ctx.gen.notes).some((n) => n.pitch === gnote.pitch && n.step === gnote.step && !n.user));
  // they reach the player and are saved
  assert.ok(Array.from(a.ctx.gen.notes).some((n) => n.user && n.pitch === pitch && n.step === step), "it plays (in MOTIF's clip)");
  const saved = a.out.filter((m) => m[1] === "editsdata").pop()[2];
  const b = boot(); b.ctx.edits(saved);
  assert.strictEqual(JSON.stringify(Array.from(b.ctx.gen.notes).filter((n) => n.user).map((n) => [n.pitch, n.step])), JSON.stringify([[pitch, step]]), "restored from the set");
  // NEW drops them
  a.ctx.newSeed(); assert.ok(!Array.from(a.ctx.gen.notes).some((n) => n.user));
});

test("the editor window: it gets the pattern, its clicks edit the panel's pattern, Clear drops the edits", () => {
  const a = boot("setp('density', 0.4);"), e = bootEditor();
  a.out.length = 0; a.ctx.openEditor();
  assert.ok(a.out.some((m) => m[1] === "openeditor"));
  feed(a, e);
  assert.strictEqual(e.ctx.notes.length, a.ctx.gen.notes.length);
  e.svg();
  const G = e.ctx.G, pitch = G.hi - 2, step = 5;
  assert.strictEqual(e.ctx.noteAt(pitch, step), null);
  e.ctx.onclick(G.gx + (step + 0.5) / e.ctx.steps * G.gw, G.gy + 2.5 * G.rowH);
  const msg = e.out.pop().slice(1);   // outlet(0, ...)
  assert.deepStrictEqual(msg, ["edadd", pitch, step, 1]);
  a.ctx[msg[0]].apply(null, msg.slice(1));
  assert.ok(Array.from(a.ctx.gen.notes).some((n) => n.user && n.pitch === pitch && n.step === step));
  a.out.length = 0; a.ctx.sendEditor(); feed(a, e);
  assert.strictEqual(e.ctx.editedFlag, 1);
  a.ctx.edclear();
  assert.ok(!Array.from(a.ctx.gen.notes).some((n) => n.user));
  // the keys scroll by octaves; the editor draws without an error
  const lo = e.ctx.viewLo; e.ctx.scroll(12); assert.strictEqual(e.ctx.viewLo, Math.min(98, lo + 12));
  e.svg();
});

test("patch: the editor sub-patcher (jsui) opens by pcontrol; its edits come back; your notes in a pattr", () => {
  const edp = one("p motif_editor"), pc = one("pcontrol"), rt2 = one("route ed openeditor editsdata seeddata arpmode holdmode arproles");
  assert.ok(links(pc, 0).includes(edp));
  assert.ok(links(edp, 0).includes(ui));
  const ejs = edp.patcher.boxes.map((b) => b.box).find((b) => b.maxclass === "jsui");
  assert.ok(/^motif_editor_\d+_\d+_\d+\.js$/.test(ejs.filename));
  assert.ok(links(links(rt2, 0)[0], 0).includes(edp), "ed -> prepend ed -> editor");
  const ps = one("pattr motif_seed"); assert.strictEqual(ps.saved_attribute_attributes.valueof.parameter_type, 3);
  assert.ok(links(links(rt2, 3)[0], 0).includes(ps) && links(ps, 0).includes(ui), "the seed: panel <-> pattr");
  assert.strictEqual(pat.boxes.map((b) => b.box).filter((b) => /^(metro|coll|makenote)/.test(b.text || "")).length, 0, "no Max-timed engine");
  const pe = one("pattr motif_edits");
  assert.strictEqual(pe.saved_attribute_attributes.valueof.parameter_type, 3);
  assert.ok(links(pe, 0).includes(ui));
});

test("wheel zoom (editor): in / out around the mouse, Shift = rows, keys = octaves, ruler drag = move, Fit = all", () => {
  const a = boot("setp('bars', 3); setp('density', 0.5);"), e = bootEditor();
  a.ctx.sendEditor(); feed(a, e); e.svg();
  const G = e.ctx.G, steps = e.ctx.steps;
  assert.strictEqual(steps, 128); assert.strictEqual(e.ctx.vN, 128);
  const mx = G.gx + 0.25 * G.gw, my = G.gy + 40;
  const under = () => e.ctx.vS + 0.25 * e.ctx.vN;
  const before = under();
  e.ctx.onwheel(mx, my, 0, 1, 0, 0); e.ctx.onwheel(mx, my, 0, 1, 0, 0);
  assert.ok(e.ctx.vN < 128 * 0.7, "zoomed in: " + e.ctx.vN);
  assert.ok(Math.abs(under() - before) < 1e-6, "the step under the mouse stays");
  for (let i = 0; i < 30; i++) e.ctx.onwheel(mx, my, 0, 1, 0, 0);
  assert.strictEqual(e.ctx.vN, 8, "at most 8 sixteenths across");
  // a click at the zoomed grid lands on the right step
  e.svg();
  const st = Math.floor(e.ctx.vS) + 3, pitch = e.ctx.G.hi - 1;
  e.out.length = 0;
  if (!e.ctx.noteAt(pitch, st)) {
    e.ctx.onclick(e.ctx.G.gx + (st - e.ctx.vS + 0.5) / e.ctx.vN * e.ctx.G.gw, e.ctx.G.gy + 1.5 * e.ctx.G.rowH);
    assert.deepStrictEqual(e.out.pop().slice(1), ["edadd", pitch, st, 1]);
  }
  // ruler drag moves along
  const s0 = e.ctx.vS; e.ctx.onclick(e.ctx.G.gx + 100, e.ctx.G.y0 + 8); e.ctx.ondrag(e.ctx.G.gx + 40, e.ctx.G.y0 + 8, 0);
  assert.ok(e.ctx.vS > s0, "dragged left = later in the pattern");
  // out again, never past the whole pattern
  for (let i = 0; i < 40; i++) e.ctx.onwheel(mx, my, 0, -1, 0, 0);
  assert.strictEqual(e.ctx.vN, 128); assert.strictEqual(e.ctx.vS, 0);
  // Shift + wheel = rows; keys = scroll
  const rows = e.ctx.ROWS; e.ctx.onwheel(mx, my, 0, -1, 0, 1); assert.strictEqual(e.ctx.ROWS, rows + 2);
  const lo = e.ctx.viewLo; e.svg(); e.ctx.onwheel(e.ctx.G.kx + 10, e.ctx.G.gy + 30, 0, 1, 0, 0); assert.strictEqual(e.ctx.viewLo, lo + 2);
  e.ctx.onwheel(mx, my, 0, 1, 0, 0); e.ctx.fit(); assert.strictEqual(e.ctx.vN, 128);
  e.svg();
});

test("wheel zoom (panel roll): around the mouse, clicks still land on the right cell, double-click on the ruler = all", () => {
  const a = boot("setp('density', 0.4);");
  a.svg();
  const g = a.ctx.rollG, mx = g.gx + 0.5 * g.gw, my = g.gy + 20;
  a.ctx.onwheel(mx, my, 0, 1); a.ctx.onwheel(mx, my, 0, 1); a.ctx.onwheel(mx, my, 0, 1);
  assert.ok(a.ctx.vN < 64 && Math.abs(a.ctx.vS + 0.5 * a.ctx.vN - 32) < 1e-6, "zoomed around the middle");
  a.svg();
  const r = a.ctx.rollG, st = Math.ceil(r.vS) + 2;
  const c = a.ctx.cellAt(r.gx + (st - r.vS + 0.5) / r.vN * r.gw, r.gy + 0.5 * r.rowH);
  assert.strictEqual(c[1], st);
  a.ctx.ondblclick(r.gx + 30, r.gy - 5);
  assert.strictEqual(a.ctx.vN, 64); assert.strictEqual(a.ctx.vS, 0);
});

test("the editor's Close button closes its window (route close -> wclose -> thispatcher); edits still reach the panel", () => {
  const e = bootEditor(); e.svg();
  const h = e.ctx.hits.filter((x) => x.kind === "close")[0];
  e.ctx.onclick(h.x + 5, h.y + 5);
  assert.deepStrictEqual(e.out.pop().slice(1), ["close"]);
  const edp = one("p motif_editor"), sb = edp.patcher.boxes.map((b) => b.box), sl = edp.patcher.lines.map((l) => l.patchline);
  const id = (t) => sb.find((b) => b.text === t).id, lk = (a, o) => sl.filter((l) => l.source[0] === a && l.source[1] === o).map((l) => l.destination[0]);
  const ejs = sb.find((b) => b.maxclass === "jsui").id;
  assert.ok(lk(ejs, 0).includes(id("route close")));
  assert.ok(lk(id("route close"), 0).includes(id("wclose")) && lk(id("wclose"), 0).includes(id("thispatcher")));
  assert.ok(lk(id("route close"), 1).includes(id("outlet")));
});

test("dragging the keys scrolls the rows smoothly with the mouse (editor and panel roll); clicks stay exact", () => {
  const a = boot("setp('density', 0.5);"), e = bootEditor();
  a.ctx.sendEditor(); feed(a, e); e.svg();
  const G = e.ctx.G, lo0 = e.ctx.viewLo;
  e.ctx.onclick(G.kx + 10, G.gy + 100);
  e.ctx.ondrag(G.kx + 10, G.gy + 100 + G.rowH * 0.5, 1);
  assert.ok(Math.abs(e.ctx.viewLo - (lo0 + 0.5)) < 1e-9, "half a row: " + (e.ctx.viewLo - lo0));
  e.ctx.ondrag(G.kx + 10, G.gy + 100 + G.rowH * 3.25, 0);
  assert.ok(Math.abs(e.ctx.viewLo - (lo0 + 3.25)) < 1e-9);
  e.svg();
  const G2 = e.ctx.G, p = Math.ceil(G2.hi) - 2;                // a row in the middle of the scrolled view
  const yc = G2.gy + (G2.hi - p + 0.5) * G2.rowH;
  assert.strictEqual(e.ctx.cellAt(G2.gx + 5, yc)[0], p);
  // the panel roll
  a.svg();
  const r = a.ctx.rollG, plo = r.lo;
  a.ctx.onclick(r.gx - 4, r.gy + 30);
  a.ctx.ondrag(r.gx - 4, r.gy + 30 + r.rowH * 1.5, 0);
  assert.ok(Math.abs(a.ctx.rollLo - (plo + 1.5)) < 1e-9);
  a.svg();
  const r2 = a.ctx.rollG, q = Math.ceil(r2.hi) - 1;
  assert.strictEqual(a.ctx.cellAt(r2.gx + 5, r2.gy + (r2.hi - q + 0.5) * r2.rowH)[0], q);
  a.ctx.ondblclick(r2.gx + 30, r2.gy - 5);
  assert.strictEqual(a.ctx.rollLo, null, "double-click on the ruler: the automatic view again");
});

test("SHIFT arrows: the pattern moves one 16th per click (right / left), round the loop; your notes move with it", () => {
  const a = boot("setp('density', 0.5);");
  a.svg();
  const steps0 = Array.from(a.ctx.gen.notes).map((n) => n.step + ":" + n.pitch);
  const right = a.ctx.hits.filter((h) => h.name === "right")[0], left = a.ctx.hits.filter((h) => h.name === "left")[0];
  a.ctx.onclick(right.x + 5, right.y + 5);
  assert.strictEqual(a.ctx.V.shift, 1);
  const moved = Array.from(a.ctx.gen.notes).map((n) => n.step + ":" + n.pitch);
  assert.deepStrictEqual(moved.slice().sort(), steps0.map((x) => { const [s, p] = x.split(":"); return ((+s + 1) % 64) + ":" + p; }).sort());
  for (const n of a.ctx.gen.notes) assert.strictEqual(n.start, n.step * 0.25, "still on the grid");
  // a note placed on the shifted grid stays where it was put, and moves with the next shifts
  a.svg(); a.ctx.edadd(100, 10, 1);
  assert.ok(Array.from(a.ctx.gen.notes).some((n) => n.pitch === 100 && n.step === 10));
  a.svg(); a.ctx.onclick(left.x + 5, left.y + 5); a.ctx.onclick(left.x + 5, left.y + 5);
  assert.strictEqual(a.ctx.V.shift, 63, "round the loop");
  assert.ok(Array.from(a.ctx.gen.notes).some((n) => n.pitch === 100 && n.step === 8));
  // MOTIF's clip gets the shifted pattern
  const L = fakeLive(4), b = boot("liveinit(); setp('density', 0.5); setp('shift', 5);", L); b.ctx.launch(true);
  const k = b.ctx.player, first = Array.from(b.ctx.gen.notes)[0];
  assert.ok(L.slots[k].notes.some((n) => n.pitch === first.pitch && Math.abs(n.start_time - first.step * 0.25) < 1e-9));
  // NEW starts again from 0
  a.ctx.newSeed(); assert.strictEqual(a.ctx.V.shift, 0);
});

test("PROBABILITY goes into MOTIF's clip as Live's own note probability (drawn anew by Live on every pass)", () => {
  const L = fakeLive(4), a = boot("liveinit(); setp('prob', 0.9); setp('density', 0.8);", L);
  a.ctx.launch(true);
  const k = a.ctx.player;
  assert.ok(L.slots[k].notes.some((n) => n.probability < 0.6), "some notes often drop");
  assert.ok(L.slots[k].notes.every((n) => n.probability >= 0.02 && n.probability <= 1));
  a.ctx.setp("prob", 0); a.flush();
  assert.ok(L.slots[k].notes.every((n) => n.probability === 1), "0 = every note plays");
  const svg = a.svg(); assert.ok(svg.includes(">Probability<") && svg.includes(">Shift<") && !svg.includes(">Slide<"));
});

// ---------- ARP ----------
const fs2 = require("fs");
function bootArp() {
  const out = [], told = [], ctx = require("vm").createContext({ outlet: (o, b) => (o === 0 ? out.push(b) : told.push(b)), post() {} });
  require("vm").runInContext(fs2.readFileSync(path.join(ROOT, "src", "arp.js"), "utf8"), ctx);
  const send = (...bytes) => { for (const b of bytes) ctx.msg_int(b); };
  const notes = () => { const r = []; for (let i = 0; i + 2 < out.length; i += 3) r.push(out.slice(i, i + 3)); return r; };
  return { ctx, out, told, send, notes };
}

test("arp script: ARP off = every byte passes through unchanged (notes, CC, pitch bend, clock, running status)", () => {
  const a = bootArp();
  const stream = [0x90, 60, 100, 64, 90, 0x80, 60, 0, 0xb0, 1, 64, 0xe0, 0, 64, 0xf8, 0xc0, 5];
  a.send(...stream);
  assert.deepStrictEqual(a.out, [0x90, 60, 100, 0x90, 64, 90, 0x80, 60, 0, 0xb0, 1, 64, 0xe0, 0, 64, 0xf8, 0xc0, 5]);
});

test("arp script: ARP on = your keys are held (not played), the clip's roles play them in its rhythm", () => {
  const a = bootArp(); a.ctx.arp(1);
  a.send(0x90, 62, 100, 0x90, 57, 100, 0x90, 65, 100);          // you hold A2 D3 F3 (57 62 65)
  assert.deepStrictEqual(a.out, [], "your keys alone make no sound");
  a.send(0x90, 0, 110); assert.deepStrictEqual(a.notes().pop(), [0x90, 57, 110], "role 0 = your lowest note, the clip's velocity");
  a.send(0x80, 0, 0); assert.deepStrictEqual(a.notes().pop(), [0x80, 57, 0], "its note-off");
  a.send(0x90, 2, 90); assert.deepStrictEqual(a.notes().pop(), [0x90, 65, 90], "role 2 = your 3rd note");
  a.send(0x90, 4, 90); assert.deepStrictEqual(a.notes().pop(), [0x90, 62 + 12, 90], "role 4 = your 2nd note an octave up");
  a.send(0x80, 62, 0);                                           // you let go of D3
  a.send(0x80, 2, 0); assert.deepStrictEqual(a.notes().pop(), [0x80, 65, 0], "the note that sounded is ended");
  a.send(0x90, 1, 80); assert.deepStrictEqual(a.notes().pop(), [0x90, 65, 80], "now A2 F3: role 1 = F3");
  a.send(0x80, 57, 0, 0x80, 65, 0); a.out.length = 0;
  a.send(0x90, 3, 99); assert.deepStrictEqual(a.out.filter((b, i) => i % 3 === 0 && b === 0x90), [], "no key held = quiet");
  a.send(0xb0, 74, 20); assert.deepStrictEqual(a.out.slice(-3), [0xb0, 74, 20], "CC still passes");
});

test("arp script: switching ARP off ends every arp note (no hanging notes)", () => {
  const a = bootArp(); a.ctx.arp(1);
  a.send(0x90, 60, 100, 0x90, 0, 100, 0x90, 1, 100);
  a.out.length = 0; a.ctx.arp(0);
  assert.deepStrictEqual(a.notes().sort(), [[0x80, 60, 0], [0x80, 72, 0]].sort());
});

test("ARP on: MOTIF's clip carries the roles (0 = the lowest pitch) in the same rhythm; Write still copies real notes", () => {
  const L = fakeLive(4), a = boot("liveinit(); setp('part', 1); setp('style', 1); setp('variation', 0.8);", L);
  a.ctx.launch(true);
  const k = a.ctx.player, real = JSON.parse(JSON.stringify(L.slots[k].notes));
  a.ctx.setp("arp", 1); a.flush();
  assert.ok(a.out.some((m) => m[1] === "arpmode" && m[2] === 1), "the script is told");
  const rl = L.slots[k].notes, ps = [...new Set(real.map((n) => n.pitch))].sort((x, y) => x - y);
  assert.strictEqual(rl.length, real.length);
  for (let i = 0; i < rl.length; i++) {
    assert.strictEqual(rl[i].start_time, real[i].start_time); assert.strictEqual(rl[i].duration, real[i].duration); assert.strictEqual(rl[i].velocity, real[i].velocity);
    assert.strictEqual(rl[i].pitch, Math.min(23, ps.indexOf(real[i].pitch)), "role = rank");
  }
  a.ctx.writeNew();
  const copy = L.slots.filter((c) => c && c.name !== "ostinato live")[0];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(copy.notes.map((n) => n.pitch))), real.map((n) => n.pitch), "a copy has the real notes");
  a.ctx.setp("arp", 0); a.flush();
  assert.deepStrictEqual(JSON.parse(JSON.stringify(L.slots[k].notes.map((n) => n.pitch))), real.map((n) => n.pitch), "ARP off: the real notes again");
  assert.ok(a.svg().includes(">Arp<"));
});

test("patch: the panel's arpmode reaches the arp script (route -> prepend arp -> js)", () => {
  const rt2 = one("route ed openeditor editsdata seeddata arpmode holdmode arproles"), aj = links(one("midiin"), 0)[0];
  const pa = links(rt2, 4)[0]; assert.strictEqual(pa.text, "prepend arp"); assert.ok(links(pa, 0).includes(aj));
});

test("arp script HOLD: the chord stays after you let go; a new chord (after all keys were up) replaces it", () => {
  const a = bootArp(); a.ctx.arp(1); a.ctx.hold(1);
  a.send(0x90, 60, 100, 0x90, 64, 100, 0x80, 60, 0, 0x80, 64, 0);   // C E, let go
  a.send(0x90, 1, 90); assert.deepStrictEqual(a.notes().pop(), [0x90, 64, 90], "still C E");
  a.send(0x80, 1, 0);
  a.send(0x90, 62, 100, 0x90, 65, 100, 0x90, 69, 100);              // D F A, a new chord
  a.send(0x90, 2, 90); assert.deepStrictEqual(a.notes().pop(), [0x90, 69, 90], "now D F A");
  a.send(0x80, 2, 0, 0x80, 62, 0);                                   // D up, F A still down
  a.ctx.hold(0);                                                     // off: only the keys still down
  a.send(0x90, 0, 80); assert.deepStrictEqual(a.notes().pop(), [0x90, 65, 80]);
});

test("Mutate: a close variation (most notes stay), not a new pattern; Back goes back to it; no seed number on the panel", () => {
  const a = boot("setp('density', 0.7);"), key = () => Array.from(a.ctx.gen.notes).map((n) => n.step + ":" + n.pitch);
  for (const part of [0, 1, 2]) {
    a.ctx.setp("part", part);
    const before = key(), s0 = a.ctx.V.seed, m0 = a.ctx.V.mut;
    a.ctx.mutate();
    const after = key(), same = after.filter((x) => before.includes(x)).length / Math.max(before.length, after.length);
    assert.notDeepStrictEqual(after, before, "something changed");
    assert.ok(same >= 0.5, "close: " + same.toFixed(2));
    assert.strictEqual(a.ctx.V.seed, s0, "the same seed");
    a.ctx.backSeed(); assert.deepStrictEqual(key(), before); assert.strictEqual(a.ctx.V.mut, m0);
  }
  const sd = a.out.filter((m) => m[1] === "seeddata").pop(); assert.strictEqual(sd.length, 4, "seed and mutation saved together");
  const svg = a.svg();
  assert.ok(svg.includes(">Mutate<") && svg.includes(">Hold<") && svg.includes(">Write<"));
  assert.ok(!svg.includes(">Seed<"), "the seed is under the hood");
});

test("patch: hold reaches the arp script", () => {
  const rt2 = one("route ed openeditor editsdata seeddata arpmode holdmode arproles"), aj = links(one("midiin"), 0)[0];
  const ph = links(rt2, 5)[0]; assert.strictEqual(ph.text, "prepend hold"); assert.ok(links(ph, 0).includes(aj));
});

test("arp script: a long melody (many roles) is squeezed into two octaves of your notes; it never flies off", () => {
  const a = bootArp(); a.ctx.arp(1); a.ctx.roles(20);
  a.send(0x90, 57, 100, 0x90, 60, 100, 0x90, 64, 100);            // A C E
  for (let r = 0; r < 20; r++) { a.send(0x90, r, 90); a.send(0x80, r, 0); }
  const ons = a.notes().filter((m) => m[0] === 0x90).map((m) => m[1]);
  assert.ok(Math.max(...ons) <= 64 + 12, "the top: " + Math.max(...ons));
  assert.ok(Math.min(...ons) === 57);
  for (let i = 1; i < ons.length; i++) assert.ok(ons[i] >= ons[i - 1], "the shape (going up) is kept");
});

test("arp script: two roles on the same note — it is struck again, and ends only when the last role ends (no cut-offs)", () => {
  const a = bootArp(); a.ctx.arp(1);
  a.send(0x90, 60, 100, 0x90, 72, 100);                             // C3 C4: role 1 = C4, role 2 = C3 + an octave = C4
  a.send(0x90, 1, 90, 0x90, 2, 90);
  const ons = a.notes().filter((m) => m[0] === 0x90).map((m) => m[1]);
  assert.deepStrictEqual(ons, [72, 72]);
  a.out.length = 0; a.send(0x80, 1, 0);
  assert.deepStrictEqual(a.out, [], "the first role ending does not cut the note");
  a.send(0x80, 2, 0);
  assert.deepStrictEqual(a.notes(), [[0x80, 72, 0]], "the last one ends it");
});
test("arp script: the chord role (23) plays your whole held chord — full or not — in the stab's rhythm", () => {
  const a = bootArp(); a.ctx.arp(1);
  a.send(0x90, 57, 100, 0x90, 64, 100);                             // A E (an open fifth)
  a.send(0x90, 23, 110);
  assert.deepStrictEqual(a.notes().map((m) => m.join(",")).sort(), ["144,57,110", "144,64,110"]);
  a.out.length = 0; a.send(0x80, 23, 0);
  assert.deepStrictEqual(a.notes().map((m) => m.join(",")).sort(), ["128,57,0", "128,64,0"]);
});

test("STAB with ARP: the clip gets one chord role per stab hit (its rhythm, the loudest velocity, the longest length)", () => {
  const L = fakeLive(4), a = boot("liveinit(); setp('part', 2); setp('density', 0.8);", L);
  a.ctx.launch(true); a.ctx.setp("arp", 1); a.flush();
  const k = a.ctx.player, notes = L.slots[k].notes, steps = [...new Set(Array.from(a.ctx.gen.notes).map((n) => n.step))];
  assert.strictEqual(notes.length, steps.length);
  assert.ok(notes.every((n) => n.pitch === 23));
  assert.ok(a.out.some((m) => m[1] === "arproles"), "the script is told how many roles");
});


test("arp script tells the panel the chord you hold (for recording)", () => {
  const a = bootArp(); a.ctx.arp(1);
  a.send(0x90, 64, 100, 0x90, 60, 100);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.told.pop())), ["held", 60, 64]);
  a.send(0x80, 60, 0, 0x80, 64, 0);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.told.pop())), ["held"]);
});

function fakeRec(L) {   // Live's Arrangement Record + playback for the fake set
  L.songTime = 0; L.arr = [];
  const orig = L.API;
  L.API = function (cb, p) {
    orig.call(this, cb, p);
    const get = this.get, call = this.call;
    this.id = p.length;
    this.get = (k) => (p === "live_set" && k === "current_song_time" ? [L.songTime] : get(k));
    this.call = (fn, ...a) => {
      if (fn === "duplicate_clip_to_arrangement") { const m = String(a[0]); const slot = L.slots.findIndex((c) => c && c.name === "ostinato print"); L.arr.push({ at: a[1], notes: JSON.parse(JSON.stringify(L.slots[slot].notes)), id: m }); return; }
      if (fn === "delete_clip") { const m = p.match(/clip_slots (\d+)$/); L.slots[+m[1]] = null; return; }
      return call(fn, ...a);
    };
  };
  return L;
}
const runLater = (a) => vmRun(a, "var q = later; later = []; for (var i = 0; i < q.length; i++) q[i]();");

test("RECORDING: while Live records into the Arrangement, every pass of the pattern is printed on this track where it played", () => {
  const L = fakeRec(fakeLive(6)), a = boot("liveinit(); setp('bars', 0); setp('density', 0.6);", L);   // 1 bar = 4 beats
  a.ctx.launch(true); const k = a.ctx.player; L.notify("playing_slot_index", k);
  L.notify("record_mode", 1);
  // pass 1 plays from song time 8 to 12; the clip position goes 0 .. 3.9, then back to 0.1 at song time 12.1
  for (const p of [0, 1, 2, 3, 3.9]) L.notify("playing_position", p);
  L.songTime = 12.1; L.notify("playing_position", 0.1);
  assert.strictEqual(L.arr.length, 0, "not from inside the observer");
  runLater(a);
  assert.strictEqual(L.arr.length, 1);
  assert.strictEqual(L.arr[0].at, 8, "printed where the pass played");
  assert.strictEqual(L.arr[0].notes.length, a.ctx.gen.notes.length);
  assert.ok(/1 pass in the Arrangement/.test(a.ctx.status));
  // a knob between passes: the next pass is printed as it sounded then
  a.ctx.setp("variation", 1); a.flush();
  for (const p of [1, 2, 3, 3.9]) L.notify("playing_position", p);
  L.songTime = 16.05; L.notify("playing_position", 0.05); runLater(a);
  assert.strictEqual(L.arr[1].at, 12);
  assert.deepStrictEqual(L.arr[1].notes.map((n) => n.pitch), Array.from(a.ctx.gen.notes).map((n) => n.pitch));
  // the recording stops: the helper clip goes
  L.notify("record_mode", 0); runLater(a);
  assert.ok(!L.slots.some((c) => c && c.name === "ostinato print"));
  // not recording: nothing is printed
  for (const p of [1, 2, 3.9]) L.notify("playing_position", p); L.songTime = 20.1; L.notify("playing_position", 0.1); runLater(a);
  assert.strictEqual(L.arr.length, 2);
});

test("RECORDING with ARP: the printed notes are your held chord in the pattern's rhythm (real notes, not roles)", () => {
  const L = fakeRec(fakeLive(6)), a = boot("liveinit(); setp('bars', 0); setp('part', 2);", L);
  a.ctx.launch(true); a.ctx.setp("arp", 1); a.flush(); L.notify("playing_slot_index", a.ctx.player);
  a.ctx.held(57, 64, 60);
  L.notify("record_mode", 1);
  for (const p of [0, 2, 3.9]) L.notify("playing_position", p);
  L.songTime = 4.1; L.notify("playing_position", 0.1); runLater(a);
  const ns = L.arr[0].notes, hits = new Set(Array.from(a.ctx.gen.notes).map((n) => n.step)).size;
  assert.strictEqual(ns.length, hits * 3, "the whole chord on every stab hit");
  assert.deepStrictEqual([...new Set(ns.map((n) => n.pitch))].sort(), [57, 60, 64]);
  a.ctx.held(); for (const p of [2, 3.9]) L.notify("playing_position", p); L.songTime = 8.1; L.notify("playing_position", 0.1); runLater(a);
  assert.strictEqual(L.arr.length, 1, "no key held: a silent pass, nothing printed");
});

// ---------- MIDI MAP ----------
test("MIDI map: every knob and button the panel draws has a visible, transparent live.* control exactly over it", () => {
  const ov = JSON.parse(cp.execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'tools');import spec;print(json.dumps(spec.OVERLAY))"], { cwd: ROOT }));
  const a = boot("setp('arp', 1);"); a.svg();
  const hitOf = { density: "density", variation: "variation", gate: "gate", accent: "accent", swing: "swing", prob: "prob", play: "play",
    btn_new: "new", btn_back: "back", btn_mutate: "mutate", btn_write: "write", arp: "arp", hold: "hold", btn_left: "left", btn_right: "right" };
  assert.deepStrictEqual(Object.keys(ov).sort(), Object.keys(hitOf).sort());
  const jsuiIdx = pat.boxes.findIndex((b) => b.box.maxclass === "jsui");
  for (const n in ov) {
    const box = pat.boxes.map((b) => b.box).find((b) => b.varname === n), h = a.ctx.hits.filter((x) => x.name === hitOf[n])[0];
    assert.ok(box && box.presentation === 1, n + " is visible (Live can map it)");
    assert.ok(h, "the panel draws " + n);
    assert.deepStrictEqual(box.presentation_rect, [h.x, h.y, h.w, h.h], n + " lies exactly over the drawn control");
    assert.ok(pat.boxes.findIndex((b) => b.box.varname === n) > jsuiIdx, n + " is above the panel");
    const colors = Object.keys(box).filter((k) => /color$/.test(k));
    assert.ok(colors.length >= 5 && colors.every((k) => box[k][3] === 0), n + " is transparent");
    assert.strictEqual(box.maxclass, ov[n][0] === "dial" ? "live.dial" : "live.text");
    if (ov[n][0] !== "dial") assert.strictEqual(box.mode, ov[n][0] === "button" ? 0 : 1);
  }
  // the others stay hidden
  for (const k of ["part", "style", "key", "scale", "oct", "bars", "shift"]) assert.ok(!pat.boxes.map((b) => b.box).find((b) => b.varname === k).presentation);
});

test("MIDI map: a controller press on a button parameter does the action; Play as a parameter starts / stops ostinato's clip", () => {
  const L = fakeLive(4), a = boot("liveinit(); setp('density', 0.6);", L);
  const notes = () => JSON.stringify(a.ctx.gen.notes);
  let b = notes(); a.ctx.p("btn_new", 1); assert.notStrictEqual(notes(), b, "New"); a.ctx.p("btn_new", 0);
  b = notes(); a.ctx.p("btn_back", 1); assert.notStrictEqual(notes(), b, "Back");
  b = notes(); a.ctx.p("btn_mutate", 1); assert.notStrictEqual(notes(), b, "Mutate");
  a.ctx.p("btn_mutate", 1); assert.ok(a.ctx.V.mut >= 2, "a second press of a held-on button acts again");
  a.ctx.p("btn_right", 1); assert.strictEqual(a.ctx.V.shift, 1); a.ctx.p("btn_left", 1); a.ctx.p("btn_left", 1); assert.strictEqual(a.ctx.V.shift, 63);
  a.ctx.p("btn_write", 1); assert.ok(L.slots.some((c) => c && c.name !== "ostinato live"), "Write");
  a.ctx.p("play", 1);
  const k = L.slots.findIndex((c) => c && c.name === "ostinato live"); assert.ok(k >= 0 && L.slots[k].fired, "Play 1 = launched");
  a.ctx.p("play", 0); assert.ok(!L.slots[k].fired, "Play 0 = stopped");
  // the panel's own Play click toggles the parameter (and so the clip)
  a.svg(); const pb = a.ctx.hits.filter((h) => h.kind === "play")[0]; a.ctx.onclick(pb.x + 3, pb.y + 3);
  assert.strictEqual(a.ctx.V.play, 1); assert.ok(L.slots[k].fired);
});

test("loading a set with Play saved on does not start Live (no launch before Live is ready)", () => {
  const L = fakeLive(4), a = boot("p('play', 1);", L);
  assert.ok(L.slots.every((c) => c === null), "nothing made or fired at load");
  assert.strictEqual(a.ctx.V.play, 1, "armed: the space bar will start it");
});
