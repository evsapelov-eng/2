// Renders the panel to SVG (node, mgraphics shim) — for screenshots and the UI tests. NOT Max.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const { makeShim } = require("../tests/shim");
function boot(setup) {
  const mg = makeShim(1700, 169), out = [];
  // outlet: like the device, a parameter value comes back to the panel as "p <name> <value>" (live.dial loop)
  const ctx = vm.createContext({ mgraphics: mg, outlet(...a) { out.push(a); if (a.length === 3 && ctx.P && ctx.P[a[1]]) ctx.p(a[1], a[2]); }, post() {}, Task: function () { this.repeat = () => {}; this.cancel = () => {}; } });
  // Max's [jsui] is ES5: remove what it does not have, so the tests fail where Max would
  vm.runInContext("['tanh','sinh','cosh','log10','log2','sign','cbrt','hypot','trunc','fround','expm1','log1p'].forEach(function (k) { delete Math[k]; });" +
    "delete Array.prototype.includes; delete Array.prototype.find; delete Array.prototype.fill; delete Array.prototype.findIndex; delete String.prototype.includes;" +
    "delete String.prototype.padStart; delete String.prototype.repeat; delete Object.assign; delete Object.entries; delete Object.values;", ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", "flash_ui.js"), "utf8"), ctx);
  mg.size = [ctx.W0, 169];   // the jsui box is as wide as the panel says (tools/build_device.py)
  if (setup) vm.runInContext(setup, ctx);
  return { ctx, mg, out, svg() { mg.reset(); ctx.paint(); return mg.svg(); } };
}
module.exports = { boot };
if (require.main === module) {
  const dir = process.argv[2] || ".";
  const a = boot("note(60, 120); hitno(1); state(1); prog(0.45);");
  fs.writeFileSync(path.join(dir, "flash_main.svg"), a.svg());
  const b = boot("patchMode = true; selSrc = 2;");
  fs.writeFileSync(path.join(dir, "flash_patch.svg"), b.svg());
  const c = boot("loadPreset(3);");
  fs.writeFileSync(path.join(dir, "flash_snare.svg"), c.svg());
  console.log("W0", a.ctx.W0, "errors:", a.ctx.lastError || "-", b.ctx.lastError || "-");
}
