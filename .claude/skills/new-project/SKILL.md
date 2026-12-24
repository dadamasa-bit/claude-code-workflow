---
name: new-project
description: 新しい案件を開始するときに使う。案件IDの採番、標準フォルダ（00_context〜03_mtg）作成、Context Vault の4ファイル作成、README 作成、案件一覧への登録を一括で行う。「新しい案件」「案件を作って」「/new-project 案件名」などで起動。
---

# new-project

## 手順

1. 案件名を確認する（引数で渡されていなければユーザーに聞く）。英数字・ハイフン推奨だが日本語も可。
2. まず dry-run で採番結果を確認する：
   ```bash
   python3 .claude/skills/new-project/scripts/new_project.py "案件名" --dry-run
   ```
3. 問題なければ実行する：
   ```bash
   python3 .claude/skills/new-project/scripts/new_project.py "案件名"
   ```
4. ユーザーに案件の目的・完了条件・関係者・期限を聞き、`high.md` / `middle.md` / `task_status.md` の初期内容を **案として提示** し、承認後に反映する。
5. `ナレッジベース/README.md` の索引を見て、関連しそうなナレッジがあれば紹介する。
6. 作成結果（ID・作業フォルダ・Vault パス）を報告し、コミットするか確認する。

## ルール
- IDは手で決めない。必ずスクリプトで採番する（既存の最大ID + 1、完了済み・案件一覧も走査）。
- 作業フォルダと Vault フォルダは同じ `NNN_案件名`。
- `04_scripts/` `05_output/` などは必要になったときだけ追加する。
