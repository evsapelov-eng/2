// The generated Max patch (tools/build_device.py): MIDI path, parameters, gen~ codebox. Static checks — NOT Max.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs"), path = require("path"), cp = require("child_process");
const ROOT = path.join(__dirname, "..");
cp.execFileSync("python3", [path.join(ROOT, "tools", "build_device.py")]);
const pat = JSON.parse(fs.readFileSync(path.join(ROOT, "max", "flash_main.maxpat"), "utf8")).patcher;
const boxes = Object.fromEntries(pat.boxes.map((b) => [b.box.id, b.box]));
const byText = (t) => pat.boxes.map((b) => b.box).filter((b) => b.text === t);
const one = (t) => { const r = byText(t); assert.strictEqual(r.length, 1, t); return r[0]; };
const links = (from, outlet) => pat.lines.map((l) => l.patchline).filter((l) => l.source[0] === from.id && l.source[1] === outlet).map((l) => boxes[l.destination[0]]);
const spec = JSON.parse(cp.execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,'tools');import spec;print(json.dumps({'k':[k[0] for k in spec.KNOBS],'s':[s[0] for s in spec.SOURCES],'w':[s[0] for s in spec.SWITCHES],'d':spec.depth_names()}))"], { cwd: ROOT }));
const ui = pat.boxes.map((b) => b.box).find((b) => b.maxclass === "jsui");

test("note-on: velocity, then the note, then a new rise number -> gen~ (and the panel)", () => {
  const mp = one("midiparse"), sn = byText("stripnote")[0], gen = one("gen~");
  assert.ok(links(one("midiin"), 0).includes(mp));
  assert.ok(links(mp, 0).includes(sn));
  assert.strictEqual(links(links(sn, 1)[0], 0)[0].text, "prepend kvel");
  const tbi = links(sn, 0)[0];
  assert.strictEqual(tbi.text, "t b i");
  assert.strictEqual(links(tbi, 1)[0].text, "prepend knote");    // right outlet fires first: the note before the rise
  const cnt = links(tbi, 0)[0], inc = links(cnt, 0)[0];
  assert.strictEqual(cnt.text, "i"); assert.strictEqual(inc.text, "+ 1");
  assert.ok(links(inc, 0).some((b) => b.text === "prepend ktrig" && links(b, 0).includes(gen)));
  assert.ok(links(inc, 0).some((b) => b.text === "prepend hitno" && links(b, 0).includes(ui)));
});

test("note-off: (pitch 0) -> zl rev -> route 0 -> the pitch, then a new koffn -> gen~", () => {
  const mp = one("midiparse"), zr = one("zl rev"), r0 = one("route 0"), gen = one("gen~");
  assert.ok(links(mp, 0).includes(zr));
  assert.ok(links(zr, 0).includes(r0));
  const tbo = links(r0, 0)[0];
  assert.strictEqual(tbo.text, "t b i");
  assert.strictEqual(links(tbo, 1)[0].text, "prepend koffp");
  assert.ok(links(links(tbo, 1)[0], 0).includes(gen));
  const cnt = links(tbo, 0)[0], inc = links(cnt, 0)[0];
  assert.strictEqual(cnt.text, "i");
  assert.ok(links(inc, 0).some((b) => b.text === "prepend koffn" && links(b, 0).includes(gen)));
});

