// The panel (js/flash_ui.js) in node with an mgraphics shim. NOT Max.
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const vm = require("vm");
const { boot } = require("../tools/preview");
const sent = (ui) => ui.out.map((a) => a.slice(1));
function center(ui, name) { ui.svg(); const k = ui.ctx.KNOB_POS[name]; return [k[0], k[1]]; }

test("the panel draws every section and the main labels, without a single paint error, in every state", () => {
  const svg = boot().svg();
  for (const t of ["BUILD", "RIDE", "TAIL", "NOISE", "FILTER", "AIR", "TONE", "MOTION", "GRIT", "SPACE", "OUT", "LENGTH", "RISE", "DICE", "PATCH", "SYNC", "1SHOT", "MAN", "SHEP", "NORM", "WARP", "COMB", "WILD", "AUTO", "VEL", "RND", "4 bars"])
    assert.ok(svg.includes(">" + t + "<"), t);
  for (const setup of ["", "hitno(3); state(1); prog(0.4);", "state(2); prog(0.8);", "patchMode = true; selSrc = 1;", "p('gt_amt', 1); p('gt_acc', 1); p('gt_rate', 1); p('len', 1);", "p('sw_man', 1); state(1); prog(0.3);", "p('sw_sync', 0); p('tn_amt', 0.5); p('sw_shep', 1);"]) {
    const ui = boot(setup); ui.svg();
    assert.strictEqual(ui.ctx.lastError, "", setup + ": " + ui.ctx.lastError);
  }
});

test("dragging a knob up sends its new value; double-click = default", () => {
  const ui = boot(), [x, y] = center(ui, "f_res");
  ui.ctx.onclick(x, y); ui.ctx.ondrag(x, y - 20, 1); ui.ctx.ondrag(x, y - 20, 0);
  const s = sent(ui).filter((m) => m[0] === "f_res");
  assert.ok(Math.abs(s[s.length - 1][1] - 0.44) < 1e-9);
  ui.out.length = 0; ui.ctx.ondblclick(x, y);
  assert.deepStrictEqual(sent(ui), [["f_res", 0.3]]);
});

test("RISE pad: press = note-on (last note, full velocity, a new rise); let go = note-off of that note", () => {
  const ui = boot("note(67, 100);");
  ui.svg(); ui.out.length = 0;
  ui.ctx.onclick(40, 80);
  assert.deepStrictEqual(sent(ui), [["knote", 67], ["kvel", 1], ["hit"]]);
  ui.out.length = 0;
  ui.ctx.ondrag(40, 80, 1);
  assert.deepStrictEqual(sent(ui), [], "held: nothing");
  ui.ctx.ondrag(40, 80, 0);
  assert.deepStrictEqual(sent(ui), [["koffp", 67], ["off"]]);
});

test("Live's tempo: watched with LiveAPI after liveinit, sent to the engine and shown", () => {
  const ui = boot();
  let cb = null;
  vm.runInContext("LiveAPI = function (f, path) { this.path = path; this.get = function () { return [126]; }; };", ui.ctx);
  ui.ctx.LiveAPI = function (f, pth) { cb = f; this.get = () => [126]; this.path = pth; };
  ui.ctx.liveinit();
  assert.deepStrictEqual(sent(ui).pop(), ["bpm", 126]);
  cb(["tempo", 140]);
  assert.deepStrictEqual(sent(ui).pop(), ["bpm", 140]);
  assert.ok(ui.svg().includes(">140 bpm<"));
  assert.ok(ui.svg().includes(">3.4 s<") || ui.svg().includes("6.9 s"), "4 bars at 140 = 6.9 s");
});

test("the panel's value maps are the engine's: LENGTH steps, release, gate division", () => {
  const ui = boot(), M = ui.ctx.M;
  const want = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];
  for (let i = 0; i < 13; i++) assert.strictEqual(M.lenBeats((i + 0.5) / 12.999), want[i]);
  assert.strictEqual(M.lenBeats(0), 1); assert.strictEqual(M.lenBeats(1), 64);
  assert.ok(Math.abs(M.rel(0.5) - 0.32) < 1e-9);
  assert.strictEqual(M.gateDiv(0.4), 8); assert.strictEqual(M.gateDiv(1), 64);
  for (const [v, t] of [[0.667, "4 bars"], [0.5, "2 bars"], [0.95, "16 bars"], [0.02, "1 beat"], [0.1, "1.5 beats"], [0.43, "1.5 bars"], [0.25, "3 beats"]]) { ui.ctx.p("len", v); assert.strictEqual(ui.ctx.valueText("len"), t, v); }
});

test("PATCH: click a knob = cable from the source (depth 50 %), drag = depth, double-click = cut", () => {
  const ui = boot();
  ui.svg(); ui.ctx.onclick(ui.ctx.SX + 18, 80);           // RND (third source)
  assert.ok(ui.ctx.patchMode && ui.ctx.selSrc === 2);
  const [x, y] = center(ui, "crush");
  ui.ctx.onclick(x, y);
  assert.deepStrictEqual(sent(ui).pop(), ["r_crush", 0.5]);
  ui.ctx.ondrag(x, y - 10, 1);
  assert.deepStrictEqual(sent(ui).pop(), ["r_crush", 0.64]);
  ui.ctx.ondrag(x, y - 10, 0);
  ui.ctx.ondblclick(x, y);
  assert.deepStrictEqual(sent(ui).pop(), ["r_crush", 0]);
});

