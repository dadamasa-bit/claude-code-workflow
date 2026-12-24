---
description: 案件を完了し、作業フォルダと Vault をアーカイブへ移動する
argument-hint: "<案件ID 例: 001>"
---

案件 $ARGUMENTS を完了処理します。

1. `Context Vault/案件一覧.md` から作業フォルダ（旧来の名前のこともある）と `Context Vault/Projects/NNN_*` を特定し、ユーザーに対象を確認する。
2. `task_status.md` に未完了タスクが残っていれば提示し、完了扱いでよいか確認する。
3. `high.md` を最終状態（フェーズ：完了、成果物の場所、残課題）に更新する案を提示し、承認後に反映する。
   `work_log.md` に当日の ACTION「案件完了」を追記する。
4. 再利用できる知見があればナレッジベースへの追加を提案する。
5. 移動する（IDは維持）：
   ```bash
   git mv "案件/NNN_案件名" "案件/_完了/"
   git mv "Context Vault/Projects/NNN_案件名" "Context Vault/Archive/"
   ```
6. `Context Vault/案件一覧.md` の該当行を「状態：完了」「完了日：今日」に更新し、
   リンクを `案件/_完了/NNN_案件名/` と `Archive/NNN_案件名/high.md` に書き換える。
7. 作業フォルダ README 内の Vault へのリンクを Archive のパスに修正する（階層が1つ深くなるので `../../../Context%20Vault/Archive/...`）。
8. コミットするか確認する。
