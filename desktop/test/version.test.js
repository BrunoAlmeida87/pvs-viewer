// One version for the whole project: the viewer (ui/util.js), the desktop app (package.json, which
// names the .exe) and the spool tool (tools/pvs_spools.py, written into the exported packages).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..", "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");

test("viewer, desktop app and spool tool have the same version", () => {
  const viewer = read("viewer/ui/util.js").match(/export const VERSION = "([^"]+)"/)[1];
  const pkg = JSON.parse(read("desktop/package.json")).version;
  const lock = JSON.parse(read("desktop/package-lock.json"));
  const spools = read("tools/pvs_spools.py").match(/^VERSION = "([^"]+)"/m)[1];
  assert.match(viewer, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg, viewer, "desktop/package.json");
  assert.equal(lock.version, viewer, "desktop/package-lock.json");
  assert.equal(lock.packages[""].version, viewer, "desktop/package-lock.json (packages)");
  assert.equal(spools, viewer, "tools/pvs_spools.py");
});
