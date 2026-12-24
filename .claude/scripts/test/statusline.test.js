const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { spawnSync } = require("child_process");
const { formatStatusLine } = require("../statusline.js");

const SCRIPT = path.join(__dirname, "..", "statusline.js");
const strip = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");
const inp = (tokens, cost = 1.234) => ({
  model: { display_name: "Opus" },
  context_window: tokens === undefined ? undefined : { total_input_tokens: tokens },
  cost: { total_cost_usd: cost },
});

test("通常表示", () => {
  assert.equal(strip(formatStatusLine(inp(123456), "main")), "Opus | main | ctx 123k | $1.23");
});
test("context_window が無い → ctx -", () => {
  assert.equal(strip(formatStatusLine(inp(undefined), "main")), "Opus | main | ctx - | $1.23");
});
test("branch が null → ブランチの欄を出さない", () => {
  assert.equal(strip(formatStatusLine(inp(5000), null)), "Opus | ctx 5k | $1.23");
});
test("99,999 は色なし、100,000 と 150,000 はそれぞれ別の色コードを含む", () => {
  const low = formatStatusLine(inp(99999), "main");
  const mid = formatStatusLine(inp(100000), "main");
  const high = formatStatusLine(inp(150000), "main");
  assert.equal(low, strip(low));
  assert.notEqual(mid, strip(mid));
  assert.notEqual(high, strip(high));
  assert.notEqual(mid.replace(/\d+k/, ""), high.replace(/\d+k/, ""));
});
test("費用や model が欠けていても落ちない", () => {
  assert.equal(strip(formatStatusLine({}, null)), "? | ctx - | $0.00");
});
test("実行：stdin が壊れていても exit 0", () => {
  const r = spawnSync("node", [SCRIPT], { input: "{broken", encoding: "utf8" });
  assert.equal(r.status, 0);
});
