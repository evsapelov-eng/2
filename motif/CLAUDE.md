# MOTIF — rules for Claude Code
- The generator is `src/core.js` (ES5 only: it runs in Max's jsui — no let/const/arrow, no Math.imul, no ES6 methods).
  The panel is `src/ui.js`; `tools/build_device.py` bundles both (+ the SPEC from `tools/spec.py`) into one jsui file.
- Style rules live in `docs/STYLE_RESEARCH.md` and are tested in `tests/core.test.js` (e.g. techno bass never on a
  kick step, VARIATION 0 = one note, DENSITY only adds notes). Change a rule = change the doc and the test with it.
- LiveAPI only after live.thisdevice -> deferlow -> "liveinit"; never from an observer callback.
- After a change: `npm test`; for musical changes also `node tools/examples.js` and listen.
- Own design: do not copy the look, names or layout of a commercial device.
- Replies to the user in Russian.