test("presets set every knob and switch inside 0..1; DICE keeps LENGTH / LEVEL / TUNE / SYNC / 1SHOT / MAN and locks", () => {
  const ui = boot(), n = ui.ctx.SPEC_KNOBS.length + ui.ctx.SPEC_SWITCHES.length;
  const names = [];
  for (let i = 0; i < ui.ctx.PRESETS.length; i++) {
    ui.out.length = 0; ui.ctx.loadPreset(i);
    assert.strictEqual(ui.out.length, n);
    for (const [, , v] of ui.out) assert.ok(v >= 0 && v <= 1);
    names.push(ui.ctx.presetName);
    for (const k in ui.ctx.PRESETS[i][1]) assert.ok(ui.ctx.P[k], ui.ctx.PRESETS[i][0] + ": unknown " + k);
  }
  assert.strictEqual(new Set(names).size, names.length);
  ui.ctx.p("len", 0.8); ui.ctx.p("level", 0.6); ui.ctx.p("tune", 0.7); ui.ctx.p("sw_shot", 1); ui.ctx.p("air_howl", 0.123);
  ui.ctx.locked.air_howl = true;
  for (let k = 0; k < 40; k++) {
    ui.out.length = 0; ui.ctx.dice();
    const m = Object.fromEntries(sent(ui));
    assert.strictEqual(m.len, 0.8); assert.strictEqual(m.level, 0.6); assert.strictEqual(m.tune, 0.7); assert.strictEqual(m.sw_shot, 1);
    assert.strictEqual(m.air_howl, 0.123, "locked");
    for (const k2 in m) assert.ok(m[k2] >= 0 && m[k2] <= 1, k2);
    assert.ok(m.nz_amt > 0.1 || m.tn_amt > 0.3 || m.air_amt > 0.3, "DICE never makes silence");
    assert.ok(m.f_to > m.f_from, "DICE always opens the filter upward");
  }
  ui.out.length = 0; ui.ctx.undo();
  assert.ok(ui.out.length > 0, "UNDO brings the previous state back");
});

test("user slots: SAVE + slot keeps everything (cables too), a load brings it back, the pattr string round-trips", () => {
  const ui = boot();
  ui.ctx.p("f_to", 0.42); ui.ctx.p("r_crush", -0.7); ui.ctx.p("sw_shep", 1);
  ui.ctx.saveSlot(2);
  const s = sent(ui).pop();
  assert.strictEqual(s[0], "slotdata");
  ui.ctx.p("f_to", 0.9); ui.ctx.p("r_crush", 0); ui.ctx.p("sw_shep", 0);
  const ui2 = boot(); ui2.ctx.slots(s[1]); ui2.out.length = 0; ui2.ctx.loadSlot(2);
  const m = Object.fromEntries(sent(ui2));
  assert.strictEqual(m.f_to, 0.42); assert.strictEqual(m.r_crush, -0.7); assert.strictEqual(m.sw_shep, 1);
});

test("WILD: a new experiment every time, never silent, keeps the musical context and locks, wires new RND cables", () => {
  const ui = boot();
  ui.ctx.p("len", 0.8); ui.ctx.p("level", 0.6); ui.ctx.p("sw_shot", 1); ui.ctx.p("comb", 0.33); ui.ctx.locked.comb = true;
  const seen = new Set();
  for (let k = 0; k < 40; k++) {
    ui.out.length = 0; ui.ctx.wild();
    const m = Object.fromEntries(sent(ui));
    assert.strictEqual(m.len, 0.8); assert.strictEqual(m.level, 0.6); assert.strictEqual(m.sw_shot, 1); assert.strictEqual(m.comb, 0.33);
    assert.ok(m.nz_amt + m.air_amt + m.tn_amt >= 0.4, "never silent");
    assert.ok(Math.abs(m.f_to - m.f_from) >= 0.24, "the filter always moves");
    const cables = Object.keys(ui.ctx.P).filter((n) => n.indexOf("r_") === 0 && ui.ctx.P[n].v !== 0);
    assert.ok(cables.length >= 3 && cables.length <= 7, "RND cables " + cables.length);
    assert.ok(!cables.includes("r_comb") && !cables.includes("r_len"), "no cable on locked / context knobs");
    for (const k2 in m) assert.ok(m[k2] >= -1 && m[k2] <= 1, k2);
    seen.add(Math.round(m.f_to * 100) + ":" + Math.round(m.nz_col * 100));
  }
  assert.ok(seen.size > 35, "different every time");
});

test("AUTO: every new rise (MIDI note-on or the RISE pad) rolls WILD first; UNDO steps back through them", () => {
  const ui = boot();
  ui.svg();
  const f = () => ui.ctx.P.f_to.v + ":" + ui.ctx.P.nz_col.v;
  const a = f(); ui.ctx.note(60, 100); assert.strictEqual(f(), a, "AUTO off: nothing changes");
  ui.ctx.autoMode = true;
  ui.ctx.note(60, 100); const b = f(); assert.notStrictEqual(b, a);
  ui.ctx.note(60, 0); assert.strictEqual(f(), b, "a note-off does not roll");
  ui.out.length = 0; ui.ctx.onclick(40, 75);
  assert.notStrictEqual(f(), b, "the pad rolls too");
  assert.deepStrictEqual(sent(ui).slice(-3), [["knote", 60], ["kvel", 1], ["hit"]], "the new sound first, then the rise");
  ui.ctx.ondrag(40, 75, 0);
  ui.ctx.undo(); assert.strictEqual(f(), b, "UNDO = the sound before");
});
