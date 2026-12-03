// MOTIF — panel + clip writer for [jsui] (mgraphics, ES5). Concatenated after src/core.js by tools/build_device.py.
// Every setting lives in a hidden live.dial (a Live parameter: saved with the set, automatable). The panel sends
// "<name> <value>" to it and gets "p <name> <value>" back. "liveinit" (after live.thisdevice) enables LiveAPI.
// The device writes MIDI CLIPS into its own track (Session view): WRITE = a new clip in the selected empty slot
// (or the first empty one); LINK on = every change rewrites that clip at once, so you hear it while it loops.

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;
inlets = 1;
outlets = 1;

// <SPEC>
// </SPEC>

var W0 = 664, H0 = 169;
// the palette of Live's dark theme: greys + one accent (orange) for "on" and for values; nothing else is coloured
var C = { bg: [0.155, 0.155, 0.155, 1], well: [0.095, 0.095, 0.095, 1], field: [0.115, 0.115, 0.115, 1],
  ctl: [0.235, 0.235, 0.235, 1], ctlHi: [0.285, 0.285, 0.285, 1], edge: [0.07, 0.07, 0.07, 1], rule: [0.215, 0.215, 0.215, 1],
  ink: [0.90, 0.90, 0.90, 1], label: [0.63, 0.63, 0.63, 1], dim: [0.42, 0.42, 0.42, 1], faint: [0.30, 0.30, 0.30, 1],
  accent: [1.0, 0.63, 0.23, 1], accentDk: [0.62, 0.36, 0.10, 1], onInk: [0.10, 0.10, 0.10, 1], warn: [1.0, 0.42, 0.38, 1] };
var V = {};                                  // current values by name
(function () { for (var i = 0; i < SPEC.length; i++) V[SPEC[i].n] = SPEC[i].d; })();
function specOf(n) { for (var i = 0; i < SPEC.length; i++) if (SPEC[i].n === n) return SPEC[i]; return null; }

var gen = null, dirty = true, hits = [], drag = null, hover = null, scaleF = 1;
var status = "Write puts the pattern into a new clip", statusCol = C.label;
var seedHist = [];
var live = false;

function opts() {
  return { part: V.part, style: V.style, key: V.key, scale: V.scale, oct: V.oct - 2, bars: MOTIF.BARS[V.bars], density: V.density,
    variation: V.variation, gate: V.gate, accent: V.accent, swing: V.swing, prob: V.prob, seed: V.seed, mut: V.mut };
}
function regen() { gen = MOTIF.generate(opts()); applyEdits(gen); applyShift(gen); dirty = true; sendSeq(); sendEditor(); }

// ---------- SHIFT: the whole pattern moved by n sixteenths, round the loop (the arrows under the dials) ----------
// Your edits are kept in the pattern's own steps: a click on the shown (shifted) grid is moved back first.
function shiftN() { var t = gen ? gen.length * 4 : 64; return ((V.shift % t) + t) % t; }
function base(step) { var t = gen.length * 4; return ((step - shiftN()) % t + t) % t; }
function applyShift(g) {
  var t = g.length * 4, sh = shiftN(), i;
  if (!sh) return;
  for (i = 0; i < g.notes.length; i++) {
    var n = g.notes[i], st = (n.step + sh) % t;
    var start = st * 0.25 + (st % 2 === 1 ? 0.125 * V.swing : 0);   // the swing belongs to the new place
    n.step = st; n.start = Math.round(start * 10000) / 10000;
    if (n.start + n.dur > g.length) n.dur = Math.max(0.03, Math.round((g.length - n.start) * 10000) / 10000);
  }
  g.notes.sort(function (x, y) { return x.start - y.start || x.pitch - y.pitch; });
}
function nudge(d) { var t = gen.length * 4; setp("shift", ((V.shift + d) % t + t) % t); flash(d < 0 ? "left" : "right"); }

// ---------- YOUR NOTES: edits on top of the generated pattern ----------
// ED.add = notes you placed {pitch, step, len (16ths), vel}; ED.del = generated notes you removed ("pitch@step").
// Knob changes keep the edits (a removed note stays removed if the new pattern has it; your notes stay);
// NEW and "Clear" drop them. They are saved with the Live set (a [pattr]: "editsdata" out, "edits" back).
var ED = { add: [], del: {} };
function nkey(pitch, step) { return pitch + "@" + step; }
function applyEdits(g) {
  var out = [], have = {}, total = g.length * 4, i;
  for (i = 0; i < g.notes.length; i++) { var n = g.notes[i]; if (!ED.del[nkey(n.pitch, n.step)]) { out.push(n); have[nkey(n.pitch, n.step)] = 1; } }
  for (i = 0; i < ED.add.length; i++) {
    var a = ED.add[i];
    if (a.step >= total || have[nkey(a.pitch, a.step)]) continue;
    var start = a.step * 0.25 + (a.step % 2 === 1 ? 0.125 * V.swing : 0), dur = Math.min(a.len * 0.25 * 0.92, g.length - start);
    out.push({ pitch: a.pitch, start: start, dur: Math.max(0.03, dur), vel: a.vel, step: a.step, ghost: false, user: true });
  }
  out.sort(function (x, y) { return x.start - y.start || x.pitch - y.pitch; });
  g.notes = out;
}
function noteAt(pitch, step) {   // the note that sounds at this cell (its start step), or null
  for (var i = 0; i < gen.notes.length; i++) { var n = gen.notes[i]; if (n.pitch === pitch && n.step <= step && step < n.step + Math.max(1, Math.round(n.dur * 4))) return n; }
  return null;
}
function edited() { regen(); saveEdits(); scheduleWrite(); }
function edadd(pitch, step, len) {
  pitch = +pitch; step = +step; len = Math.max(1, +len || 1);
  if (pitch < 0 || pitch > 127 || step < 0 || step >= gen.length * 4 || noteAt(pitch, step)) return;
  step = base(step);
  delete ED.del[nkey(pitch, step)];
  ED.add.push({ pitch: pitch, step: step, len: len, vel: 100 });
  edited();
}
function edlen(pitch, step, len) {   // a note you placed gets longer / shorter while you drag
  var shown = +step; step = base(shown);
  for (var i = 0; i < ED.add.length; i++) if (ED.add[i].pitch === +pitch && ED.add[i].step === +step) { var l = Math.max(1, Math.min(+len, gen.length * 4 - shown)); if (l !== ED.add[i].len) { ED.add[i].len = l; edited(); } return; }
}
function eddel(pitch, step) {
  pitch = +pitch; step = base(+step);
  for (var i = 0; i < ED.add.length; i++) if (ED.add[i].pitch === pitch && ED.add[i].step === step) { ED.add.splice(i, 1); edited(); return; }
  ED.del[nkey(pitch, step)] = 1;
  edited();
}
function edclear() { ED = { add: [], del: {} }; edited(); }
function hasEdits() { if (ED.add.length) return true; for (var k in ED.del) return true; return false; }
// the edits as one symbol for the [pattr]: "a" + "pitch.step.len.vel" list "," + "|" + removed "pitch.step" list
function encodeEdits() {
  var a = [], d = [], i, k;
  for (i = 0; i < ED.add.length; i++) a.push([ED.add[i].pitch, ED.add[i].step, ED.add[i].len, ED.add[i].vel].join("."));
  for (k in ED.del) d.push(k.replace("@", "."));
  return "e" + a.join(",") + "|" + d.join(",");
}
function decodeEdits(str) {
  var e = { add: [], del: {} }; str = String(str || "");
  if (str.charAt(0) !== "e") return e;
  var parts = str.slice(1).split("|"), i;
  var a = parts[0] ? parts[0].split(",") : [], d = parts[1] ? parts[1].split(",") : [];
  for (i = 0; i < a.length; i++) { var q = a[i].split("."); if (q.length === 4) e.add.push({ pitch: +q[0], step: +q[1], len: +q[2], vel: +q[3] }); }
  for (i = 0; i < d.length; i++) { var r = d[i].split("."); if (r.length === 2) e.del[nkey(+r[0], +r[1])] = 1; }
  return e;
}
function saveEdits() { outlet(0, "editsdata", encodeEdits()); }
function edits(str) { ED = decodeEdits(str); regen(); }   // from the [pattr], when the set loads

