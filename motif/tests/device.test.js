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
  const want = M.generate({ part: 1, style: 2, density: 0.7, seed: 777, key: 3, scale: 0, oct: 0, bars: 4, variation: 0.3, gate: 0.5, accent: 0.5, swing: 0.25, slide: 0 });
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
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.notes[0])), { pitch: a.ctx.gen.notes[0].pitch, start_time: a.ctx.gen.notes[0].start, duration: a.ctx.gen.notes[0].dur, velocity: a.ctx.gen.notes[0].vel, mute: 0 });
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
