#!/usr/bin/env python3
"""Context Vault ツール（標準ライブラリのみ）。

サブコマンド:
    status                       進行中案件と high.md の要点を表示（SessionStart Hook 用）
    collect --hook               Hook の stdin(JSON) から transcript_path を読み、会話ログを保存
    collect --all                このリポジトリの全セッションの会話ログを保存
    list                         保存済みセッション一覧
    search QUERY [--project NNN] [--role user|assistant] [-C N]
                                 保存済み会話ログを全文検索（大文字小文字無視、正規表現可）
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

# Windows ではパイプ出力が cp932 になり、Hook 経由で Claude に渡る日本語が化けるため UTF-8 に固定する
for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding="utf-8")
    except AttributeError:
        pass

# 作業フォルダ（Hook では Claude Code が CLAUDE_PROJECT_DIR を渡す）。
# スクリプトの置き場所は基準にしない：.claude がジャンクションでも作業フォルダを指すようにするため。
ROOT = Path(os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd())
VAULT = ROOT / "Context Vault"
RAW = VAULT / ".data" / "raw"
ID_RE = re.compile(r"^(\d{3})_")


# ---------------------------------------------------------------- status
def cmd_status(_: argparse.Namespace) -> int:
    projects = sorted(p for p in (VAULT / "Projects").glob("[0-9][0-9][0-9]_*") if p.is_dir())
    if not projects:
        print("[Context Vault] 進行中の案件はありません。新規案件は /new-project 案件名 で作成できます。")
        return 0
    print("[Context Vault] 進行中の案件（再開時は該当案件の high.md → task_status.md を読むこと）")
    for p in projects:
        high = p / "high.md"
        phase = nxt = ""
        if high.exists():
            lines = high.read_text(encoding="utf-8").splitlines()
            phase = next((l.strip("- ").strip() for l in lines if l.strip().startswith("- フェーズ")), "")
            try:
                i = next(i for i, l in enumerate(lines) if l.startswith("## 次のアクション"))
                nxt = next((l.strip() for l in lines[i + 1:] if l.strip() and not l.startswith("#")), "")
            except StopIteration:
                pass
        print(f"- {p.name}  {phase}  次: {nxt}".rstrip())
    return 0


# ---------------------------------------------------------------- collect
def _text_of(content) -> str:
    if isinstance(content, str):
        return content
    parts = []
    if isinstance(content, list):
        for b in content:
            if isinstance(b, dict) and b.get("type") == "text":
                parts.append(b.get("text", ""))
    return "\n".join(parts)


def _condense(transcript: Path, session_id: str) -> Path | None:
    records = []
    first_ts = ""
    with transcript.open(encoding="utf-8") as f:
        for line in f:
            try:
                d = json.loads(line)
            except json.JSONDecodeError:
                continue
            if d.get("type") not in ("user", "assistant") or d.get("isMeta"):
                continue
            msg = d.get("message") or {}
            text = _text_of(msg.get("content")).strip()
            if not text or text.startswith("<system-reminder>"):
                continue
            ts = d.get("timestamp", "")
            first_ts = first_ts or ts
            records.append({"ts": ts, "role": d["type"], "text": text})
    if not records:
        return None
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / f"{first_ts[:10] or 'unknown'}_{session_id}.jsonl"
    tmp = out.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        for r in records:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    tmp.replace(out)
    return out


def _transcript_dir() -> Path:
    enc = re.sub(r"[^A-Za-z0-9]", "-", str(ROOT))
    return Path.home() / ".claude" / "projects" / enc


def cmd_collect(args: argparse.Namespace) -> int:
    if args.hook:
        # Hook からの呼び出しは決して失敗させない
        try:
            data = json.load(sys.stdin)
            tp = Path(data.get("transcript_path", ""))
            sid = data.get("session_id") or tp.stem
            if tp.is_file():
                _condense(tp, sid)
        except Exception as e:  # noqa: BLE001
            print(f"cv.py collect: {e}", file=sys.stderr)
        return 0
    d = _transcript_dir()
    n = 0
    for tp in sorted(d.glob("*.jsonl")):
        if _condense(tp, tp.stem):
            n += 1
    print(f"{n} セッションを保存しました -> {RAW.relative_to(ROOT)}")
    return 0


# ---------------------------------------------------------------- list / search
def _iter_raw():
    for fp in sorted(RAW.glob("*.jsonl")):
        with fp.open(encoding="utf-8") as f:
            recs = [json.loads(l) for l in f if l.strip()]
        yield fp, recs


def cmd_list(_: argparse.Namespace) -> int:
    for fp, recs in _iter_raw():
        first = next((r["text"] for r in recs if r["role"] == "user"), "").replace("\n", " ")[:60]
        print(f"{fp.stem}  ({len(recs)}件)  {first}")
    return 0


def cmd_search(args: argparse.Namespace) -> int:
    try:
        pat = re.compile(args.query, re.IGNORECASE)
    except re.error:
        pat = re.compile(re.escape(args.query), re.IGNORECASE)
    hits = 0
    for fp, recs in _iter_raw():
        if args.project and not any(re.search(rf"\b{args.project}_", r["text"]) for r in recs):
            continue
        for r in recs:
            if args.role and r["role"] != args.role:
                continue
            for m in pat.finditer(r["text"]):
                s = max(0, m.start() - args.context)
                e = min(len(r["text"]), m.end() + args.context)
                snippet = r["text"][s:e].replace("\n", " ")
                print(f"[{r['ts'][:16]}] {fp.stem[:19]} {r['role']}: …{snippet}…")
                hits += 1
                if hits >= args.limit:
                    print(f"(上限 {args.limit} 件で打ち切り)")
                    return 0
    if not hits:
        print("該当なし")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest="cmd", required=True)
    sp.add_parser("status").set_defaults(fn=cmd_status)
    c = sp.add_parser("collect")
    g = c.add_mutually_exclusive_group(required=True)
    g.add_argument("--hook", action="store_true")
    g.add_argument("--all", action="store_true")
    c.set_defaults(fn=cmd_collect)
    sp.add_parser("list").set_defaults(fn=cmd_list)
    s = sp.add_parser("search")
    s.add_argument("query")
    s.add_argument("--project", help="案件ID（例: 001）が本文に出るセッションに限定")
    s.add_argument("--role", choices=["user", "assistant"])
    s.add_argument("-C", "--context", type=int, default=60, help="前後に表示する文字数")
    s.add_argument("--limit", type=int, default=50)
    s.set_defaults(fn=cmd_search)
    args = ap.parse_args()
    return args.fn(args)


if __name__ == "__main__":
    sys.exit(main())