// ---------- the big EDITOR window (its own jsui in a sub-patcher, tools/build_device.py) ----------
// it gets the pattern as "ed ..." messages and sends edits back (edadd / eddel / edlen / edclear)
function sendEditor() {
  if (!gen) return;
  outlet(0, "ed", "load", gen.length * 4, gen.params.key, gen.params.scale, hasEdits() ? 1 : 0);
  for (var i = 0; i < gen.notes.length; i++) { var n = gen.notes[i]; outlet(0, ["ed", "n", n.pitch, n.step, n.start, n.dur, n.vel, n.user ? 1 : n.ghost ? 2 : 0]); }
  outlet(0, "ed", "done");
}
function openEditor() { outlet(0, "openeditor", 1); sendEditor(); }

// ---------- PLAYBACK BY LIVE ITSELF: MOTIF's own clip ----------
// MOTIF keeps one Session clip on its track, "MOTIF live", and Live plays it: Live's clip engine is sample-accurate,
// so the notes sit exactly with the click and never drift (an earlier engine timed the notes in Max and was late /
// unsteady in Live). Every change — knobs, New, your notes, Shift — is written into that clip at once while it loops.
// Play (on the panel) = launch / stop it; with Play on, Live's own transport start (space bar) launches it too
// (it enters on Live's launch quantization, e.g. the next bar). PROBABILITY is Live's own note probability.
var PLAYER = "ostinato live", OLD_PLAYER = "MOTIF live";   // (sets made with the earlier name are found too)
var player = -1, playerPlaying = false, bpm = 120, transportOn = false, posStep = -1, otherPlaying = -1;
var observers = [], posObs = null;
function playing() { return playerPlaying; }
function sendSeq() { }                       // (the Max-timed engine is gone: Live plays the clip)
regen();

// ---------- messages from the patch ----------
// the action buttons are Live parameters too (MIDI-mappable): a press (from the mouse or a controller) = the action
var ACTIONS = { btn_new: function () { newSeed(); }, btn_back: function () { backSeed(); }, btn_mutate: function () { mutate(); },
  btn_write: function () { flash("write"); writeNew(); }, btn_left: function () { nudge(-1); }, btn_right: function () { nudge(1); } };
function p(name, v) {
  if (!specOf(name)) return;      // only the Live parameters (the seed is not one of them)
  if (ACTIONS[name]) { V[name] = +v; if (+v > 0.5) ACTIONS[name](); dirty = true; return; }
  var old = V[name]; V[name] = +v;
  // PLAY is a Live parameter as well: 1 = ostinato's clip plays (a controller can start / stop it), 0 = stopped
  if (name === "play") { if (old !== V.play) { if (V.play > 0.5) launch(false); else stopClip(); } dirty = true; return; }
  if (name === "hold") { outlet(0, "holdmode", V.hold > 0.5 ? 1 : 0); }
  else if (name === "arp") {
    outlet(0, "arpmode", V.arp > 0.5 ? 1 : 0);
    status = V.arp > 0.5 ? "Arp \u00b7 hold notes on your keyboard (track armed)" : (player >= 0 ? "ostinato live \u00b7 slot " + (player + 1) : status);
    statusCol = C.ink;
    if (old !== +v) scheduleWrite();
  }
  else if (name !== "play") { regen(); if (old !== +v) scheduleWrite(); }
  dirty = true;
}
function send(name, v) { outlet(0, name, v); }
// a value from the panel: applied here AT ONCE (the pattern never waits for Live), then sent to its live.dial,
// which stores it in the set; when the dial reports the same value back, nothing happens twice
function setp(name, v) {
  var s = specOf(name); v = Math.max(s.lo, Math.min(s.hi, v)); if (s.int) v = Math.round(v);
  p(name, v);
  send(name, v);
}
// the SEED is not a Live parameter (a dial could send an old value back and undo New): it lives in a [pattr]
// ("seeddata" out, "seedval" back when the set loads)
// (with it the MUTATE number: 0 = the seed's own pattern, 1, 2 ... = close variations of it)
V.seed = 1; V.mut = 0;
function setSeed(n, m) {
  n = Math.max(1, Math.round(+n)); m = Math.max(0, Math.round(+m || 0));
  if (n === V.seed && m === V.mut) return;
  V.seed = n; V.mut = m; regen(); scheduleWrite(); outlet(0, "seeddata", n, m); dirty = true;
}
function seedval(n, m) { n = Math.max(1, Math.round(+n)); m = Math.max(0, Math.round(+m || 0)); if (n !== V.seed || m !== V.mut) { V.seed = n; V.mut = m; regen(); dirty = true; } }

