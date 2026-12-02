// MOTIF — the ARP: the pattern's rhythm, your keys' notes. A [js] between [midiin] and [midiout] (ES5).
// All MIDI of the track comes in byte by byte (msg_int, run in the high-priority thread: "immediate") and goes out
// unchanged — except, with ARP on:
//   - notes from 24 (C-1) up are YOUR KEYS: they are held here (the chord the arp plays) and not passed on;
//   - notes below 24 come from MOTIF's clip: each is a ROLE, the rank of the pattern's note among its pitches
//     (0 = its lowest). Role r plays your held note number r (low to high), going up an octave each time the
//     held notes run out — so the arp follows the melody's shape, in the clip's exact timing, velocity and length.
// With no key held the arp is quiet (HOLD: the last chord stays until you play a new one).
// Role 23 (a STAB pattern) plays your whole held chord. Messages from the panel: "arp 0|1", "hold 0|1", "roles <n>".
inlets = 1;
outlets = 2;                  // 0: MIDI bytes; 1: "held <notes>" for the panel (what you hold, for recording)

var ON = 0, HOLD = 0;
var down = [];               // the keys physically down now (HOLD keeps 'held' after they are let go)
var held = [];                // your keys, low to high: [pitch, ...]
var sounding = {};            // "ch:role" -> the notes it plays now (for its note-off)
var count = {};               // "ch:note" -> how many roles hold this note now
var ROLES = 0;                // how many different roles the pattern has (the panel says: "roles <n>"; 0 = not told)
var CHORD = 23;               // the STAB role: play your whole chord
var st = 0, need = 0, data = [];   // the MIDI parser: running status, data bytes still to come
var KEYS_FROM = 24;

function out3(a, b, c) { outlet(0, a); outlet(0, b); outlet(0, c); }
function msgLen(s) { var h = s & 0xf0; return h === 0xc0 || h === 0xd0 ? 1 : 2; }

function note(stat, p, v) {
  var ch = stat & 0x0f, on = (stat & 0xf0) === 0x90 && v > 0;
  if (!ON) { out3(stat, p, v); return; }
  if (p >= KEYS_FROM) {                         // your keys: the chord
    var di = down.indexOf(p);
    if (on) {
      if (HOLD && !down.length) held = [];       // HOLD: a new chord (after all keys were up) replaces the old one
      if (di < 0) down.push(p);
      if (held.indexOf(p) < 0) { held.push(p); held.sort(function (a, b) { return a - b; }); }
    } else {
      if (di >= 0) down.splice(di, 1);
      var i = held.indexOf(p);
      if (!HOLD && i >= 0) held.splice(i, 1);   // without HOLD a released key leaves the chord
    }
    tellHeld();
    return;
  }
  var k = ch + ":" + p;                         // a role from the clip
  if (on) {
    if (!held.length) return;
    if (sounding[k]) { var old = sounding[k]; delete sounding[k]; for (var o = 0; o < old.length; o++) release(ch, old[o]); }
    var qs = p === CHORD ? held.slice() : [place(p)];   // role 23: your whole chord (STAB)
    sounding[k] = qs;
    for (var j = 0; j < qs.length; j++) press(ch, qs[j], v);
  } else if (sounding[k]) {
    var was = sounding[k]; delete sounding[k];
    for (var m = 0; m < was.length; m++) release(ch, was[m]);
  }
}
// role r -> your note. With few roles each is one of your notes, octave by octave; with more roles than two octaves
// of your notes the melody's shape is squeezed into those two octaves (it never flies off into the top register)
function place(r) {
  var n = held.length, span = n * 2, idx = r;
  if (ROLES > span) idx = Math.round(r * (span - 1) / Math.max(1, ROLES - 1));
  var q = held[idx % n] + 12 * Math.floor(idx / n);
  return q > 127 ? 127 : q;
}
// two roles can land on the same note: it is struck again, and ends only when the last of them ends
function press(ch, q, v) {
  var key = ch + ":" + q;
  if (count[key]) out3(0x80 | ch, q, 0);
  count[key] = (count[key] || 0) + 1;
  out3(0x90 | ch, q, v);
}
function release(ch, q) {
  var key = ch + ":" + q;
  if (!count[key]) return;
  count[key]--;
  if (!count[key]) { delete count[key]; out3(0x80 | ch, q, 0); }
}

function msg_int(b) {
  b = b & 0xff;
  if (b >= 0xf8) { outlet(0, b); return; }      // clock / start / stop: straight through
  if (b >= 0x80) {
    st = b; data = [];
    if (b >= 0xf0) { outlet(0, b); need = 0; return; }   // system messages / sysex: passed on as they are
    need = msgLen(b);
    return;
  }
  if (st >= 0xf0 || st === 0) { outlet(0, b); return; }   // sysex / system data
  data.push(b);
  if (data.length < need) return;
  var d = data; data = [];                       // a whole message (running status keeps st)
  var h = st & 0xf0;
  if (h === 0x90 || h === 0x80) note(st, d[0], d[1]);
  else if (need === 1) { outlet(0, st); outlet(0, d[0]); }
  else out3(st, d[0], d[1]);
}
msg_int.immediate = 1;

// ARP on / off: everything that sounds from the arp is ended; the held keys are forgotten
function arp(v) {
  var on = +v > 0.5 ? 1 : 0;
  if (on === ON) return;
  allOff();
  ON = on;
  held = []; down = [];
}
// HOLD on / off: off = only the keys still down stay in the chord
function hold(v) {
  HOLD = +v > 0.5 ? 1 : 0;
  if (!HOLD) held = down.slice().sort(function (a, b) { return a - b; });
}
function allOff() {
  for (var key in count) { var a = key.split(":"); out3(0x80 | +a[0], +a[1], 0); }
  sounding = {}; count = {};
}
function tellHeld() { outlet(1, ["held"].concat(held)); }
function roles(n) { ROLES = Math.max(0, +n || 0); }
