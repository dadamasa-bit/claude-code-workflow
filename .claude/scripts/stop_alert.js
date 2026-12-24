#!/usr/bin/env node
// Stop hook：会話量が ALERT_AT を超えたら、1セッション1回だけ画面に知らせる（保険）。
// 条件を満たさないときは何も出力しない（hook の出力も毎ターン運ばれるため）。
// 出力は systemMessage のみ。additionalContext / decision を返すと会話が勝手に続く。

const {
  ALERT_AT, ALERT_TEXT,
  readContextTokens, flagDir, markOnce, readStdinJson,
} = require("./context_size.js");

// firstTime は閾値を超えたときだけ呼ぶ（未満でフラグを消費しない）
function buildStopMessage(tokens, firstTime) {
  if (tokens === null || tokens === undefined || tokens < ALERT_AT) return null;
  return firstTime() ? ALERT_TEXT : null;
}

function main() {
  const input = readStdinJson();
  const tokens = readContextTokens(input.transcript_path);
  const msg = buildStopMessage(tokens, () => markOnce(flagDir(input), `alert-${input.session_id || "x"}`));
  if (msg) console.log(JSON.stringify({ systemMessage: msg }));
}

if (require.main === module) {
  try {
    main();
  } catch {
    // 黙って終わる
  }
  process.exit(0);
}

module.exports = { buildStopMessage };