// ---------- LiveAPI ----------
// a LiveAPI change must never be made from inside an observer's callback: those are run a moment later by this Task
var later = [];
var laterTask = new Task(function () { var q = later; later = []; for (var i = 0; i < q.length; i++) { try { q[i](); } catch (e) { } } }, this);
function defer(fn) { later.push(fn); laterTask.cancel(); laterTask.schedule(1); }
function liveinit() {
  live = true; status = "Ready \u00b7 Play starts the ostinato clip"; statusCol = C.label; dirty = true;
  try {
    var t = new LiveAPI(function (a) { if (a && a[0] === "tempo" && +a[1] > 0) { bpm = +a[1]; dirty = true; } }, "live_set");
    t.property = "tempo";
    var pl = new LiveAPI(function (a) {
      if (!a || a[0] !== "is_playing") return;
      var was = transportOn; transportOn = +a[1] === 1;
      if (!transportOn) posStep = -1;
      // the space bar started Live and Play is on: launch MOTIF's clip (after this callback)
      if (transportOn && !was && V.play > 0.5 && !playerPlaying) defer(function () { launch(false); });
      dirty = true;
    }, "live_set");
    pl.property = "is_playing";
    var tr = new LiveAPI(function (a) {
      if (!a || a[0] !== "playing_slot_index") return;
      var idx = +a[1];
      playerPlaying = idx >= 0 && idx === player;
      otherPlaying = idx >= 0 && idx !== player ? idx : -1;
      if (!playerPlaying) posStep = -1;
      dirty = true;
    }, "this_device canonical_parent");
    tr.property = "playing_slot_index";
    var rec = new LiveAPI(function (a) {
      if (!a || a[0] !== "record_mode") return;
      var on = +a[1] === 1;
      if (on && !recOn) {
        printed = 0; lastPos = -1;
        // an armed ostinato track would record your keys over the print: say so (the arp needs Monitor In, not Arm)
        try { if (+api(trackPath()).get("arm") === 1) { status = "Recording \u00b7 disarm this track (use Monitor In) so Live does not record over ostinato"; statusCol = C.warn; } } catch (e) { }
      }
      if (!on && recOn) defer(dropPrintClip);       // the recording ended: the helper clip goes
      recOn = on; dirty = true;
    }, "live_set");
    rec.property = "record_mode";
    observers = [t, pl, tr, rec];
    bpm = +t.get("tempo") || bpm;
    findPlayer();
  } catch (e) { if (typeof post === "function") post("ostinato: observers: " + e + "\n"); }
}
function api(path) { return new LiveAPI(null, path); }
function trackPath() { return api("this_device canonical_parent").unquotedpath; }
function slotEmpty(tp, i) { return +api(tp + " clip_slots " + i).get("has_clip") === 0; }
function findSlot(tp) {
  // the selected (highlighted) slot, if it is on this track and empty; else the first empty slot; else a new scene
  try {
    var hl = api("live_set view highlighted_clip_slot").unquotedpath;
    var m = hl && hl.indexOf(tp + " clip_slots ") === 0 ? +hl.substr((tp + " clip_slots ").length) : -1;
    if (m >= 0 && slotEmpty(tp, m)) return m;
  } catch (e) { }
  var n = api(tp).getcount("clip_slots"), i;
  for (i = 0; i < n; i++) if (slotEmpty(tp, i)) return i;
  api("live_set").call("create_scene", -1);
  return n;
}
// ARP: MOTIF's clip carries ROLES instead of pitches — the rank of each note among the pattern's pitches (0 = the
// lowest), as notes 0..23 (C-2 .. B-1, below any key you play). The arp script (src/arp.js) turns role r into your
// held note r, octave by octave: the clip keeps the rhythm, velocity, length and probability, your keys the notes.
function roles(g) {
  var ps = [], r = {}, i;
  for (i = 0; i < g.notes.length; i++) if (ps.indexOf(g.notes[i].pitch) < 0) ps.push(g.notes[i].pitch);
  ps.sort(function (a, b) { return a - b; });
  for (i = 0; i < ps.length; i++) r[ps[i]] = Math.min(22, i);   // (23 is the chord role)
  r.count = Math.min(23, ps.length);
  return r;
}
var CHORD_ROLE = 23;
function noteDicts(g, asRoles) {
  var out = [], rk = asRoles ? roles(g) : null, i;
  if (rk && V.part === 2) {
    // STAB: one chord role per hit — the arp plays your whole held chord in the stab's rhythm
    var by = {}, order = [];
    for (i = 0; i < g.notes.length; i++) {
      var n = g.notes[i], o = by[n.step];
      if (!o) { o = by[n.step] = { start: n.start, dur: n.dur, vel: n.vel, chance: n.chance === undefined ? 1 : n.chance }; order.push(n.step); }
      else { o.dur = Math.max(o.dur, n.dur); o.vel = Math.max(o.vel, n.vel); }
    }
    for (i = 0; i < order.length; i++) { var c = by[order[i]]; out.push({ pitch: CHORD_ROLE, start_time: c.start, duration: c.dur, velocity: c.vel, mute: 0, probability: c.chance }); }
    return out;
  }
  for (i = 0; i < g.notes.length; i++) { var x = g.notes[i]; out.push({ pitch: rk ? rk[x.pitch] : x.pitch, start_time: x.start, duration: x.dur, velocity: x.vel, mute: 0, probability: x.chance === undefined ? 1 : x.chance }); }
  return out;
}
function putNotes(clip, g, asRoles) {
  var notes = noteDicts(g, asRoles);
  try { clip.call("remove_notes_extended", 0, 128, -1, g.length + 64); } catch (e1) { }
  try { clip.call("add_new_notes", { notes: notes }); return; } catch (e2) { }
  // older Live: the set_notes protocol
  clip.call("select_all_notes"); clip.call("replace_selected_notes");
  clip.call("notes", notes.length);
  for (var i = 0; i < notes.length; i++) clip.call("note", notes[i].pitch, notes[i].start_time.toFixed(4), notes[i].duration.toFixed(4), notes[i].velocity, 0);
  clip.call("done");
}
function setLength(clip, len) {
  var cur = +clip.get("loop_end");
  if (len > cur) { clip.set("end_marker", len); clip.set("loop_end", len); } else { clip.set("loop_end", len); clip.set("end_marker", len); }
}
// MOTIF's own clip: found again by its name when the set loads, made in an empty slot when Play needs it
function findPlayer() {
  var tp = trackPath(), n = api(tp).getcount("clip_slots"), i;
  player = -1;
  for (i = 0; i < n; i++) {
    if (slotEmpty(tp, i)) continue;
    var nm = String(api(tp + " clip_slots " + i + " clip").get("name"));
    if (nm.indexOf(PLAYER) === 0 || nm.indexOf(OLD_PLAYER) === 0) { player = i; break; }
  }
  watchPlayer();
  return player;
}
function watchPlayer() {   // the playhead: where in MOTIF's clip Live is (in beats)
  posObs = null;
  if (player < 0) return;
  try {
    posObs = new LiveAPI(function (a) {
      if (!a || a[0] !== "playing_position" || !playerPlaying) return;
      var pos = +a[1];
      if (lastPos >= 0 && pos < lastPos - 0.5) passEnded(pos);   // the loop went round
      lastPos = pos;
      var st = Math.floor(pos * 4) % (gen.length * 4);
      if (st !== posStep) { posStep = st; dirty = true; outlet(0, "ed", "pos", st); }
    }, trackPath() + " clip_slots " + player + " clip");
    posObs.property = "playing_position";
  } catch (e) { posObs = null; }
}
function ensurePlayer() {
  var tp = trackPath();
  if (player >= 0 && !slotEmpty(tp, player)) return player;
  if (findPlayer() >= 0) return player;
  var slot = findSlot(tp);
  api(tp + " clip_slots " + slot).call("create_clip", gen.length);
  player = slot;
  api(tp + " clip_slots " + slot + " clip").set("name", PLAYER);
  watchPlayer();
  return player;
}
function updatePlayer() {   // the pattern into MOTIF's clip (it keeps playing)
  if (!live || player < 0) return;
  try {
    var tp = trackPath();
    if (slotEmpty(tp, player)) { player = -1; posObs = null; return; }
    var clip = api(tp + " clip_slots " + player + " clip");
    setLength(clip, gen.length);
    putNotes(clip, gen, V.arp > 0.5);
    if (V.arp > 0.5) outlet(0, "arproles", V.part === 2 ? 1 : roles(gen).count);   // the arp squeezes long melodies
    if (V.arp > 0.5) { status = "Arp \u00b7 hold notes on your keyboard (track armed)"; statusCol = C.ink; dirty = true; }
  } catch (e) { status = "Not updated: " + e; statusCol = C.warn; dirty = true; }
}
// Play on the panel: launch MOTIF's clip (writing the pattern first) or stop it
function launch(fromPanel) {
  if (!live) { status = "Live is not ready yet"; statusCol = C.warn; dirty = true; return; }
  try {
    ensurePlayer(); updatePlayer();
    api(trackPath() + " clip_slots " + player).call("fire");
    status = V.arp > 0.5 ? "Arp \u00b7 hold notes on your keyboard (track armed)" : "ostinato live \u00b7 slot " + (player + 1); statusCol = C.ink;
  } catch (e) { status = "Not started: " + e; statusCol = C.warn; if (typeof post === "function") post("ostinato: " + e + "\n"); }
  dirty = true;
}
function stopClip() {
  try { if (live && player >= 0) api(trackPath() + " clip_slots " + player).call("stop"); } catch (e) { }
  posStep = -1; dirty = true;
}
function stopPlayer() { if (V.play > 0.5) setp("play", 0); else stopClip(); }
function playClick() { setp("play", playerPlaying || V.play > 0.5 ? 0 : 1); }
// ---------- RECORDING: Live records a track's INPUT (your keys), not what a MIDI effect on it plays. So while Live
// records into the Arrangement (its Record button) and ostinato's clip plays, ostinato PRINTS itself onto its own
// track: after every pass of the pattern, that pass — the notes as they sounded then (with ARP: your held chord) —
// is written into the Arrangement at the exact place it played (a hidden helper clip, "ostinato print", is copied
// there with Live's duplicate_clip_to_arrangement and removed when the recording stops). Knob moves are recorded
// by Live itself as automation of the device (Automation Arm).
var PRINT = "ostinato print", recOn = false, lastPos = -1, printed = 0;
var heldKeys = [];                             // the chord you hold (from the arp script: "held ...")
function held() { heldKeys = arrayfromargs(arguments).map(function (x) { return +x; }).sort(function (a, b) { return a - b; }); }
// the notes as the arp plays them with your chord (the same mapping as src/arp.js)
function arpNotes(g) {
  var out = [], n = heldKeys.length, i, j;
  if (!n) return out;
  var rk = roles(g), R = rk.count, span = n * 2;
  if (V.part === 2) {   // STAB: the whole chord on every hit
    var seen = {};
    for (i = 0; i < g.notes.length; i++) { var x = g.notes[i]; if (seen[x.step]) continue; seen[x.step] = 1; for (j = 0; j < n; j++) out.push({ pitch: heldKeys[j], start: x.start, dur: x.dur, vel: x.vel, chance: x.chance }); }
    return out;
  }
  for (i = 0; i < g.notes.length; i++) {
    var y = g.notes[i], r = rk[y.pitch], idx = R > span ? Math.round(r * (span - 1) / Math.max(1, R - 1)) : r;
    out.push({ pitch: Math.min(127, heldKeys[idx % n] + 12 * Math.floor(idx / n)), start: y.start, dur: y.dur, vel: y.vel, chance: y.chance });
  }
  return out;
}
function printPass(at) {   // one pass of the pattern into the Arrangement, starting at song time `at` (beats)
  if (!live) return;
  try {
    var notes = V.arp > 0.5 ? arpNotes(gen) : gen.notes;
    if (!notes.length) return;
    var tp = trackPath(), slot = -1, n = api(tp).getcount("clip_slots"), i;
    for (i = 0; i < n; i++) if (!slotEmpty(tp, i) && String(api(tp + " clip_slots " + i + " clip").get("name")) === PRINT) { slot = i; break; }
    if (slot < 0) { slot = findSlot(tp); api(tp + " clip_slots " + slot).call("create_clip", gen.length); }
    var clip = api(tp + " clip_slots " + slot + " clip");
    clip.set("name", PRINT); setLength(clip, gen.length);
    putNotes(clip, { notes: notes, length: gen.length });
    api(tp).call("duplicate_clip_to_arrangement", "id " + clip.id, at);
    printed++;
    status = "Recording \u00b7 " + printed + (printed === 1 ? " pass" : " passes") + " in the Arrangement"; statusCol = C.ink; dirty = true;
  } catch (e) { status = "Not recorded: " + e; statusCol = C.warn; dirty = true; if (typeof post === "function") post("ostinato: print: " + e + "\n"); }
}
function dropPrintClip() {
  try {
    var tp = trackPath(), n = api(tp).getcount("clip_slots"), i;
    for (i = 0; i < n; i++) if (!slotEmpty(tp, i) && String(api(tp + " clip_slots " + i + " clip").get("name")) === PRINT) api(tp + " clip_slots " + i).call("delete_clip");
  } catch (e) { }
}
// a pass has just ended (the clip's position jumped back): print it — not from inside the observer (a LiveAPI change)
function passEnded(posNow) {
  if (!recOn || !playerPlaying) return;
  var t = +api("live_set").get("current_song_time"), at = Math.round((t - posNow - gen.length) * 4) / 4;
  if (at < 0) return;
  defer(function () { printPass(at); });
}

