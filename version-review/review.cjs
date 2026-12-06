const {execFileSync} = require("node:child_process");
const {readFileSync, writeFileSync} = require("node:fs");
const {join} = require("node:path");
const {pathToFileURL} = require("node:url");

const root = join(__dirname, "..");
const windows = process.platform === "win32";
const spec = "TS 37.141";
const testMethod = "6.6.4.4";
const limitScopes = [
  {section: "6.6.4.5.1", rat: "E-UTRA", tables: ["1", "2"]},
  {section: "6.6.4.5.6", rat: "NR", tables: ["1", "2", "2a"]},
];
const tablePattern = /^Table[ \t]+(\d+(?:\.\d+)+-[a-z0-9]+)[ \t]*:[^\n]*\n\s*<table\b[\s\S]*?<\/table>/gim;

function normalize(text) {
  return text.replace(/\s+/g, " ").trim();
}

function extractAclrTables(text) {
  return new Map(Array.from(text.matchAll(tablePattern), match => [match[1], normalize(match[0])]));
}

function nodes(document) {
  return (document.NODES ?? []).flatMap(node => [node, ...nodes(node)]);
}

function mappingRows(data, baseline) {
  const sourceRequirements = new Map();
  for (const document of data.DOCUMENTS.filter(document => document.VERSION === baseline)) {
    for (const node of nodes(document)) {
      if (!node.UID || !node.SOURCE?.startsWith("3GPP " + spec + " V")) continue;
      const tables = [...(node.LOCATOR ?? "").matchAll(/表\s*(\d+(?:\.\d+)+-[a-z0-9]+)/ig)].map(match => match[1]);
      sourceRequirements.set(node.UID, tables.length ? tables : [undefined]);
    }
  }

  const mappings = data.DOCUMENTS.find(document => document.UID === "DOC-ACLR-MAPPINGS");
  if (!mappings) throw new Error("StrictDoc 导出缺少 ACLR 映射文档");
  return nodes(mappings).flatMap(node => {
    const parents = (node.RELATIONS ?? []).filter(link => link.TYPE === "Parent" && sourceRequirements.has(link.VALUE));
    if (!parents.length) return [];
    return [{
      id: node.UID,
      title: node.TITLE,
      tables: [...new Set(parents.flatMap(link => sourceRequirements.get(link.VALUE)))],
    }];
  });
}

function compare(oldValue, newValue) {
  if (!oldValue || !newValue) return "missing";
  return oldValue === newValue ? "same" : "changed";
}

function readSection(version, section, subsections = false) {
  const args = [
    "get-section", "--db", join(root, "work", "evidence", "rel18-18.9.0.db"),
    "--version-cache", join(root, "work", "evidence", "versions.db"), "--version", version,
  ];
  if (subsections) args.push("--subsections");
  args.push(spec, section);
  const exe = join(root, "work", "upstream", "3gpp-mcp-v1.3.0", windows ? "3gpp-mcp.exe" : "3gpp-mcp");
  const text = execFileSync(exe, args, {encoding: "utf8", timeout: 90000, windowsHide: true});
  const [source, ...lines] = text.split(/\r?\n/);
  if (!source.startsWith("[Source: " + spec + " v" + version + " ") || !lines.some(line => line.trim())) {
    throw new Error("无法确认 " + version + " " + section + " 的正文");
  }
  return lines.join("\n");
}

