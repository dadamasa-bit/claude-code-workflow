#!/usr/bin/env node
// UserPromptSubmit hook：会話量が NUDGE_AT を超えたら、Claude に一度だけ
// 「次の切りのいい所で区切りを提案せよ」と指示する。
// Stop hook から指示を入れると会話が勝手に続くため、ここ（発言時）で入れる。
// どんな失敗でも exit 0・無出力（セッションを壊さない）。

const {
  NUDGE_AT, NUDGE_TEXT,
  readContextTokens, flagDir, markOnce, readStdinJson,
} = require("./context_size.js");

// firstTime は閾値を超えたときだけ呼ぶ（未満でフラグを消費しない）
function buildNudge(tokens, firstTime) {
  if (tokens === null || tokens === undefined || tokens < NUDGE_AT) return null;
  if (!firstTime()) return null;
  return {
    hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: NUDGE_TEXT },
  };
}

function main() {
  const input = readStdinJson();
  const tokens = readContextTokens(input.transcript_path);
  const out = buildNudge(tokens, () => markOnce(flagDir(input), `nudge-${input.session_id || "x"}`));
  if (out) console.log(JSON.stringify(out));
}

if (require.main === module) {
  try {
    main();
  } catch {
    // 黙って終わる
  }
  process.exit(0);
}

module.exports = { buildNudge };
