const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const {test} = require("node:test");
const assert = require("node:assert/strict");

const html = readFileSync(join(__dirname, "index.html"), "utf8");
const source = html.match(/<script id="rf-rules">([\s\S]*?)<\/script>/)[1];
const {layout, layoutNtc, evaluate, outerAclrLimits, eutraMeasurementPoint, nrMeasurementPoint} = runInNewContext(
  source + "\n({layout, layoutNtc, evaluate, outerAclrLimits, eutraMeasurementPoint, nrMeasurementPoint})"
);

test("TC21 places edge carriers first, then alternates NR and E-UTRA", () => {
  const result = layout(20, 4);
  assert.equal(result.carriers.map(c => c.center).join(), "2112.5,2117.5,2122.5,2127.5");
  assert.equal(result.carriers.map(c => c.rat).join(), "NR,NR,E-UTRA,E-UTRA");
  assert.equal(result.remaining, 0);
});
test("the interpretation selects each standard's limits directly from the BS class", () => {
  assert.equal(outerAclrLimits("A", "ts").relativeLimit, 44.2);
  assert.equal(outerAclrLimits("A", "ts").absoluteLimit, -13);
  assert.equal(outerAclrLimits("A", "en").absoluteLimit, -15);
  assert.equal(outerAclrLimits("MR", "ts").absoluteLimit, -25);
  assert.equal(outerAclrLimits("LA", "en").absoluteLimit, -32);
});
test("paired E-UTRA second upper neighbor uses RF-edge offset and TX-center spacing", () => {
  const upper = eutraMeasurementPoint(10, "upper", 2, 2150, 2144.9);
  assert.deepEqual([upper.edgeOffset, upper.neighbor, upper.spacing.toFixed(3), upper.filterMHz], [15, 2165, "20.100", 9]);
  const lower = eutraMeasurementPoint(1.4, "lower", 1, 2110, 2110.7);
  assert.deepEqual([lower.edgeOffset, lower.neighbor, lower.filterMHz], [0.7, 2109.3, 1.08]);
});
test("paired UTRA uses fixed RRC offsets while synchronized unpaired keeps the E-UTRA square filter", () => {
  const rrc = eutraMeasurementPoint(10, "upper", 2, 2150, 2145, "paired-rrc");
  assert.deepEqual([rrc.edgeOffset, rrc.neighbor, rrc.spacing, rrc.filterMHz, rrc.txFilterMHz, rrc.table], [7.5, 2157.5, 12.5, 3.84, 9, 1]);
  const sync = eutraMeasurementPoint(3, "lower", 1, 2570, 2571.5, "unpaired-eutra");
  assert.deepEqual([sync.edgeOffset, sync.neighbor, sync.spacing, sync.filterMHz, sync.table], [1.5, 2568.5, 3, 2.7, 2]);
});
test("TC21 respects the declared carrier count and preserves edge anchors", () => {
  const result = layout(20, 3);
  assert.equal(result.carriers.map(c => c.center).join(), "2112.5,2117.5,2127.5");
  assert.equal(result.remaining, 5);
});
test("TC21 stops once the declared RF bandwidth is filled", () => {
  assert.equal(layout(10, 4).carriers.length, 2);
  assert.equal(layout(10, 4).remaining, 0);
});
test("TC21 rejects inputs outside the verified branch", () => {
  assert.throws(() => layout(9, 4), /范围/);
  assert.throws(() => layout(20, 2.5), /范围/);
});
test("45 dB passes the external relative test and fails the demo internal rule", () => {
  assert.equal(evaluate("45", "matched", "external").status, "pass");
  assert.equal(evaluate("45", "matched", "internal").status, "fail");
});
test("external threshold is strict and internal threshold is inclusive", () => {
  assert.equal(evaluate("44.2", "matched", "external").status, "fail");
  assert.equal(evaluate("44.21", "matched", "external").status, "pass");
  assert.equal(evaluate("46.0", "matched", "internal").status, "pass");
});
test("invalid or missing measurement gives no decision", () => {
  for (const value of ["", " ", "Infinity", "0x30"]) {
    assert.equal(evaluate(value, "matched", "external").status, "missing");
  }
  assert.equal(evaluate("47", "", "internal").status, "missing");
});
test("method mismatch affects only the rule whose conditions do not match", () => {
  assert.equal(evaluate("47", "mismatch", "internal").status, "incompatible");
  assert.equal(evaluate("47", "matched", "external").status, "pass");
});

test("NTC21 adds E-UTRA on the low sub-block and NR on the high sub-block", () => {
  const result = layoutNtc(30, 4, 80, 20);
  assert.equal(result.carriers.map(c => c.rat).join(), "NR,E-UTRA,NR,E-UTRA");
  assert.equal(result.carriers.map(c => c.order).join(), "1,3,4,2");
  assert.equal(result.remaining, 10);
  assert.equal(result.powerPerCarrier, 20);
  assert.equal(layoutNtc(20, 4, 80, 20).powerPerCarrier, null);
});

test("20 MHz n1 second neighbors preserve the NR and E-UTRA measurement settings", () => {
  const nr = nrMeasurementPoint(20, 2, "nr");
  const eutra = nrMeasurementPoint(20, 2, "eutra");
  assert.deepEqual([nr.offset, nr.filterMHz, eutra.offset, eutra.filterMHz, eutra.txFilterMHz], [40, 19.08, 17.5, 4.5, 19.08]);
});
