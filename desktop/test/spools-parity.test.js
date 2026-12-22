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

// lib/spoolworker.js (where the page computes the spools) in a Node worker thread: the same record as the
// shared cases, an empty record without geometry, and an error (not a crash) for a damaged .ol.
test("spool worker answers with the same records", async () => {
  const { Worker } = require("node:worker_threads");
  const url = pathToFileURL(path.join(__dirname, "..", "..", "viewer", "lib", "spoolworker.js")).href;
  const w = new Worker(`
    const { parentPort } = require("node:worker_threads");
    globalThis.self = { postMessage: (m) => parentPort.postMessage(m) };
    import(${JSON.stringify(url)}).then(() => parentPort.on("message", (data) => self.onmessage({ data })));`, { eval: true });
  const waiting = new Map();
  w.on("message", (m) => { const r = waiting.get(m.id); waiting.delete(m.id); r(m); });
  let id = 0;
  const ask = (msg) => new Promise((r) => { const i = ++id; waiting.set(i, r); w.postMessage({ id: i, ...msg }); });
  try {
    const { findSpools } = await import(LIB);
    const doc = JSON.parse(fs.readFileSync(FIXTURE, "utf8"));
    const spool = findSpools(doc.tree)[0];
    for (const c of doc.cases.slice(0, 3)) {
      const r = await ask({ spool, opts: doc.options, geom: { pos: Float32Array.from(c.geom.pos), edges: Uint32Array.from(c.geom.edges) } });
      assert.equal(r.geometry, true);
      assert.deepEqual(JSON.parse(JSON.stringify(r.record)), c.record, c.name);
    }
    const empty = await ask({ spool, opts: doc.options });
    assert.equal(empty.geometry, false);
    assert.ok(empty.record.avisos.some((a) => /sem geometria/.test(a)));
    const bad = await ask({ spool, opts: doc.options, ol: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]).buffer });
    assert.ok(bad.error, JSON.stringify(bad));
  } finally { await w.terminate(); }
});
