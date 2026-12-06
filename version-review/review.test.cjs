const assert = require("node:assert/strict");
const {test} = require("node:test");
const {extractAclrTables, mappingRows, renderComparison} = require("./review.cjs");

test("separate changes to paired and unpaired tables and keep mapping version anchors", () => {
  const text = "Table 6.6.4.5.1-1: Paired\n\n<table><tr><td>44.2</td></tr></table>\n\nTable 6.6.4.5.1-2: Unpaired\n\n<table><tr><td>UTRA</td></tr></table>";
  const tables = extractAclrTables(text);
  assert.equal(tables.size, 2);
  const input = {DOCUMENTS: [
    {VERSION: "18.8.0", NODES: [{UID: "EXT-A", SOURCE: "3GPP TS 37.141 V18.8.0", LOCATOR: "§6.6.4.5.1，表 6.6.4.5.1-2"}]},
    {UID: "DOC-ACLR-MAPPINGS", NODES: [{UID: "MAP-A", TITLE: "Old", RELATIONS: [{TYPE: "Parent", VALUE: "EXT-A"}]}]},
  ]};
  assert.equal(mappingRows(input, "18.9.0").length, 0);
  assert.equal(mappingRows(input, "18.8.0")[0].tables.join(), "6.6.4.5.1-2");
});

test("NR mappings track both outer tables and stay clear of unrelated gap changes", () => {
  const data = {DOCUMENTS: [
    {VERSION: "18.9.0", NODES: [{UID: "NR", SOURCE: "3GPP TS 37.141 V18.9.0", LOCATOR: "表 6.6.4.5.6-1，表 6.6.4.5.6-2"}]},
    {UID: "DOC-ACLR-MAPPINGS", NODES: [{UID: "MAP-NR", TITLE: "NR", RELATIONS: [{TYPE: "Parent", VALUE: "NR"}]}]},
  ]};
  assert.deepEqual(mappingRows(data, "18.9.0")[0].tables, ["6.6.4.5.6-1", "6.6.4.5.6-2"]);
  const capture = (absolute, gap) => ({method: "same", limits: new Map([
    ["6.6.4.5.1", {applicability: "same", tables: new Map()}],
    ["6.6.4.5.6", {applicability: "same", tables: new Map([
      ["6.6.4.5.6-1", "same"], ["6.6.4.5.6-2", absolute], ["6.6.4.5.6-2a", gap],
    ])}],
  ])});
  const original = capture("absolute", "gap");
  const gapChanged = renderComparison("18.9.0", "18.10.0", original, capture("absolute", "changed"), data);
  assert.match(gapChanged, /MAP-NR.*所查依据未发现变化/);
  const absoluteChanged = renderComparison("18.9.0", "18.10.0", original, capture("changed", "gap"), data);
  assert.match(absoluteChanged, /MAP-NR.*建议复核 · 表 6\.6\.4\.5\.6-2（有变化）/);
});
