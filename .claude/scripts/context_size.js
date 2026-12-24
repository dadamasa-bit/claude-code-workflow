#!/usr/bin/env node
// セッション区切りの合図：会話量の算出・閾値・文言・「1セッション1回」の記録をまとめた共通部品。
// 閾値と文言はここだけで変える。

const fs = require("fs");
const os = require("os");
const path = require("path");

// 閾値はトークンの絶対量。% はモデルの上限で中身が変わるため使わない。
const NUDGE_AT = 100000; // Claude に「切りのいい所で区切りを提案せよ」と一度だけ指示する
const ALERT_AT = 150000; // 中身に関係なく画面に通知する（保険）

const NUDGE_TEXT =
  "会話量が100kを超えました。次の切りのいい所（調査完了・方針決定・テスト通過・Step 完了など）で、\n" +
  "回答の末尾に「ここで区切れます。/wrapup → /clear」と1行だけ提案してください。\n" +
  "作業の途中では提案しないこと。提案は切りのいい所ごとに1回まで。";

const ALERT_TEXT =
  "会話量が150kを超えました。/wrapup で high.md 等を更新して /clear を推奨します。";

const TAIL_BYTES = 512 * 1024;

// 行の配列を後ろから見て、最初に見つかったメイン（sidechain でない）assistant の会話量を返す
function scan(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (!line || line.indexOf('"usage"') === -1) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.isSidechain) continue;
    const u = o.message && o.message.usage;
    if (!u) continue;
    return (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.input_tokens || 0);
  }
  return null;
}

// transcript（JSONL）から現在の会話量を返す。読めなければ null。
// 数 MB になるので、まず末尾だけ読む。末尾に無ければ全体を読む。
function readContextTokens(transcriptPath) {
  try {
    if (!transcriptPath) return null;
    const size = fs.statSync(transcriptPath).size;
    if (size === 0) return null;
    if (size > TAIL_BYTES) {
      const fd = fs.openSync(transcriptPath, "r");
      const buf = Buffer.alloc(TAIL_BYTES);
      try {
        fs.readSync(fd, buf, 0, TAIL_BYTES, size - TAIL_BYTES);
      } finally {
        fs.closeSync(fd);
      }
      const lines = buf.toString("utf8").split("\n");
      lines.shift(); // 先頭は途中から始まる行なので捨てる
      const v = scan(lines);
      if (v !== null) return v;
    }
    return scan(fs.readFileSync(transcriptPath, "utf8").split("\n"));
  } catch {
    return null;
  }
}

// 発火済みフラグの置き場所。セッションごとの scratchpad を優先する。
function flagDir(input) {
  if (input && input.scratchpad_dir) return input.scratchpad_dir;
  const sid = (input && input.session_id) || "unknown";
  return path.join(os.tmpdir(), `claude-ctx-${sid}`);
}

// key ごとに初回だけ true を返す（フラグファイルを作る）。2回目以降は false。
function markOnce(dir, key) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `ctx-flag-${key}`), "", { flag: "wx" });
    return true;
  } catch {
    return false;
  }
}

// stdin を JSON として読む。失敗したら {}。
function readStdinJson() {
  try {
    return JSON.parse(fs.readFileSync(0, "utf8")) || {};
  } catch {
    return {};
  }
}

module.exports = {
  NUDGE_AT, ALERT_AT, NUDGE_TEXT, ALERT_TEXT,
  readContextTokens, flagDir, markOnce, readStdinJson,
};
