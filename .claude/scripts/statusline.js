#!/usr/bin/env node
// ステータスライン：モデル / ブランチ / 会話量 / セッション費用 を1行で出す。
// 会話量は絶対量で色分けする（NUDGE_AT 以上は注意、ALERT_AT 以上は警告）。
// 画面表示だけでトークンは消費しない。

const { execSync } = require("child_process");
const { NUDGE_AT, ALERT_AT, readStdinJson } = require("./context_size.js");

const YELLOW = "\u001b[33m";
const RED = "\u001b[31;1m";
const RESET = "\u001b[0m";

function formatStatusLine(input, branch) {
  const model = (input.model && input.model.display_name) || "?";
  const tokens = input.context_window && input.context_window.total_input_tokens;
  let ctx = "ctx -";
  if (typeof tokens === "number") {
    ctx = `ctx ${Math.round(tokens / 1000)}k`;
    if (tokens >= ALERT_AT) ctx = `${RED}${ctx}${RESET}`;
    else if (tokens >= NUDGE_AT) ctx = `${YELLOW}${ctx}${RESET}`;
  }
  const cost = `$${((input.cost && input.cost.total_cost_usd) || 0).toFixed(2)}`;
  return [model, branch, ctx, cost].filter(Boolean).join(" | ");
}

function currentBranch(cwd) {
  try {
    const b = execSync("git branch --show-current", {
      cwd: cwd || undefined,
      encoding: "utf8",
      timeout: 1000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    return b || null;
  } catch {
    return null;
  }
}

if (require.main === module) {
  try {
    const input = readStdinJson();
    const cwd = input.workspace && input.workspace.current_dir;
    process.stdout.write(formatStatusLine(input, currentBranch(cwd)));
  } catch {
    // 黙って終わる
  }
  process.exit(0);
}

module.exports = { formatStatusLine };