// WRITE: a copy of the pattern as it is now, in a new clip (MOTIF's own clip keeps changing; this one stays)
function writeNew() {
  if (!live) { status = "Live is not ready yet"; statusCol = C.warn; dirty = true; return -1; }
  var slot = -1;
  try {
    var tp = trackPath(); slot = findSlot(tp);
    api(tp + " clip_slots " + slot).call("create_clip", gen.length);
    var clip = api(tp + " clip_slots " + slot + " clip");
    clip.set("name", gen.name);
    putNotes(clip, gen);
    status = "A copy in slot " + (slot + 1); statusCol = C.ink;
  } catch (e) { status = "Not written: " + e; statusCol = C.warn; if (typeof post === "function") post("ostinato: " + e + "\n"); slot = -1; }
  dirty = true;
  return slot;
}
// a knob drag changes many values: MOTIF's clip is rewritten at most every 120 ms, after the last change
var pending = false;
var writer = new Task(function () { if (pending) { pending = false; updatePlayer(); } }, this);
writer.interval = 120;
function scheduleWrite() { if (player >= 0) { pending = true; writer.cancel(); writer.schedule(120); } }

var ticker = new Task(function () { if (dirty || flashing("new") || flashing("back") || flashing("write") || flashing("left") || flashing("right") || flashing("mutate")) { dirty = false; mgraphics.redraw(); } }, this);
ticker.interval = 40;
ticker.repeat();
function notifydeleted() { ticker.cancel(); writer.cancel(); laterTask.cancel(); }

// ---------- actions ----------
function newSeed() { flash("new"); ED = { add: [], del: {} }; saveEdits(); if (V.shift) setp("shift", 0); remember(); var n; do { n = 1 + Math.floor(Math.random() * 999998); } while (n === V.seed); setSeed(n, 0); }
function remember() { seedHist.push([V.seed, V.mut]); if (seedHist.length > 50) seedHist.shift(); }
// MUTATE: a close variation of this pattern (a few notes / steps change; your notes and Shift stay)
function mutate() {
  flash("mutate"); remember();
  var sig = function (g) { var r = []; for (var i = 0; i < g.notes.length; i++) r.push(g.notes[i].step + ":" + g.notes[i].pitch); return r.join(" "); };
  var was = sig(gen), m = V.mut;   // a mutation must change notes or rhythm (not only a velocity)
  for (var k = 0; k < 24; k++) { m++; var t = MOTIF.generate((function () { var o = opts(); o.mut = m; return o; })()); applyEdits(t); applyShift(t); if (sig(t) !== was) break; }
  setSeed(V.seed, m);
}
function backSeed() { flash("back"); if (seedHist.length) { var h = seedHist.pop(); setSeed(h[0], h[1]); } }

// ---------- drawing: the visual language of Live's own devices ----------
// small type (labels above, values below), thin section rules, flat controls with a 1 px dark edge,
// one accent colour for "on" and for values, vector icons. Sizes: 9 px labels, 9.5 px values.
var flashT = {};
function flash(name) { flashT[name] = new Date().getTime(); dirty = true; }
function flashing(name) { return flashT[name] && new Date().getTime() - flashT[name] < 160; }
function col(c, a) { mgraphics.set_source_rgba(c[0], c[1], c[2], a === undefined ? c[3] : a); }
function rr(x, y, w, h, r) {   // a rounded rectangle path (own curves: works the same in Max and in the test shim)
  var k = 0.5523 * r;
  mgraphics.move_to(x + r, y); mgraphics.line_to(x + w - r, y); mgraphics.curve_to(x + w - r + k, y, x + w, y + r - k, x + w, y + r);
  mgraphics.line_to(x + w, y + h - r); mgraphics.curve_to(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h);
  mgraphics.line_to(x + r, y + h); mgraphics.curve_to(x + r - k, y + h, x, y + h - r + k, x, y + h - r);
  mgraphics.line_to(x, y + r); mgraphics.curve_to(x, y + r - k, x + r - k, y, x + r, y);
}
function box(x, y, w, h, c, a, r) { col(c, a); rr(x, y, w, h, r === undefined ? 2 : r); mgraphics.fill(); }
function frame(x, y, w, h, c, a, r) { col(c, a); mgraphics.set_line_width(1); rr(x + 0.5, y + 0.5, w - 1, h - 1, r === undefined ? 2 : r); mgraphics.stroke(); }
function rect(x, y, w, h, c, a) { col(c, a); mgraphics.rectangle(x, y, w, h); mgraphics.fill(); }
function font(s, b) { mgraphics.select_font_face(b ? "Ableton Sans Bold" : "Ableton Sans Medium"); mgraphics.set_font_size(s); }
function text(s, x, y, size, c, b) { font(size, b); col(c); mgraphics.move_to(x, y); mgraphics.show_text(s); }
function tw(s, size, b) { font(size, b); return mgraphics.text_measure(s)[0]; }
function textC(s, cx, y, size, c, b) { text(s, cx - tw(s, size, b) / 2, y, size, c, b); }
function textR(s, rx, y, size, c, b) { text(s, rx - tw(s, size, b), y, size, c, b); }
function line(x1, y1, x2, y2, c, lw, a) { col(c, a); mgraphics.set_line_width(lw || 1); mgraphics.move_to(x1, y1); mgraphics.line_to(x2, y2); mgraphics.stroke(); }
function arcPath(cx, cy, r, a0, a1) {
  var n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.06));
  for (var i = 0; i <= n; i++) { var t = a0 + (a1 - a0) * i / n, x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r; if (i === 0) mgraphics.move_to(x, y); else mgraphics.line_to(x, y); }
}
function arc(cx, cy, r, a0, a1, c, lw) { col(c); mgraphics.set_line_width(lw || 1); arcPath(cx, cy, r, a0, a1); mgraphics.stroke(); }
function tri(x, y, s, dir, c) {   // a small solid triangle: dir 0 = down, 1 = left, 2 = right
  col(c);
  if (dir === 0) { mgraphics.move_to(x - s, y - s * 0.5); mgraphics.line_to(x + s, y - s * 0.5); mgraphics.line_to(x, y + s * 0.6); }
  else if (dir === 1) { mgraphics.move_to(x + s * 0.5, y - s); mgraphics.line_to(x + s * 0.5, y + s); mgraphics.line_to(x - s * 0.6, y); }
  else { mgraphics.move_to(x - s * 0.5, y - s); mgraphics.line_to(x - s * 0.5, y + s); mgraphics.line_to(x + s * 0.6, y); }
  mgraphics.fill();
}
function hit(o) { hits.push(o); }
// a value right-aligned between x0 and x1: a smaller size if it is long, never over its label
function fitR(s, x0, x1, y) { var sz = 9.5; while (sz > 7 && tw(s, sz, false) > x1 - x0) sz -= 0.5; textR(s, x1, y, sz, C.ink, false); }
function label(s, x, y) { text(s, x, y, 9, C.label, false); }

