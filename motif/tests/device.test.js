// The device: the generated patch (static) and the panel writing clips into a FAKE Live set (tools/preview.js).
// NOT Max, NOT Live: proves the wiring and the logic of the LiveAPI calls.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), cp = require("child_process");
const { boot, fakeLive, bundleText } = require("../tools/preview");
const M = require("../src/core.js");
const ROOT = path.join(__dirname, "..");
cp.execFileSync("python3", [path.join(ROOT, "tools", "build_device.py")]);
const pat = JSON.parse(fs.readFileSync(path.join(ROOT, "max", "motif_main.maxpat"), "utf8")).patcher;
const boxes = Object.fromEntries(pat.boxes.map((b) => [b.box.id, b.box]));
const one = (t) => { const r = pat.boxes.map((b) => b.box).filter((b) => b.text === t); assert.strictEqual(r.length, 1, t); return r[0]; };
const links = (from, o) => pat.lines.map((l) => l.patchline).filter((l) => l.source[0] === from.id && l.source[1] === o).map((l) => boxes[l.destination[0]]);
const ui = pat.boxes.map((b) => b.box).find((b) => b.maxclass === "jsui");

test("patch: MIDI passes through (midiin -> midiout); every setting is a Live parameter that reports to the panel", () => {
  assert.ok(links(one("midiin"), 0).includes(one("midiout")));
  const spec = JSON.parse(cp.execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'tools');import spec;print(json.dumps(spec.SPEC))"], { cwd: ROOT }));
  const dials = pat.boxes.map((b) => b.box).filter((b) => b.maxclass === "live.dial");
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
  const a = boot("setp('part', 1); setp('style', 2); setp('density', 0.7); setp('seed', 777); setp('key', 3);");
  const want = M.generate({ part: 1, style: 2, density: 0.7, seed: 777, key: 3, scale: 0, oct: 0, bars: 4, variation: 0.5, gate: 0.5, accent: 0.5, swing: 0, prob: 0 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.ctx.gen.notes)), want.notes);
});

test("WRITE: a new clip in the selected empty slot, length = bars, all the notes, named; fired only while Live plays", () => {
  const L = fakeLive(4); L.highlighted = "live_set tracks 0 clip_slots 2";
  const a = boot("liveinit();", L);
  a.ctx.writeNew();
  const c = L.slots[2];
  assert.ok(c, "slot 3");
  assert.strictEqual(c.loop_end, 16);
  assert.strictEqual(c.notes.length, a.ctx.gen.notes.length);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.notes[0])), { pitch: a.ctx.gen.notes[0].pitch, start_time: a.ctx.gen.notes[0].start, duration: a.ctx.gen.notes[0].dur, velocity: a.ctx.gen.notes[0].vel, mute: 0, probability: 1 });
  assert.ok(/^BASS MINIMAL A minor #1$/.test(c.name), c.name);
  assert.strictEqual(c.fired, false, "transport stopped: not fired");
  L.playing = 1; L.highlighted = "live_set tracks 0 clip_slots 2";
  a.ctx.writeNew();
  assert.ok(L.slots[0] && L.slots[0].fired, "selected slot full -> the first empty one, fired while playing");
});

test("WRITE with every slot full makes a new scene", () => {
  const L = fakeLive(2); L.slots = [{ notes: [] }, { notes: [] }];
  const a = boot("liveinit();", L);
  a.ctx.writeNew();
  assert.ok(L.calls.some((c) => c[0] === "create_scene"));
  assert.strictEqual(L.slots.length, 3); assert.ok(L.slots[2].notes.length > 0);
});

test("LINK: after WRITE, every change rewrites that clip (notes, name, length); LINK off = the clip stays", () => {
  const L = fakeLive(4);
  const a = boot("liveinit();", L);
  a.ctx.writeNew();
  const before = JSON.stringify(L.slots[0].notes);
  a.ctx.setp("variation", 0.9); a.flush();
  assert.notStrictEqual(JSON.stringify(L.slots[0].notes), before, "rewritten");
  assert.strictEqual(L.slots[0].notes.length, a.ctx.gen.notes.length);
  a.ctx.setp("bars", 3); a.flush();
  assert.strictEqual(L.slots[0].loop_end, 32, "8 bars");
  assert.strictEqual(L.slots[0].end_marker, 32);
  a.ctx.setp("link", 0); const kept = JSON.stringify(L.slots[0].notes);
  a.ctx.setp("density", 1); a.flush();
  assert.strictEqual(JSON.stringify(L.slots[0].notes), kept, "LINK off");
});

