// The cases shared with tools/test_parsers.py (tests/fixtures/spools-paridade.json): the viewer must keep
// giving the recorded spool records. When a change of the calculation is on purpose, regenerate the file
// (node desktop/test/helpers/make-spool-fixture.js) and make tools/pvs_spools.py give the same.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const LIB = pathToFileURL(path.join(__dirname, "..", "..", "viewer", "lib", "spools.js")).href;
const FIXTURE = path.join(__dirname, "..", "..", "tests", "fixtures", "spools-paridade.json");

test("spool records of the shared cases (parity with tools/pvs_spools.py)", async () => {
  const { findSpools, spoolRecord } = await import(LIB);
  const doc = JSON.parse(fs.readFileSync(FIXTURE, "utf8"));
  const s = findSpools(doc.tree)[0];
  assert.ok(doc.cases.length >= 9);
  for (const c of doc.cases) {
    const geom = { pos: Float32Array.from(c.geom.pos), edges: Uint32Array.from(c.geom.edges) };
    const rec = JSON.parse(JSON.stringify(spoolRecord(s, geom, doc.options))); // as written to the file
    assert.deepEqual(rec, c.record, c.name);
  }
});