// ---- icons (12 x 12 px, drawn around their centre) ----
function iconDice(cx, cy, c) {
  col(c); mgraphics.set_line_width(1.2); rr(cx - 5.5, cy - 5.5, 11, 11, 2.2); mgraphics.stroke();
  var d = [[-2.6, -2.6], [0, 0], [2.6, 2.6]];
  for (var i = 0; i < 3; i++) { mgraphics.ellipse(cx + d[i][0] - 1.1, cy + d[i][1] - 1.1, 2.2, 2.2); mgraphics.fill(); }
}
function iconBack(cx, cy, c) {
  arc(cx + 0.5, cy + 0.5, 4.6, Math.PI * 1.05, Math.PI * 2.55, c, 1.3);
  col(c); mgraphics.move_to(cx - 6.6, cy - 1.6); mgraphics.line_to(cx - 1.8, cy - 1.9); mgraphics.line_to(cx - 4.4, cy + 2.4); mgraphics.fill();
}
function iconClip(cx, cy, c) {   // a clip with notes in it, an arrow going in
  col(c); mgraphics.set_line_width(1.2); rr(cx - 6, cy - 4.5, 12, 9, 1.5); mgraphics.stroke();
  rect(cx - 3.5, cy + 0.5, 2.5, 1.4, c); rect(cx - 0.5, cy - 2, 2.5, 1.4, c); rect(cx + 2.2, cy + 0.5, 1.6, 1.4, c);
}
function iconExpand(cx, cy, c) {   // two corner arrows: open bigger
  line(cx - 4, cy + 4, cx + 4, cy - 4, c, 1.2);
  line(cx + 0.5, cy - 4, cx + 4, cy - 4, c, 1.2); line(cx + 4, cy - 4, cx + 4, cy - 0.5, c, 1.2);
  line(cx - 4, cy + 0.5, cx - 4, cy + 4, c, 1.2); line(cx - 4, cy + 4, cx - 0.5, cy + 4, c, 1.2);
}
function arrowBtn(x, y, w, h, name, dir) {
  var fl = flashing(name), hv = hover === name;
  box(x, y, w, h, fl ? C.accent : hv ? C.ctlHi : C.ctl, undefined, 2); frame(x, y, w, h, C.edge, 1, 2);
  tri(x + w / 2, y + h / 2, 3.2, dir, fl ? C.onInk : C.ink);
  hit({ x: x, y: y, w: w, h: h, kind: "nudge", name: name, d: dir === 1 ? -1 : 1 });
}
function iconMutate(cx, cy, c) {   // a small dice with one pip moved: a little change
  col(c); mgraphics.set_line_width(1.1); rr(cx - 4.5, cy - 4.5, 9, 9, 1.8); mgraphics.stroke();
  mgraphics.ellipse(cx - 2.6, cy - 2.6, 2, 2); mgraphics.fill(); mgraphics.ellipse(cx + 0.6, cy + 0.6, 2, 2); mgraphics.fill();
}
// HOLD (with ARP): the chord stays after you let go, until you play the next one; grey while ARP is off
function holdToggle(x, y, w, h) {
  var on = V.hold > 0.5, act = V.arp > 0.5, hv = hover === "hold";
  box(x, y, w, h, on && act ? C.accent : hv ? C.ctlHi : C.ctl, undefined, 2);
  frame(x, y, w, h, on && !act ? C.accent : C.edge, 1, 2);
  textC("Hold", x + w / 2, y + h / 2 + 3.2, 9, on && act ? C.onInk : act ? C.ink : C.dim, false);
  hit({ x: x, y: y, w: w, h: h, kind: "toggle", name: "hold" });
}
function iconArp(cx, cy, c) {   // three notes going up
  rect(cx - 6, cy + 1.5, 3, 3, c); rect(cx - 1.5, cy - 1.5, 3, 3, c); rect(cx + 3, cy - 4.5, 3, 3, c);
}
function iconPlay(cx, cy, c) { col(c); mgraphics.move_to(cx - 3, cy - 4.5); mgraphics.line_to(cx + 4.5, cy); mgraphics.line_to(cx - 3, cy + 4.5); mgraphics.fill(); }
function iconLink(cx, cy, c) {   // two chain links
  col(c); mgraphics.set_line_width(1.3);
  rr(cx - 6.5, cy - 2.6, 7.5, 5.2, 2.6); mgraphics.stroke();
  rr(cx - 1, cy - 2.6, 7.5, 5.2, 2.6); mgraphics.stroke();
}

