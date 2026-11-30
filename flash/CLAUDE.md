# FLASH — rules for Claude Code
- Parameters live in `tools/spec.py`; the voice in `gen/voice.part.genexpr`. Never edit `gen/flash.genexpr`
  or the SPEC block of `js/flash_ui.js` by hand: `npm run gen`. Every History is listed after `// ===== state =====`.
- gen~ subset (FLØCK's lessons from real Max): functions first, then Param/Data/History; History written only
  at the top level at the end; no loops; no exponent literals (1e-9); no gen~ operator names as locals.
  `tools/genexpr.js` lints this — the tests fail on a violation. Keep the codebox under 32767 characters.
- The panel maps (valueText / M / progAt / the display) must match the engine's formulas; the tests check it.
- LiveAPI only after live.thisdevice -> deferlow -> "liveinit" (never in global code).
- After a change: `npm test`; after DSP changes also `npm run render` and look at the levels (top of a rise
  about -14 .. -17 dB RMS) and the spectrogram.
- Own design: do not copy the look, names or layout of a commercial device.
- Replies to the user in Russian.
