const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { ALERT_TEXT } = require("../context_size.js");
const { buildStopMessage } = require("../stop_alert.js");

const SCRIPT = path.join(__dirname, "..", "stop_alert.js");
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), "alert-test-")); }

test("149,999 → null、firstTime は呼ばれない", () => {
  let called = false;
  assert.equal(buildStopMessage(149999, () => { called = true; return true; }), null);
  assert.equal(called, false);
});
test("150,000 で初回 → ALERT_TEXT", () => {
  assert.equal(buildStopMessage(150000, () => true), ALERT_TEXT);
});
test("150,000 以上・2回目 → null", () => {
  assert.equal(buildStopMessage(180000, () => false), null);
});
test("tokens が null → null", () => {
  assert.equal(buildStopMessage(null, () => true), null);
});
test("実行：出力は {systemMessage} だけで additionalContext / decision を含まない", () => {
  const d = tmp();
  const t = path.join(d, "t.jsonl");
  fs.writeFileSync(t, JSON.stringify({ message: { role: "assistant", usage: { cache_read_input_tokens: 160000 } } }) + "\n");
  const r = spawnSync("node", [SCRIPT], { input: JSON.stringify({ transcript_path: t, scratchpad_dir: path.join(d, "sp") }), encoding: "utf8" });
  assert.equal(r.status, 0);
  const o = JSON.parse(r.stdout);
  assert.deepEqual(Object.keys(o), ["systemMessage"]);
  assert.equal(o.systemMessage, ALERT_TEXT);
});
test("実行：scratchpad が同じでも session_id が変われば（/clear 後）また出る", () => {
  const d = tmp();
  const t = path.join(d, "t.jsonl");
  fs.writeFileSync(t, JSON.stringify({ message: { role: "assistant", usage: { cache_read_input_tokens: 160000 } } }) + "\n");
  const sp = path.join(d, "sp");
  const run = (sid) => spawnSync("node", [SCRIPT], { input: JSON.stringify({ transcript_path: t, scratchpad_dir: sp, session_id: sid }), encoding: "utf8" }).stdout;
  assert.ok(run("s1").includes(ALERT_TEXT));
  assert.ok(run("s2").includes(ALERT_TEXT));
});