// ---- controls ----
var A0 = Math.PI * 0.75, A1 = Math.PI * 2.25;
// a live.dial: label on top, the ring, the value under it
function dial(cx, top, name, lab, valtxt, off) {
  var v = V[name], r = 12, cy = top + 25, a = A0 + (A1 - A0) * v, act = hover === name || (drag && drag.name === name);
  textC(lab, cx, top + 8, 9, act ? C.ink : C.label, false);
  arc(cx, cy, r, A0, A1, C.ctl, 2.6);
  if (!off) arc(cx, cy, r, A0, a, C.accent, 2.6);
  line(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3, cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), off ? C.dim : C.ink, 1.6);
  textC(valtxt, cx, cy + r + 13, 9.5, off ? C.dim : C.ink, false);
  hit({ x: cx - 24, y: top, w: 48, h: 56, kind: "knob", name: name });
}
// a live.tab: cells side by side (or stacked), 1 px apart; the chosen one in the accent colour
function tabs(x, y, w, h, items, sel, kind, vertical) {
  var n = items.length, gap = 1;
  for (var i = 0; i < n; i++) {
    var cw = vertical ? w : (w - gap * (n - 1)) / n, ch = vertical ? (h - gap * (n - 1)) / n : h;
    var cx = vertical ? x : x + i * (cw + gap), cy = vertical ? y + i * (ch + gap) : y, on = i === sel, hv = hover === kind + i;
    box(cx, cy, cw, ch, on ? C.accent : hv ? C.ctlHi : C.ctl, undefined, 0);
    textC(items[i], cx + cw / 2, cy + ch / 2 + 3.3, 9, on ? C.onInk : C.ink, false);
    hit({ x: cx, y: cy, w: cw, h: ch, kind: kind, name: kind + i, i: i });
  }
  frame(x - 1, y - 1, w + 2, h + 2, C.edge, 1, 1);
}
// a live.menu: a dark field with the value and a small triangle; a click opens the choice over the roll
function menu(x, y, w, name, val) {
  var open = pop === name, hv = hover === name;
  box(x, y, w, 16, open ? C.ctlHi : hv ? C.ctl : C.field, undefined, 2);
  frame(x, y, w, 16, open ? C.accent : C.edge, 1, 2);
  text(val, x + 6, y + 11.5, 9.5, C.ink, false);
  tri(x + w - 8, y + 8, 2.6, 0, open ? C.accent : C.label);
  hit({ x: x, y: y, w: w, h: 16, kind: "menu", name: name });
}
// a number box with arrows: OCTAVE
function stepper(x, y, w, name, val) {
  box(x, y, w, 16, hover === name + "-" || hover === name + "+" ? C.ctl : C.field, undefined, 2);
  frame(x, y, w, 16, C.edge, 1, 2);
  tri(x + 7, y + 8, 2.6, 1, V[name] > specOf(name).lo ? C.label : C.faint);
  tri(x + w - 7, y + 8, 2.6, 2, V[name] < specOf(name).hi ? C.label : C.faint);
  textC(val, x + w / 2, y + 11.5, 9.5, C.ink, false);
  hit({ x: x, y: y, w: w / 2, h: 16, kind: "step", name: name + "-", key: name, d: -1 });
  hit({ x: x + w / 2, y: y, w: w / 2, h: 16, kind: "step", name: name + "+", key: name, d: 1 });
}
// an action button: icon + word; a short accent flash when pressed
function action(x, y, w, h, name, word, icon, kind, enabled) {
  var fl = flashing(name), hv = hover === name && enabled;
  box(x, y, w, h, fl ? C.accent : hv ? C.ctlHi : C.ctl, undefined, 2);
  frame(x, y, w, h, C.edge, 1, 2);
  var ic = fl ? C.onInk : enabled ? C.ink : C.dim, tx = x + 24;
  icon(x + 12, y + h / 2, ic);
  var fs = 9.5; while (fs > 7.5 && tw(word, fs, false) > x + w - tx - 3) fs -= 0.5;   // a long word gets smaller
  text(word, tx - 2, y + h / 2 + 3.4, fs, ic, false);
  hit({ x: x, y: y, w: w, h: h, kind: kind, name: name });
}
// Play: lit while MOTIF's clip plays (accent), outlined while it waits for Live to start / for the next bar
function playButton(x, y, w, h) {
  var on = playerPlaying, armed = V.play > 0.5 && !on, hv = hover === "play";
  box(x, y, w, h, on ? C.accent : hv ? C.ctlHi : C.ctl, undefined, 2);
  frame(x, y, w, h, armed ? C.accent : C.edge, 1, 2);
  var ic = on ? C.onInk : C.ink;
  if (on) { rect(x + 9, y + h / 2 - 4, 8, 8, ic); } else iconPlay(x + 13, y + h / 2, armed ? C.accent : ic);
  text(on ? "Stop" : "Play", x + 24, y + h / 2 + 3.4, 9.5, ic, false);
  hit({ x: x, y: y, w: w, h: h, kind: "play", name: "play" });
}
function toggle(x, y, w, h, name, word, icon) {
  var on = V[name] > 0.5, hv = hover === name;
  box(x, y, w, h, on ? C.accent : hv ? C.ctlHi : C.ctl, undefined, 2);
  frame(x, y, w, h, C.edge, 1, 2);
  var ic = on ? C.onInk : C.ink;
  icon(x + 13, y + h / 2, ic);
  text(word, x + 24, y + h / 2 + 3.4, 9.5, ic, false);
  hit({ x: x, y: y, w: w, h: h, kind: "toggle", name: name });
}

// ---- layout (px): left 10..120 | roll 132..436 | dials 448..596 | actions 606..656 ----
var LX = 10, LW = 108, RX = 132, RW = 304, KX = 448, AX = 604, AW = 52;
var vS = 0, vN = 64;                         // the inline roll's visible time (16ths): the mouse wheel zooms it
var rollG = null, hoverCell = null;
var rollLo = null, rollRows = 13;            // the roll's rows: automatic (null) or where you dragged the keys          // the roll's geometry (for clicks) and the cell under the mouse
var pop = null;                                // an open menu ("key" / "scale") shows its choices over the roll
function pct(v) { return Math.round(v * 100) + "%"; }

// the logo: MOTIF SEQUENCER, and a mark of four sequencer steps of different heights (a tiny pattern);
// the step that is "playing" is the accent colour
// the logo, in the spirit of small hardware: an orange indicator dot, "ostinato" in lowercase, "sequencer" small
// under it like a printed model label
function drawLogo(x, base) {
  var d = mgraphics; col(C.accent); d.ellipse(x + 0.5, base - 8.5, 6.5, 6.5); d.fill();
  text("ostinato", x + 12, base, 14, C.ink, false);
  text("sequencer", x + 12.5, base + 11, 7.5, C.label, false);
}
function paintLeft() {
  drawLogo(LX, 17);
  label("Part", LX, 40);
  tabs(LX, 44, LW, 16, ["Bass", "Lead", "Stab"], V.part, "part", false);
  label("Style", LX, 73);
  tabs(LX, 77, LW, 50, ["Minimal", "Organic House", "Organic Techno"], V.style, "style", true);
  // Play: MOTIF plays its pattern with Live's transport (quiet while a clip plays on this track); Live's own tempo
  playButton(LX, 139, 52, 20);
  label("Tempo", LX + 62, 144); text(Math.round(bpm * 10) / 10 + " BPM", LX + 62, 157, 9.5, C.ink, false);
}

