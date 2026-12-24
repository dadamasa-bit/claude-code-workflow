const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  NUDGE_AT, ALERT_AT, NUDGE_TEXT, ALERT_TEXT,
  readContextTokens, flagDir, markOnce,
} = require("../context_size.js");

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), "ctx-test-")); }
function writeJsonl(rows, extra = "") {
  const p = path.join(tmp(), "t.jsonl");
  fs.writeFileSync(p, rows.map((r) => (typeof r === "string" ? r : JSON.stringify(r))).join("\n") + extra);
  return p;
}
const a = (cr, cc, inp, more = {}) => ({ ...more, message: { role: "assistant", usage: { input_tokens: inp, cache_read_input_tokens: cr, cache_creation_input_tokens: cc } } });

test("最後のメイン assistant の usage を合計する", () => {
  assert.equal(readContextTokens(writeJsonl([a(50000, 2000, 1), a(120000, 500, 3)])), 120503);
});
test("isSidechain の行は無視する", () => {
  assert.equal(readContextTokens(writeJsonl([a(80000, 0, 0), a(999999, 0, 0, { isSidechain: true })])), 80000);
});
test("壊れた行を飛ばす", () => {
  assert.equal(readContextTokens(writeJsonl([a(70000, 0, 0), "{not json"])), 70000);
});
test("末尾の改行があっても読める", () => {
  assert.equal(readContextTokens(writeJsonl([a(70000, 0, 0)], "\n")), 70000);
});
test("usage が無い・ファイルが無い・空 → null", () => {
  assert.equal(readContextTokens(writeJsonl([{ message: { role: "user", content: "hi" } }])), null);
  assert.equal(readContextTokens(path.join(tmp(), "none.jsonl")), null);
  assert.equal(readContextTokens(writeJsonl([])), null);
  assert.equal(readContextTokens(undefined), null);
});
test("巨大な行（2MB の画像行）の後でも値を取れる", () => {
  const img = { message: { role: "user", content: [{ type: "image", source: { data: "A".repeat(2 * 1024 * 1024) } }] } };
  assert.equal(readContextTokens(writeJsonl([a(10000, 0, 0), img, a(130000, 0, 0)])), 130000);
});
test("末尾 512KB に usage が無くても、ファイル全体から拾う", () => {
  const img = { message: { role: "user", content: [{ type: "image", source: { data: "A".repeat(1024 * 1024) } }] } };
  assert.equal(readContextTokens(writeJsonl([a(110000, 0, 0), img])), 110000);
});
test("flagDir: scratchpad_dir 優先、無ければ tmpdir/claude-ctx-<session_id>", () => {
  assert.equal(flagDir({ scratchpad_dir: "/x/y", session_id: "s1" }), "/x/y");
  assert.equal(flagDir({ session_id: "s1" }), path.join(os.tmpdir(), "claude-ctx-s1"));
});
test("markOnce: 1回目 true、2回目 false、別 key は true", () => {
  const d = path.join(tmp(), "nested");
  assert.equal(markOnce(d, "nudge"), true);
  assert.equal(markOnce(d, "nudge"), false);
  assert.equal(markOnce(d, "alert"), true);
});
test("閾値の定数と文言", () => {
  assert.equal(NUDGE_AT, 100000);
  assert.equal(ALERT_AT, 150000);
  assert.match(NUDGE_TEXT, /100kを超えました/);
  assert.match(NUDGE_TEXT, /作業の途中では提案しないこと/);
  assert.equal(ALERT_TEXT, "会話量が150kを超えました。/wrapup で high.md 等を更新して /clear を推奨します。");
});