test("LINK: if the clip was deleted, nothing is written anywhere and the panel says so", () => {
  const L = fakeLive(4);
  const a = boot("liveinit();", L);
  a.ctx.writeNew(); L.slots[0] = null;
  a.ctx.setp("density", 0.9); a.flush();
  assert.strictEqual(a.ctx.target, -1);
  assert.ok(/gone/.test(a.ctx.status));
  assert.ok(L.slots.every((x) => x === null));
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
test("patch: metro 16n (transport-locked) -> transport -> 16th step -> % length -> coll -> gate -> pipe -> makenote -> midiformat -> midiout", () => {
  const met = one("metro 16n @quantize 16n @active 1"), trp = one("transport");
  assert.ok(links(met, 0).includes(trp));
  const pk = links(trp, 0)[0]; for (let i = 0; i < 4; i++) assert.ok(links(trp, i).includes(pk));
  const ex = links(pk, 0)[0]; assert.ok(/^expr /.test(ex.text));
  const md = links(ex, 0)[0]; assert.strictEqual(md.text, "% 64");
  const tii = links(md, 0)[0], seq = one("coll motif_seq");
  assert.ok(links(tii, 0).includes(seq) && links(tii, 1).some((b) => b.text === "prepend pos" && links(b, 0).includes(ui)));
  const gt = links(seq, 0)[0]; assert.strictEqual(gt.text, "gate 1 1");
  const up = links(links(gt, 0)[0], 0)[0]; assert.strictEqual(up.text, "unpack 0 0 0 0 0");
  const pp = one("pipe 0 0 0"); for (let i = 1; i < 4; i++) assert.ok(links(up, i).includes(pp));
  // PROBABILITY: the chance (outlet 4, first) -> t b i -> random 100 < chance -> this note's gate; the pitch passes it
  const tb = links(up, 4)[0]; assert.strictEqual(tb.text, "t b i");
  const lt = links(tb, 1)[0], rnd = links(tb, 0)[0]; assert.strictEqual(lt.text, "< 100"); assert.strictEqual(rnd.text, "random 100");
  assert.ok(links(rnd, 0).includes(lt));
  const ng = links(lt, 0)[0]; assert.ok(links(up, 0).includes(ng) && links(ng, 0).includes(pp));
  const mk = one("makenote 100 100"); for (let i = 0; i < 3; i++) assert.ok(links(pp, i).includes(mk));
  const mf = links(links(mk, 0)[0], 0)[0]; assert.strictEqual(mf.text, "midiformat");
  assert.ok(links(mf, 0).includes(one("midiout")));
  const rt2 = one("route seq len open flush ed openeditor editsdata");
  assert.ok(links(rt2, 0).includes(seq) && links(rt2, 1).includes(md) && links(rt2, 2).includes(gt));
  // the expr: bar 2, beat 3, the 2nd 16th = (2-1)*16 + (3-1)*4 + 1 = 25 (units 120 of 480)
  const f = ex.text.slice(5).replace(/\$i1/g, 2).replace(/\$i2/g, 3).replace(/\$f3/g, 120.).replace(/\$i4/g, 480).replace(/int\(/g, "Math.floor(");
  assert.strictEqual(eval(f), 25);
});

const seqMsgs = (a) => a.out.filter((m) => m[1] === "seq" || (Array.isArray(m[1]) && m[1][0] === "seq")).map((m) => (Array.isArray(m[1]) ? m[1] : m.slice(1)));
test("the panel fills the coll: every note as pitch, velocity, length (ms at Live's tempo), swing delay (ms)", () => {
  const L = fakeLive(4), a = boot("liveinit(); setp('swing', 1); setp('density', 1);", L);
  a.out.length = 0; a.ctx.sendSeq();
  const msgs = seqMsgs(a), stores = msgs.filter((m) => m[1] === "store");
  assert.deepStrictEqual(msgs[0], ["seq", "clear"]);
  const g = a.ctx.gen, n = Array.from(g.notes).filter((x) => x.step % 2 === 1)[0];
  const st = stores.find((m) => m[2] === n.step);
  assert.ok(st, "step " + n.step);
  const k = st.indexOf(n.pitch, 3);
  assert.strictEqual(st[k + 1], n.vel);
  assert.strictEqual(st[k + 2], Math.round(n.dur * 500), "120 BPM: a beat = 500 ms");
  assert.strictEqual(st[k + 3], Math.round((n.start - n.step * 0.25) * 500), "swing 75 %: 62.5 ms late");
  assert.ok(a.out.some((m) => m[1] === "len" && m[2] === 64));
  // the tempo changes: the lengths follow
  a.out.length = 0; L.notify("tempo", 60);
  const st2 = seqMsgs(a).find((m) => m[1] === "store" && m[2] === n.step);
  assert.strictEqual(st2[st2.indexOf(n.pitch, 3) + 2], Math.round(n.dur * 1000));
});

test("Play: the gate is open while Play is on; a clip playing on the track closes it (no doubling); notes are flushed", () => {
  const L = fakeLive(4), a = boot("liveinit();", L);
  const last = (k) => a.out.filter((m) => m[1] === k).pop();
  // ("open" is the playback gate; "play" is the Play parameter itself)
  a.ctx.sendGate();
  assert.strictEqual(a.ctx.playing(), true);
  L.notify("playing_slot_index", 2);
  assert.deepStrictEqual(last("open").slice(1), ["open", 0]);
  assert.ok(last("flush"), "notes stopped");
  assert.ok(/clip plays/.test(a.ctx.status));
  L.notify("playing_slot_index", -1);
  assert.deepStrictEqual(last("open").slice(1), ["open", 1]);
  a.ctx.setp("play", 0);
  assert.deepStrictEqual(last("open").slice(1), ["open", 0]);
  a.out.length = 0; L.notify("is_playing", 0);
  assert.ok(last("flush"), "transport stop = all notes off");
});

test("the panel shows Live's tempo and a Play toggle — no suggested tempo, no groove label", () => {
  const L = fakeLive(4); L.tempo = 123.5;
  const a = boot("liveinit();", L), svg = a.svg();
  assert.ok(svg.includes(">123.5 BPM<") && svg.includes(">Play<"));
  assert.ok(!svg.includes(">Groove<") && !/124-130/.test(svg));
});

test("no panel message name is also a parameter name (the patch routes parameters first)", () => {
  const spec = JSON.parse(cp.execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'tools');import spec;print(json.dumps([s[0] for s in spec.SPEC]))"], { cwd: ROOT }));
  for (const m of ["seq", "len", "open", "flush", "pos"]) assert.ok(!spec.includes(m), m);
});

// ---------- v0.3: the panel does not wait for Live; your notes; the editor window ----------
const { bootEditor, feed } = require("../tools/preview");
test("NEW / knobs change the pattern at once, even if the live.dial never reports back", () => {
  const a = boot("", null, true);
  const before = JSON.stringify(a.ctx.gen.notes);
  a.ctx.newSeed();
  assert.notStrictEqual(JSON.stringify(a.ctx.gen.notes), before, "a new pattern without the echo");
  assert.ok(a.out.some((m) => m[1] === "seed"), "the seed still goes to its Live parameter");
  const s = a.ctx.V.seed; assert.ok(s >= 1 && s <= 30000);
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
  assert.ok(a.out.some((m) => Array.isArray(m[1]) && m[1][0] === "seq" && m[1][2] === step && m[1].indexOf(pitch, 3) > 0));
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
  const edp = one("p motif_editor"), pc = one("pcontrol"), rt2 = one("route seq len open flush ed openeditor editsdata");
  assert.ok(links(pc, 0).includes(edp));
  assert.ok(links(edp, 0).includes(ui));
  const ejs = edp.patcher.boxes.map((b) => b.box).find((b) => b.maxclass === "jsui");
  assert.ok(/^motif_editor_\d+_\d+_\d+\.js$/.test(ejs.filename));
  assert.ok(links(links(rt2, 4)[0], 0).includes(edp), "ed -> prepend ed -> editor");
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
  // the player and the clip get the shifted pattern
  a.out.length = 0; a.ctx.sendSeq();
  const st = Array.from(a.ctx.gen.notes)[0].step;
  assert.ok(a.out.some((m) => Array.isArray(m[1]) && m[1][1] === "store" && m[1][2] === st));
  // NEW starts again from 0
  a.ctx.newSeed(); assert.strictEqual(a.ctx.V.shift, 0);
});

test("PROBABILITY reaches the player (a chance % per note) and the clip (Live's note probability)", () => {
  const L = fakeLive(4), a = boot("liveinit(); setp('prob', 0.9); setp('density', 0.8);", L);
  a.out.length = 0; a.ctx.sendSeq();
  const stores = a.out.filter((m) => Array.isArray(m[1]) && m[1][1] === "store").map((m) => m[1].slice(3));
  for (const v of stores) { assert.strictEqual(v.length % 5, 0); for (let i = 4; i < v.length; i += 5) assert.ok(v[i] >= 2 && v[i] <= 100); }
  assert.ok(stores.some((v) => { for (let i = 4; i < v.length; i += 5) if (v[i] < 60) return true; return false; }));
  a.ctx.writeNew();
  assert.ok(L.slots[0].notes.some((n) => n.probability < 0.6), "clip notes carry their probability");
  a.ctx.setp("prob", 0); a.flush();
  assert.ok(L.slots[0].notes.every((n) => n.probability === 1), "0 = every note plays");
  const svg = a.svg(); assert.ok(svg.includes(">Probability<") && svg.includes(">Shift<") && !svg.includes(">Slide<"));
});
