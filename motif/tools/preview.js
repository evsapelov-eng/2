// The panel (the same bundle the device loads) in node: an mgraphics shim and a small fake Live set
// (tracks / clip slots / clips) behind LiveAPI — for the tests and screenshots. NOT Max, NOT Live.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");
const { makeShim } = require("../tests/shim");
const ROOT = path.join(__dirname, "..");
function bundleText() {
  return cp.execFileSync("python3", ["-c", "import sys;sys.path.insert(0,'tools');import build_device as b;sys.stdout.write(b.bundle())"], { cwd: ROOT }).toString();
}
// a fake Live set: one track with `slots` clip slots, at path "live_set tracks 0"
function fakeLive(slots = 4) {
  const L = { tracks: [{ name: "1-MIDI" }], slots: [], playing: 0, tempo: 120, highlighted: "live_set tracks 0 clip_slots 0", scenes: slots, calls: [], observers: [] };
  // fire an observer like Live does: L.notify("tempo", 126)
  L.notify = (prop, v) => { for (const o of L.observers) if (o.property === prop && o.cb) o.cb([prop, v]); };
  for (let i = 0; i < slots; i++) L.slots.push(null);
  L.API = function (cb, p) {
    if (p === "this_device canonical_parent") p = "live_set tracks 0";
    if (p === "live_set view highlighted_clip_slot") p = L.highlighted;
    this.unquotedpath = p; this.path = '"' + p + '"';
    this.cb = cb; L.observers.push(this);
    const m = p.match(/^live_set tracks 0 clip_slots (\d+)( clip)?$/), tk = p.match(/^live_set tracks (\d+)$/);
    const T = tk ? L.tracks[+tk[1]] : null;
    this.get = (k) => {
      if (p === "live_set" && k === "is_playing") return [L.playing];
      if (p === "live_set" && k === "tempo") return [L.tempo];
      if (T && k === "name") return [T.name];
      if (T && k === "available_input_routing_types") return [JSON.stringify({ available_input_routing_types: [{ display_name: "All Ins", identifier: 1 }].concat(L.tracks.map((t, i) => ({ display_name: t.name, identifier: 100 + i }))) })];
      if (T && k === "available_input_routing_channels") return [JSON.stringify({ available_input_routing_channels: [{ display_name: "Pre FX", identifier: 1 }, { display_name: "Post FX", identifier: 2 }, { display_name: "Post Mixer", identifier: 3 }] })];
      if (T && k in T) return [T[k]];
      if (m && !m[2] && k === "has_clip") return [L.slots[+m[1]] ? 1 : 0];
      if (m && m[2]) return [L.slots[+m[1]][k]];
      return [0];
    };
    this.set = (k, v) => { if (m && m[2]) L.slots[+m[1]][k] = v; if (T) T[k] = v; L.calls.push(["set", p, k, v]); };
    this.getcount = (k) => (k === "clip_slots" ? L.slots.length : k === "tracks" ? L.tracks.length : 0);
    this.call = (fn, ...a) => {
      L.calls.push([fn, p].concat(a));
      if (p === "live_set" && fn === "create_scene") L.slots.push(null);
      else if (p === "live_set" && fn === "create_midi_track") L.tracks.splice(a[0], 0, { name: (a[0] + 1) + "-MIDI" });
      else if (m && !m[2] && fn === "create_clip") L.slots[+m[1]] = { name: "", notes: [], loop_end: a[0], end_marker: a[0], fired: false };
      else if (m && !m[2] && fn === "fire") { L.slots[+m[1]].fired = true; L.fires = (L.fires || 0) + 1; }
      else if (m && !m[2] && fn === "stop") { if (L.slots[+m[1]]) L.slots[+m[1]].fired = false; L.stops = (L.stops || 0) + 1; }
      else if (m && m[2] && fn === "remove_notes_extended") L.slots[+m[1]].notes = [];
      else if (m && m[2] && fn === "add_new_notes") L.slots[+m[1]].notes = a[0].notes.slice();
      else if (fn !== "create_scene") throw new Error("fake Live: unknown call " + fn + " on " + p);
    };
  };
  return L;
}
function boot(setup, live, noEcho) {
  const mg = makeShim(664, 169), out = [];
  const ctx = vm.createContext({ mgraphics: mg, post() {}, arrayfromargs: (args) => Array.prototype.slice.call(args), Task: function (f) { this.f = f; this.repeat = () => {}; this.cancel = () => {}; this.schedule = () => { ctx.__scheduled = this; }; } });
  // like the device: a value sent to a live.dial comes back as "p <name> <value>"
  ctx.outlet = (...a) => { out.push(a); if (!noEcho && a.length === 3 && ctx.V && Object.prototype.hasOwnProperty.call(ctx.V, a[1])) ctx.p(a[1], a[2]); };
  vm.runInContext("['tanh','sinh','cosh','log10','log2','sign','cbrt','hypot','trunc','fround','expm1','log1p','imul'].forEach(function (k) { delete Math[k]; });" +
    "delete Array.prototype.includes; delete Array.prototype.find; delete Array.prototype.fill; delete Array.prototype.findIndex; delete String.prototype.includes;" +
    "delete String.prototype.padStart; delete String.prototype.repeat; delete Object.assign; delete Object.entries; delete Object.values;", ctx);
  if (live) ctx.LiveAPI = live.API;
  vm.runInContext(bundleText(), ctx);
  mg.size = [ctx.W0, 169];
  if (setup) vm.runInContext(setup, ctx);
  // run the debounced clip writer now (Max would after 120 ms)
  const flush = () => { if (ctx.__scheduled) { const t = ctx.__scheduled; ctx.__scheduled = null; t.f(); } };
  return { ctx, mg, out, flush, svg() { mg.reset(); ctx.paint(); return mg.svg(); } };
}
module.exports = { boot, fakeLive, bundleText };
if (require.main === module) {
  const dir = process.argv[2] || ".";
  const shots = { motif_bass: "", motif_lead: "setp('part', 1); setp('style', 1); setp('variation', 0.6);", motif_stab: "setp('part', 2); setp('style', 0); setp('bars', 3);" };
  for (const k in shots) { const a = boot(shots[k]); fs.writeFileSync(path.join(dir, k + ".svg"), a.svg()); console.log(k, a.ctx.lastError || "ok"); }
}

// the editor window's jsui on its own (src/editor.js) — for the tests and screenshots
function bootEditor(w = 900, h = 420) {
  const mg = makeShim(w, h), out = [];
  const ctx = vm.createContext({ mgraphics: mg, post() {}, outlet: (...a) => out.push(a), Task: function () { this.repeat = () => {}; this.cancel = () => {}; } });
  ctx.arrayfromargs = (args) => Array.prototype.slice.call(args);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "src", "editor.js"), "utf8"), ctx);
  mg.size = [w, h];
  return { ctx, mg, out, svg() { mg.reset(); ctx.paint(); return mg.svg(); } };
}
// pass what the panel sends ("ed ...") into an editor
function feed(panel, editor) { for (const m of panel.out) { const a = Array.isArray(m[1]) ? m[1] : m.slice(1); if (a[0] === "ed") editor.ctx.ed.apply(null, a.slice(1)); } }
module.exports.bootEditor = bootEditor;
module.exports.feed = feed;