// the pattern like Live's clip editor: a bar ruler on top, a key strip on the left, the grid, notes with an edge,
// brighter = louder; the tonic rows lightly marked
function paintRoll() {
  var x0 = RX, y0 = 6, w = RW, h = 112, ns = gen.notes, total = gen.length, lo = 127, hi = 0, i;
  box(x0, y0, w, h, C.well, undefined, 2);
  for (i = 0; i < ns.length; i++) { lo = Math.min(lo, ns[i].pitch); hi = Math.max(hi, ns[i].pitch); }
  if (!ns.length) { lo = 60; hi = 60; }
  lo -= 1; hi += 1; if (hi - lo < 13) { var c0 = Math.round((hi + lo) / 2); lo = c0 - 6; hi = c0 + 6; }
  // the rows follow the notes, until you drag the keys: then they stay where you put them (smoothly, between rows
  // too); a double-click on the ruler gives the automatic view back
  if (rollLo !== null) { var nrows = rollRows; lo = rollLo; hi = lo + nrows - 1; } else rollRows = hi - lo + 1;
  var KW = 9, RH = 13, gx = x0 + KW + 1, gw = w - KW - 2, gy = y0 + RH, gh = h - RH - 1, rowH = gh / (hi - lo + 1);
  var cr = function (x, y, ww, hh, c, a) { var t = Math.max(y, gy), b = Math.min(y + hh, gy + gh); if (b > t) rect(x, t, ww, b - t, c, a); };
  // key strip + rows
  for (i = Math.floor(lo); i <= Math.ceil(hi); i++) {
    var ry = gy + (hi - i) * rowH, pc = ((i % 12) + 12) % 12, black = [1, 3, 6, 8, 10].indexOf(pc) >= 0;
    cr(x0 + 1, ry, KW - 1, rowH - 0.4, black ? [0.13, 0.13, 0.13, 1] : [0.34, 0.34, 0.34, 1]);
    if (black) cr(gx, ry, gw, rowH, [0.075, 0.075, 0.075, 1]);
    if (((pc - gen.params.key) % 12 + 12) % 12 === 0) cr(gx, ry, gw, rowH, C.accent, 0.07);
  }
  hit({ x: x0, y: gy, w: KW + 1, h: gh, kind: "rkeys", name: "rkeys" });
  // grid: 16ths when there is room, beats, bars
  // the visible time (the mouse wheel zooms it, the ruler drags it): steps vS .. vS + vN
  var steps = total * 4;
  if (vN > steps || vN <= 0) { vS = 0; vN = steps; }
  vS = Math.max(0, Math.min(steps - vN, vS));
  var X = function (st) { return gx + (st - vS) / vN * gw; }, px16 = gw / vN;
  for (i = Math.ceil(vS); i <= vS + vN; i++) {
    var lx = X(i);
    if (i % 16 === 0) line(lx, gy, lx, gy + gh, C.faint, 1, 1);
    else if (i % 4 === 0) line(lx, gy, lx, gy + gh, C.rule, 1, 1);
    else if (px16 >= 4) line(lx, gy, lx, gy + gh, C.rule, 1, 0.4);
  }
  // ruler
  rect(x0 + 1, y0 + 1, w - 2, RH - 1, [0.13, 0.13, 0.13, 1]);
  for (i = 0; i < gen.bars; i++) {
    if (i * 16 < vS - 0.01 || i * 16 > vS + vN) continue;
    var bx = X(i * 16);
    line(bx, y0 + 3, bx, y0 + RH, C.label, 1, 0.8);
    text(String(i + 1), bx + 3, y0 + 10, 8.5, C.label, false);
  }
  if (vN < steps) { rect(gx, y0 + RH - 2, gw, 2, C.faint, 1); rect(gx + vS / steps * gw, y0 + RH - 2, Math.max(5, vN / steps * gw), 2, C.accent, 0.8); }   // where we are
  hit({ x: gx, y: y0, w: gw - 24, h: RH, kind: "ruler", name: "ruler" });
  if (recOn && playerPlaying) { col([0.95, 0.33, 0.30, 1]); mgraphics.ellipse(x0 + w - 32, y0 + 3.5, 6, 6); mgraphics.fill(); }   // recording
  // expand: the big editor in its own window
  var ex = x0 + w - 13, ey = y0 + 6.5, eh = hover === "expand";
  iconExpand(ex, ey, eh ? C.ink : C.label);
  hit({ x: ex - 8, y: y0 + 1, w: 15, h: RH - 1, kind: "expand", name: "expand" });
  // the grid is editable: click an empty cell = a new note (drag right = longer), click a note = remove it
  rollG = { gx: gx, gy: gy, gw: gw, gh: gh, lo: lo, hi: hi, rowH: rowH, steps: steps, vS: vS, vN: vN };
  hit({ x: gx, y: gy, w: gw, h: gh, kind: "roll", name: "roll" });
  if (hover === "roll" && hoverCell) cr(X(hoverCell[1]), gy + (hi - hoverCell[0]) * rowH, px16, rowH, C.ink, 0.12);
  // notes
  for (i = 0; i < ns.length; i++) {
    var n = ns[i], s4 = n.start * 4, e4 = (n.start + n.dur) * 4;
    if (e4 <= vS || s4 >= vS + vN) continue;
    var nx = Math.max(gx, X(s4)), nw = Math.max(2, Math.min(gx + gw, X(e4)) - nx - 0.5), ny = gy + (hi - n.pitch) * rowH + 0.5, nh = Math.max(2.5, rowH - 1);
    var nt = Math.max(ny, gy), nb = Math.min(ny + nh, gy + gh); if (nb - nt < 1) continue; ny = nt; nh = nb - nt;   // cut at the edges
    var k = n.ghost ? 0.35 : 0.45 + 0.55 * n.vel / 127;
    var ca = n.chance === undefined ? 1 : 0.35 + 0.65 * n.chance;   // a note that may not play: fainter
    if (n.user) rect(nx, ny, nw, nh, C.ink, 0.92 * ca);   // your notes: light, with the accent edge
    else rect(nx, ny, nw, nh, [C.accent[0] * k + 0.12 * (1 - k), C.accent[1] * k + 0.12 * (1 - k), C.accent[2] * k + 0.12 * (1 - k), 1], ca);
    col(n.user ? C.accent : C.edge, n.user ? 1 : 0.8); mgraphics.set_line_width(0.8); mgraphics.rectangle(nx + 0.4, ny + 0.4, nw - 0.8, nh - 0.8); mgraphics.stroke();
  }
  // the playhead: the step MOTIF just played
  if (posStep >= 0 && playerPlaying && posStep >= vS && posStep < vS + vN) { var px = X(posStep + 0.5); line(px, gy, px, gy + gh, C.ink, 1, 0.55); }
  frame(x0, y0, w, h, C.edge, 1, 2);
  if (pop) paintPop(x0, y0, w, h);
  // the row under the roll: Key, Scale, Octave, Length, the status line
  var fy = 133;
  label("Key", RX, fy - 4); menu(RX, fy, 46, "key", MOTIF.KEYS[V.key]);
  label("Scale", RX + 54, fy - 4); menu(RX + 54, fy, 108, "scale", scaleName(V.scale));
  label("Octave", RX + 170, fy - 4); stepper(RX + 170, fy, 48, "oct", (V.oct - 2 > 0 ? "+" : "") + (V.oct - 2));
  label("Bars", RX + 226, fy - 4);
  tabs(RX + 226, fy, RW - 226, 16, ["1", "2", "4", "8"], V.bars, "bars", false);
  text(status, RX, 163, 8.5, statusCol, false);
}
function scaleName(i) { return ["Minor", "Major", "Dorian", "Phrygian", "Phrygian Dom.", "Harmonic Minor"][i]; }
// the choices of an open menu, over the roll
function paintPop(x0, y0, w, h) {
  box(x0 + 1, y0 + 1, w - 2, h - 2, [0.12, 0.12, 0.12, 1], 0.97, 2);
  var items = pop === "key" ? MOTIF.KEYS : [0, 1, 2, 3, 4, 5].map(scaleName), cols = pop === "key" ? 6 : 2, rows = Math.ceil(items.length / cols);
  var pad = 10, cw = (w - 2 * pad - (cols - 1) * 4) / cols, ch = Math.min(22, (h - 2 * pad - 14 - (rows - 1) * 4) / rows);
  textC(pop === "key" ? "Key" : "Scale", x0 + w / 2, y0 + 16, 9, C.label, false);
  for (var i = 0; i < items.length; i++) {
    var cx = x0 + pad + (i % cols) * (cw + 4), cy = y0 + 24 + Math.floor(i / cols) * (ch + 4), on = V[pop] === i, hv = hover === "pop" + i;
    box(cx, cy, cw, ch, on ? C.accent : hv ? C.ctlHi : C.ctl, undefined, 2);
    textC(items[i], cx + cw / 2, cy + ch / 2 + 3.4, 9.5, on ? C.onInk : C.ink, false);
    hit({ x: cx, y: cy, w: cw, h: ch, kind: "pick", name: "pop" + i, i: i });
  }
  hit({ x: x0, y: y0, w: w, h: h, kind: "popbg", name: "popbg", under: true });
}

