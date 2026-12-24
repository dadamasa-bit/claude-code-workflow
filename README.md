# claude-code-workflow

Claude Code で複数の作業（案件）を並行して続けるための作業環境です。会話を新しくしても、時間が空いても、同じ前提から再開できるようにします。

使っている環境から、仕組みの部分だけを取り出して公開しています。案件の中身は入っていません。

## 解決したいこと

Claude Code との会話は、長くなるほど利用量が増えます。そのため区切りのよいところで新しい会話に切り替えますが、切り替えるたびに、それまでの経緯を説明し直す必要がありました。

この環境では、案件ごとの「今の状態」をファイルに残し、新しい会話の最初に読ませます。

## 構成

```
.claude/
├── rules/workflow.md      # 運用ルール（SessionStart hook で毎回文脈に入れる）
├── settings.json          # hooks とステータスライン
├── commands/              # /wrapup（区切りの記録）・/complete-project（完了）
├── skills/new-project/    # /new-project（案件IDの採番・フォルダと記録ファイルの作成）
├── scripts/               # 会話ログの保存と検索（cv.py）、会話量の合図、ステータスライン
│   └── test/              # Node のテスト
└── templates/             # 案件ごとの記録ファイルの雛形
```

作業フォルダ側には、次の3つを置きます。

| 層 | 場所 | 中身 |
|---|---|---|
| 文脈 | `Context Vault/` | 案件ごとの目的・経緯・決定事項・進捗・次にやること |
| 知見 | `ナレッジベース/` | 案件をまたいで使える手順・解決済みのトラブル |
| 実体 | `案件/` | コード・資料・成果物 |

案件ごとの記録は4ファイルです。

| ファイル | 役割 |
|---|---|
| `high.md` | 現在地を約20行で要約。新しい会話で最初に読む |
| `middle.md` | 目的・経緯・決定事項（理由つき） |
| `task_status.md` | タスクの状態 |
| `work_log.md` | 日付ごとの作業と振り返り（追記のみ） |

## Hooks

いずれも、失敗しても作業を止めません（`|| true`）。

| イベント | 処理 |
|---|---|
| `SessionStart` | 進行中の案件と各 `high.md` の要点を表示し、`rules/workflow.md` の全文を文脈に入れる |
| `UserPromptSubmit` | 会話量が 100k トークンを超えたら一度だけ、切りのよい所での区切りを提案させる |
| `Stop` | 会話ログを保存する。会話量が 150k を超えたら一度だけ通知する |
| `PreCompact` / `SessionEnd` | 会話ログを保存する（発話のテキストだけ） |

`rules/workflow.md` を hook で文脈に入れているのは、`.claude` をジャンクション（Windows）で共有したとき、その先の `.claude/rules/` が自動では読み込まれなかったためです。

## 使い方

| やりたいこと | 操作 |
|---|---|
| 新しい案件を始める | `/new-project 案件名` |
| 案件を再開する | 「NNN の続き」と伝える（`high.md` と `task_status.md` から読む） |
| 区切りをつける | `/wrapup` |
| 案件を完了する | `/complete-project NNN` |
| 過去の会話を探す | `python3 .claude/scripts/cv.py search "キーワード"` |

## テスト

```bash
cd .claude/scripts && node --test test/*.test.js
```
