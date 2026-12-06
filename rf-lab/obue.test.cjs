const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");
const {test} = require("node:test");
const assert = require("node:assert/strict");

const page = readFileSync(join(__dirname, "obue.html"), "utf8");
const rules = page.match(/<script id="obue-rules">([\s\S]*?)<\/script>/)[1];
const {lookup, spuriousLimit, parseTrace, classifyTrace, gapObue, caclrOffsets, caclrRatio} = runInNewContext(rules + "\n({lookup, spuriousLimit, parseTrace, classifyTrace, gapObue, caclrOffsets, caclrRatio})");
test("OBUE table is half-open, with the published measurement-bandwidth gap", () => {
  assert.equal(lookup(0.05).limit, -7);
  assert.equal(lookup(5.05).limit, -14);
  assert.equal(lookup(10.049).bandwidth, 100);
  assert.equal(lookup(10.05), undefined);
  assert.equal(lookup(10.499), undefined);
  assert.equal(lookup(10.5).bandwidth, 1000);
  assert.equal(lookup(40), undefined);
});

test("Band 1 mandatory spurious limits exclude the OBUE region", () => {
  assert.equal(spuriousLimit(2150, "B").kind, "excluded");
  assert.equal(spuriousLimit(30, "B").bandwidth, 100);
  assert.equal(spuriousLimit(2300, "A").limit, -13);
  assert.equal(spuriousLimit(2300, "B").limit, -30);
});

test("OBUE trace comparison preserves the measurement bandwidth", () => {
  const points = parseTrace("frequency_hz,power_dbm,measurement_bw_hz\n2142550000,-10.5,100000\n2152000000,-14,1000000\n2152000000,-30,100000");
  const results = points.map(point => classifyTrace(point));
  assert.equal(results.map(result => result.kind).join(), "pass,fail,bandwidth");
});

test("FSW single RMS spectrum uses the documented data header and RBW", () => {
  const input = "Type;FSW-26;\r\nMode;ANALYZER;\r\nRBW;1000000;Hz\r\nx-Unit;Hz;\r\ny-Unit;dBm;\r\nTrace 1;;\r\nDetector;RMS;\r\nValues;2;\r\n2152000000;-17\r\n2300000000;-25\r\n";
  const points = parseTrace(input);
  assert.equal(points.length, 2);
  assert.equal(points[0].bandwidth, 1000000);
  assert.equal(classifyTrace(points[1], "B").kind, "fail");
  assert.equal(classifyTrace(points[1], "A").kind, "pass");
  assert.throws(() => parseTrace(input.replace("Detector;RMS", "Detector;AUTOPEAK")), /RMS/);
});

test("the configured RF edge changes the OBUE end and measured offset", () => {
  assert.equal(lookup(9.99, 2170).limit, -14);
  assert.equal(lookup(10, 2170), undefined);
  const point = {frequency: 2162550000, power: -11, bandwidth: 100000};
  const result = classifyTrace(point, "B", 2160);
  assert.equal(result.offset, 2.55);
  assert.equal(result.limit, -10.5);
});

test("Option 2 lower-edge results use the centre-offset table and matched RBW", () => {
  const settings = {option: "2", side: "lower"};
  assert.equal(lookup(0.015, 2120, settings).bandwidth, 30);
  assert.equal(lookup(1.015, 2120, settings).limit, -26);
  assert.equal(lookup(1.5, 2120, settings).bandwidth, 1000);
  assert.equal(lookup(20, 2120, settings), undefined);
  const lower = {frequency: 2119700000, power: -16, bandwidth: 30000};
  assert.equal(classifyTrace(lower, "B", 2120, settings).limit.toFixed(3), "-15.275");
  assert.equal(classifyTrace({...lower, frequency: 2120300000}, "B", 2120, settings).kind, "outside");
});

test("NTC21 gap calculations combine the two powers in linear units", () => {
  assert.equal(caclrOffsets(15).join(), "7.5");
  assert.equal(caclrOffsets(20).length, 0);
  assert.equal(caclrRatio(43, 43, 0).toFixed(2), "46.01");
  const mixed = gapObue(20, 2.5);
  assert.equal(mixed.bandwidth, 100);
  assert.equal(mixed.farBandwidth, 1000);
  assert.equal(mixed.farLevel, -25);
  assert.equal(mixed.limit.toFixed(2), "-10.28");
  assert.equal(gapObue(20, 0.2), undefined);
  const point = {frequency: 2117500000, power: -11, bandwidth: 100000};
  const result = classifyTrace(point, "B", 2140, {gapWidth: 20});
  assert.equal(result.rule, "间隙 OBUE");
  assert.equal(result.margin.toFixed(2), "0.72");
});

test("dedicated FSW spurious table reads per-peak frequency, power and RBW", () => {
  const input = "Type;FSW-26;\nMode;ANALYZER; SPURIOUS;\nx-Unit;Hz;\ny-Unit;dBm;\nValues;2;\n0;2181000000;2500000000;1000000;2300000000;-25;-12;PASS;\n0;2100000000;2500000000;1000000;2152000000;-12;-5;PASS;\n";
  const peaks = parseTrace(input);
  assert.equal(peaks[0].bandwidth, 1000000);
  assert.equal(classifyTrace(peaks[0], "B").margin, -5);
  assert.equal(classifyTrace(peaks[1], "B").kind, "outside");
});

test("OBUE test tables shift only the near rows and receiver band uses 100 kHz", () => {
  assert.equal(lookup(2.55, 2140, {criterion: "test"}).limit, -9);
  assert.equal(lookup(0.315, 2120, {side: "lower", option: "2", criterion: "test"}).limit, -14);
  assert.equal(lookup(12, 2140, {criterion: "test"}).limit, -15);
  assert.equal(gapObue(20, 2.5, "test").limit.toFixed(2), "-8.82");
  assert.equal(spuriousLimit(1950, "B", "receiver").limit, -96);
  assert.equal(spuriousLimit(1950, "B", "receiver").bandwidth, 100);
  assert.equal(spuriousLimit(2300, "B", "receiver").kind, "outside");
});