function paintDials() {
  var c = [KX + 24, KX + 74, KX + 124];
  dial(c[0], 6, "density", "Density", pct(V.density));
  dial(c[1], 6, "variation", "Variation", V.variation <= 0 ? "One note" : pct(V.variation));
  dial(c[2], 6, "gate", "Gate", pct(V.gate));
  dial(c[0], 86, "accent", "Accent", pct(V.accent));
  dial(c[1], 86, "swing", "Swing", V.swing <= 0 ? "Grid" : pct(V.swing));
  dial(c[2], 86, "prob", "Probability", V.prob <= 0 ? "All" : pct(V.prob));
  // SHIFT: the pattern one 16th left / right per click (round the loop)
  var sy = 148, sw = 26, cx = KX + 74, sh = shiftN();
  label("Shift", KX + 6, sy + 11);
  arrowBtn(cx - 30, sy, sw, 16, "left", 1); arrowBtn(cx + 4, sy, sw, 16, "right", 2);
  textR(sh ? (sh > gen.length * 2 ? "-" + (gen.length * 4 - sh) : "+" + sh) : "0", KX + 144, sy + 11.5, 9.5, sh ? C.accent : C.ink, false);
}
function paintActions() {
  action(AX, 8, AW, 26, "new", "New", iconDice, "new", true);
  action(AX, 38, AW, 20, "back", "Back", iconBack, "back", seedHist.length > 0);
  action(AX, 62, AW, 20, "mutate", "Mutate", iconMutate, "mutate", true);
  action(AX, 90, AW, 26, "write", "Write", iconClip, "write", true);
  toggle(AX, 122, AW, 20, "arp", "Arp", iconArp);
  holdToggle(AX, 145, AW, 18);
}

function paint() {
  var sz = mgraphics.size;
  scaleF = Math.min(sz[0] / W0, sz[1] / H0); if (!(scaleF > 0)) scaleF = 1;
  mgraphics.scale(scaleF, scaleF);
  hits = [];
  rect(0, 0, W0, H0, C.bg);
  line(RX - 6.5, 8, RX - 6.5, H0 - 8, C.rule, 1);     // the section rules
  line(KX - 5.5, 8, KX - 5.5, H0 - 8, C.rule, 1);
  line(AX - 6.5, 8, AX - 6.5, H0 - 8, C.rule, 1);
  safe(paintLeft); safe(paintDials); safe(paintActions); safe(paintRoll);
}
var lastError = "", reported = {};
function safe(fn) { try { fn(); } catch (e) { var m = "ostinato panel: " + e; lastError = m; if (!reported[m]) { reported[m] = 1; if (typeof post === "function") post(m + "\n"); } } }

// ---------- mouse ----------
function find(x, y) {
  for (var i = hits.length - 1; i >= 0; i--) { var h = hits[i]; if (!h.under && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; }
  for (i = hits.length - 1; i >= 0; i--) { h = hits[i]; if (h.under && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; }
  return null;
}
function onclick(x, y) {
  x /= scaleF; y /= scaleF;
  var h = find(x, y);
  if (pop && (!h || (h.kind !== "pick" && h.kind !== "popbg" && h.kind !== "menu"))) pop = null;   // a click elsewhere closes the menu
  if (!h) { dirty = true; return; }
  if (h.kind === "knob") drag = { name: h.name, y0: y, v0: V[h.name] };
  else if (h.kind === "part" || h.kind === "style" || h.kind === "bars") setp(h.kind, h.i);
  else if (h.kind === "menu") pop = pop === h.name ? null : h.name;
  else if (h.kind === "pick") { setp(pop, h.i); pop = null; }
  else if (h.kind === "popbg") pop = null;
  else if (h.kind === "step") setp(h.key, V[h.key] + h.d);
  else if (h.kind === "new") newSeed();
  else if (h.kind === "back") backSeed();
  else if (h.kind === "write") { flash("write"); writeNew(); }
  else if (h.kind === "toggle") setp(h.name, V[h.name] > 0.5 ? 0 : 1);
  else if (h.kind === "play") playClick();
  else if (h.kind === "mutate") mutate();
  else if (h.kind === "expand") openEditor();
  else if (h.kind === "nudge") nudge(h.d);
  else if (h.kind === "ruler") drag = { kind: "pan", x0: x, s0: vS };
  else if (h.kind === "rkeys") { if (rollLo === null) rollLo = rollG.lo; drag = { kind: "keys", y0: y, lo0: rollLo }; }
  else if (h.kind === "roll") {
    var c = cellAt(x, y);
    if (c) {
      var n = noteAt(c[0], c[1]);
      if (n) eddel(n.pitch, n.step);
      else { edadd(c[0], c[1], 1); drag = { kind: "len", pitch: c[0], step: c[1] }; }
    }
  }
  dirty = true;
}
function cellAt(x, y) {   // [pitch, step] under the mouse in the roll, or null
  var g = rollG; if (!g || x < g.gx || x > g.gx + g.gw || y < g.gy || y > g.gy + g.gh) return null;
  return [Math.max(0, Math.min(127, Math.ceil(g.hi - (y - g.gy) / g.rowH - 1e-9))), Math.min(g.steps - 1, Math.floor(g.vS + (x - g.gx) / g.gw * g.vN))];
}
function ondrag(x, y, but, cmd, shift) {
  if (!drag) return;
  if (drag.kind === "keys") {   // grab the keys: the rows follow the mouse smoothly (drag down = higher notes come in)
    rollLo = Math.max(0, Math.min(127 - rollRows + 1, drag.lo0 + (y / scaleF - drag.y0) / rollG.rowH)); dirty = true;
    if (!but) drag = null;
    return;
  }
  if (drag.kind === "pan") {   // drag the ruler: move along the pattern
    var gg = rollG; vS = Math.max(0, Math.min(gg.steps - vN, drag.s0 - (x / scaleF - drag.x0) / gg.gw * vN)); dirty = true;
    if (!but) drag = null;
    return;
  }
  if (drag.kind === "len") {   // a new note: drag right = longer (in 16ths)
    var g = rollG, st = Math.floor(g.vS + (x / scaleF - g.gx) / g.gw * g.vN);
    edlen(drag.pitch, drag.step, st - drag.step + 1);
    if (!but) drag = null;
    return;
  }
  y /= scaleF;
  setp(drag.name, Math.round(Math.max(0, Math.min(1, drag.v0 + (drag.y0 - y) * (shift ? 0.0008 : 0.008))) * 1000) / 1000);
  if (!but) drag = null;
}
function ondblclick(x, y) {
  var h = find(x / scaleF, y / scaleF);
  if (h && h.kind === "knob") setp(h.name, specOf(h.name).d);
  if (h && h.kind === "ruler") { vS = 0; vN = gen.length * 4; rollLo = null; dirty = true; }   // the whole pattern again
}
// the mouse wheel over the roll: zoom in / out in time around the mouse; sideways (trackpad) = move along
function onwheel(x, y, wx, wy) {
  x /= scaleF; y /= scaleF;
  var g = rollG, h = find(x, y);
  if (g && h && h.kind === "rkeys") { if (rollLo === null) rollLo = g.lo; rollLo = Math.max(0, Math.min(127 - rollRows + 1, rollLo + (wy > 0 ? 2 : wy < 0 ? -2 : 0))); dirty = true; return; }
  if (!g || !h || (h.kind !== "roll" && h.kind !== "ruler")) return;
  var steps = g.steps, frac = Math.max(0, Math.min(1, (x - g.gx) / g.gw));
  if (Math.abs(wx) > Math.abs(wy)) { vS = Math.max(0, Math.min(steps - vN, vS + (wx > 0 ? -1 : 1) * Math.max(1, vN / 8))); dirty = true; return; }
  if (!wy) return;
  var at = vS + frac * vN;
  vN = Math.max(8, Math.min(steps, vN * (wy > 0 ? 0.8 : 1.25)));
  vS = Math.max(0, Math.min(steps - vN, at - frac * vN));
  dirty = true;
}
function onidle(x, y) {
  var h = find(x / scaleF, y / scaleF), k = h ? h.name : null;
  if (k !== hover) { hover = k; dirty = true; }
  if (k === "roll") { var c = cellAt(x / scaleF, y / scaleF); if (!hoverCell || !c || c[0] !== hoverCell[0] || c[1] !== hoverCell[1]) { hoverCell = c; dirty = true; } }
}
function onidleout() { if (hover) { hover = null; dirty = true; } }
function onresize() { dirty = true; }
