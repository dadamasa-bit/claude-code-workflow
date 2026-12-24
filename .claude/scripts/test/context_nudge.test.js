const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { NUDGE_TEXT } = require("../context_size.js");
const { buildNudge } = require("../context_nudge.js");

const SCRIPT = path.join(__dirname, "..", "context_nudge.js");
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), "nudge-test-")); }

test("99,999 → null、firstTime は呼ばれない", () => {
  let called = false;
  assert.equal(buildNudge(99999, () => { called = true; return true; }), null);
  assert.equal(called, false);
});
test("100,000 で初回 → additionalContext に NUDGE_TEXT", () => {
  assert.deepEqual(buildNudge(100000, () => true), {
    hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: NUDGE_TEXT },
  });
});
test("100,000 以上でも2回目 → null", () => {
  assert.equal(buildNudge(140000, () => false), null);
});
test("tokens が null → null", () => {
  assert.equal(buildNudge(null, () => true), null);
});
test("実行：1回目だけ JSON を出力し、2回目は無出力", () => {
  const d = tmp();
  const t = path.join(d, "t.jsonl");
  fs.writeFileSync(t, JSON.stringify({ message: { role: "assistant", usage: { cache_read_input_tokens: 120000 } } }) + "\n");
  const input = JSON.stringify({ transcript_path: t, scratchpad_dir: path.join(d, "sp"), session_id: "s" });
  const r1 = spawnSync("node", [SCRIPT], { input, encoding: "utf8" });
  assert.equal(r1.status, 0);
  assert.equal(JSON.parse(r1.stdout).hookSpecificOutput.additionalContext, NUDGE_TEXT);
  const r2 = spawnSync("node", [SCRIPT], { input, encoding: "utf8" });
  assert.equal(r2.status, 0);
  assert.equal(r2.stdout, "");
});
test("実行：stdin が壊れていても exit 0・無出力", () => {
  const r = spawnSync("node", [SCRIPT], { input: "{broken", encoding: "utf8" });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, "");
});
test("実行：scratchpad が同じでも session_id が変われば（/clear 後）また出る", () => {
  const d = tmp();
  const t = path.join(d, "t.jsonl");
  fs.writeFileSync(t, JSON.stringify({ message: { role: "assistant", usage: { cache_read_input_tokens: 120000 } } }) + "\n");
  const sp = path.join(d, "sp");
  const run = (sid) => spawnSync("node", [SCRIPT], { input: JSON.stringify({ transcript_path: t, scratchpad_dir: sp, session_id: sid }), encoding: "utf8" }).stdout;
  assert.notEqual(run("s1"), "");
  assert.notEqual(run("s2"), "");
});