function capture(version) {
  return {
    method: normalize(readSection(version, testMethod, true)),
    limits: new Map(limitScopes.map(({section}) => {
      const text = readSection(version, section);
      return [section, {applicability: normalize(text.replace(tablePattern, "")), tables: extractAclrTables(text)}];
    })),
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => (
    {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[character]
  ));
}

function evidenceLink(version, section, label) {
  const url = "http://127.0.0.1:18080/specs/TS%2037.141/sections/" + section + "?version=" + version;
  return "<a href=\"" + url + "\">" + label + "</a>";
}

const states = {same: "未发现变化", changed: "有变化", missing: "需核对原文"};

function renderComparison(from, to, previous, next, data) {
  const method = {id: "method", name: "测试方法 §" + testMethod, section: testMethod, state: compare(previous.method, next.method)};
  const checks = [method, ...limitScopes.flatMap(({section, rat, tables}) => {
    const oldLimits = previous.limits.get(section);
    const newLimits = next.limits.get(section);
    return [
      {id: section, name: rat + " 适用说明 §" + section, section, state: compare(oldLimits.applicability, newLimits.applicability)},
      ...tables.map(suffix => {
        const number = section + "-" + suffix;
        return {id: number, name: "表 " + number, section, state: compare(oldLimits.tables.get(number), newLimits.tables.get(number))};
      }),
    ];
  })];
  const byId = new Map(checks.map(check => [check.id, check]));
  const mappings = mappingRows(data, from);
  const baseLink = pathToFileURL(join(root, "work", "strictdoc", "export", "html", "spec-bridge", "30-aclr-mappings.sdoc.html")).href;
  const mappingHtml = mappings.map(mapping => {
    const tableChecks = mapping.tables.map(number => byId.get(number) ??
      {name: number ? "未纳入比较的表 " + number : "未定位表号", state: "missing"});
    const applicable = [...new Set(mapping.tables.map(number => byId.get(number?.split("-")[0])).filter(Boolean))];
    const relevant = [method, ...applicable, ...tableChecks];
    const concerns = relevant.filter(check => check.state !== "same");
    return "<li><a href=\"" + escapeHtml(baseLink + "#" + mapping.id) + "\">" + escapeHtml(mapping.id) +
      " · " + escapeHtml(mapping.title) + "</a><br><span class=\"" + (concerns.length ? "review" : "") + "\">" +
      (concerns.length ? "建议复核 · " + escapeHtml(concerns.map(check => check.name + "（" + states[check.state] + "）").join("、"))
        : "所查依据未发现变化") + "</span></li>";
  }).join("");
  const rows = checks.map(check => "<tr><td>" + check.name + "</td><td class=\"" +
    (check.state === "same" ? "" : "review") + "\">" + states[check.state] + "</td><td>" +
    evidenceLink(from, check.section, "旧版") + " · " + evidenceLink(to, check.section, "新版") + "</td></tr>").join("");
  return "<section><h2>V" + from + " → V" + to + "</h2><table><thead><tr><th>证据</th><th>对照结果</th><th>条款</th></tr></thead><tbody>" +
    rows + "</tbody></table><h3>绑定旧版的映射</h3>" +
    (mappingHtml ? "<ul>" + mappingHtml + "</ul>" : "<p>当前样本没有绑定该基线的映射。</p>") + "</section>";
}

function run(args) {
  const defaultPairs = [["18.8.0", "18.9.0"], ["18.9.0", "18.10.0"]];
  const pairs = args.length === 0 ? defaultPairs : [args];
  if (pairs.some(pair => pair.length !== 2 || pair.some(version => !/^18\.\d+\.\d+$/.test(version)) || pair[0] === pair[1])) {
    throw new Error("请输入两个不同的 Release 18 版本，例如 18.9.0 18.10.0");
  }
  const exportRoot = join(root, "work", "strictdoc", "export");
  const strictDoc = join(root, "work", "strictdoc", ".venv", windows ? "Scripts" : "bin", windows ? "strictdoc.exe" : "strictdoc");
  execFileSync(strictDoc, ["export", join(root, "spec-bridge"), "--formats", "html,json",
    "--output-dir", exportRoot, "--no-parallelization"], {encoding: "utf8", timeout: 90000, windowsHide: true});
  const data = JSON.parse(readFileSync(join(exportRoot, "json", "index.json"), "utf8"));
  const captures = new Map([...new Set(pairs.flat())].map(version => [version, capture(version)]));
  const sections = pairs.map(([from, to]) => renderComparison(from, to, captures.get(from), captures.get(to), data)).join("\n");
  const template = readFileSync(join(__dirname, "review-template.html"), "utf8");
  writeFileSync(join(__dirname, "index.html"), template.replace("<!-- results -->", () => sections));
  process.stdout.write("ACLR version review refreshed.\n");
}

if (require.main === module) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(error.message + "\n");
    process.exitCode = 1;
  }
}
module.exports = {extractAclrTables, mappingRows, renderComparison};