test("the RISE pad, the tempo and the slots: panel -> route -> gen~ / counters / pattr", () => {
  const rt2 = one("route knote kvel hit koffp off bpm slotdata"), gen = one("gen~");
  const via = (i, t) => { const b = links(rt2, i)[0]; assert.strictEqual(b.text, t); assert.ok(links(b, 0).includes(gen), t); };
  via(0, "prepend knote"); via(1, "prepend kvel"); via(3, "prepend koffp"); via(5, "prepend bpm");
  assert.strictEqual(links(links(rt2, 2)[0], 0)[0].text, "+ 1", "hit -> the rise counter");
  assert.ok(links(links(links(rt2, 4)[0], 0)[0], 0).some((b) => b.text === "prepend koffn"), "off -> the note-off counter");
  const ltd = one("live.thisdevice"), df = links(ltd, 0)[0], msg = links(df, 0)[0];
  assert.strictEqual(df.text, "deferlow");
  assert.strictEqual(msg.text, "liveinit");
  assert.ok(links(msg, 0).includes(ui), "LiveAPI is started only after live.thisdevice");
  const ps = one("pattr flash_slots");
  assert.strictEqual(ps.saved_attribute_attributes.valueof.parameter_type, 3);
  assert.ok(links(ps, 0).includes(ui));
  assert.ok(links(links(rt2, 6)[0], 0).includes(ps));
});

test("gen~ -> plugout~; progress and state go to the panel", () => {
  const gen = one("gen~"), out = one("plugout~");
  assert.ok(links(gen, 0).includes(out) && links(gen, 1).includes(out));
  const sp = links(gen, 2).find((b) => b.text === "snapshot~ 33"), ss = links(gen, 3).find((b) => b.text === "snapshot~ 33");
  assert.strictEqual(links(sp, 0)[0].text, "prepend prog");
  assert.strictEqual(links(ss, 0)[0].text, "prepend state");
  assert.strictEqual(byText("plugin~").length, 0, "an instrument has no audio input");
});

test("every knob, switch, source amount and cable depth is a Live parameter with the engine's default", () => {
  const code = fs.readFileSync(path.join(ROOT, "gen", "flash.genexpr"), "utf8");
  const dials = pat.boxes.map((b) => b.box).filter((b) => b.maxclass === "live.dial");
  const names = spec.k.concat(spec.s, spec.d);
  assert.strictEqual(dials.length, names.length);
  for (const n of names) {
    const d = dials.find((x) => x.varname === n); assert.ok(d, n);
    const m = code.match(new RegExp("Param " + n + "\\(([-\\d.]+)")); assert.ok(m, "Param " + n);
    assert.strictEqual(d.saved_attribute_attributes.valueof.parameter_initial[0], +m[1], n);
    assert.ok(links(d, 0).some((b) => b.text === "prepend " + n), n + " -> gen~");
  }
  const toggles = pat.boxes.map((b) => b.box).filter((b) => b.maxclass === "live.toggle").map((b) => b.varname).sort();
  assert.deepStrictEqual(toggles, spec.w.slice().sort());
  const longs = pat.boxes.map((b) => b.box).filter((b) => b.saved_attribute_attributes).map((d) => d.saved_attribute_attributes.valueof.parameter_longname);
  assert.strictEqual(new Set(longs).size, longs.length, "unique Live names");
});

test("gen~ codebox holds the engine (ASCII, no comments); the panel is a versioned jsui as wide as it draws", () => {
  const gen = one("gen~"), cb = gen.patcher.boxes.find((b) => b.box.maxclass === "codebox").box;
  assert.ok(/^[\x00-\x7f]*$/.test(cb.code) && !/\/\//.test(cb.code));
  assert.ok(cb.code.includes("Param ktrig(0);") && cb.code.includes("Param bpm(120"));
  assert.ok(cb.code.length < 32000, "codebox text " + cb.code.length + " (FLOCK: keep it under 32767)");
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"))).version.replace(/\./g, "_");
  assert.strictEqual(ui.filename, "flash_ui_" + v + ".js");
  const W = require("../tools/preview").boot().ctx.W0;
  assert.deepStrictEqual(ui.presentation_rect, [0, 0, W, 169]);
  assert.strictEqual(pat.devicewidth, W);
});

test("the .amxd container says instrument ('iiii')", () => {
  const b = cp.execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'tools');import build_device as d;sys.stdout.buffer.write(d.amxd_bytes({'patcher':{}})[:12])"], { cwd: ROOT });
  assert.strictEqual(b.toString("latin1"), "ampf\x04\x00\x00\x00iiii");
});
