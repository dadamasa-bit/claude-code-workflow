#!/usr/bin/env python3
"""新規案件を作成する。

ID採番 → 作業フォルダ（標準構成）→ Vault 4ファイル → README → 案件一覧への登録 を一括で行う。

使い方:
    python3 .claude/skills/new-project/scripts/new_project.py "案件名" [--dry-run]
"""
from __future__ import annotations

import argparse
import datetime as dt
import os
import re
import sys
import urllib.parse
from pathlib import Path

# Windows ではパイプ出力が cp932 になり、Hook 経由で Claude に渡る日本語が化けるため UTF-8 に固定する
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8")
    except AttributeError:
        pass

# 作業フォルダは CLAUDE_PROJECT_DIR（無ければカレント）。雛形は環境側（このスクリプトと同じ .claude）から取る。
ROOT = Path(os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd())
VAULT = ROOT / "Context Vault"
WORK = ROOT / "案件"  # 作業フォルダの置き場。完了したものは WORK / "_完了"
TEMPLATES = Path(__file__).resolve().parents[3] / "templates"
INDEX = VAULT / "案件一覧.md"
ID_RE = re.compile(r"^(\d{3})_")
SUBDIRS = ["00_context", "01_docs", "02_memo", "03_mtg/agenda", "03_mtg/minutes"]
VAULT_FILES = ["high.md", "middle.md", "work_log.md", "task_status.md"]


def existing_ids() -> list[int]:
    ids: list[int] = []
    for base in (WORK, WORK / "_完了", VAULT / "Projects", VAULT / "Archive"):
        if not base.is_dir():
            continue
        for p in base.iterdir():
            m = ID_RE.match(p.name)
            if p.is_dir() and m:
                ids.append(int(m.group(1)))
    # 案件一覧に登録済みのIDも考慮（フォルダ削除済みでも再利用しない）
    if INDEX.exists():
        for line in INDEX.read_text(encoding="utf-8").splitlines():
            m = re.match(r"^\|\s*(\d{3})\s*\|", line)
            if m:
                ids.append(int(m.group(1)))
    return ids


def slugify(name: str) -> str:
    name = name.strip()
    name = re.sub(r"[\s/\\:*?\"<>|]+", "-", name)
    return name.strip("-")


def render(text: str, ctx: dict[str, str]) -> str:
    for k, v in ctx.items():
        text = text.replace("{{" + k + "}}", v)
    return text


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("name", help="案件名（日本語可。空白は - に置換）")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    slug = slugify(args.name)
    if not slug:
        print("案件名が空です", file=sys.stderr)
        return 1

    new_id = f"{max(existing_ids(), default=0) + 1:03d}"
    dirname = f"{new_id}_{slug}"
    work_dir = WORK / dirname
    vault_dir = VAULT / "Projects" / dirname
    today = dt.date.today().isoformat()
    ctx = {
        "ID": new_id,
        "NAME": args.name.strip(),
        "DIR": dirname,
        "DIR_URL": urllib.parse.quote(dirname),
        "DATE": today,
    }

    if work_dir.exists() or vault_dir.exists():
        print(f"既に存在します: {dirname}", file=sys.stderr)
        return 1

    print(f"ID: {new_id}\n作業フォルダ: 案件/{dirname}/\nVault: Context Vault/Projects/{dirname}/")
    if args.dry_run:
        return 0

    for sub in SUBDIRS:
        d = work_dir / sub
        d.mkdir(parents=True)
        (d / ".gitkeep").touch()
    (work_dir / "README.md").write_text(
        render((TEMPLATES / "project_README.md").read_text(encoding="utf-8"), ctx), encoding="utf-8"
    )

    vault_dir.mkdir(parents=True)
    for f in VAULT_FILES:
        (vault_dir / f).write_text(render((TEMPLATES / f).read_text(encoding="utf-8"), ctx), encoding="utf-8")

    row = (
        f"| {new_id} | {ctx['NAME']} | 進行中 | {today} |  | `案件/{dirname}/` | "
        f"[high.md](Projects/{ctx['DIR_URL']}/high.md) |\n"
    )
    text = INDEX.read_text(encoding="utf-8")
    if not text.endswith("\n"):
        text += "\n"
    INDEX.write_text(text + row, encoding="utf-8")

    print("作成しました。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
