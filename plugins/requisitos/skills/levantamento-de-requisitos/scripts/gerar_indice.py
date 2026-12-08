#!/usr/bin/env python3
"""Gera index.csv com identificador, descricao e arquivo.

Uso:
    python3 gerar_indice.py [--raiz CAMINHO] [--saida index.csv]

Varre títulos com identificador e tabelas cujo primeiro campo é um
identificador. Deduplica pelo identificador e ordena alfabeticamente.
"""
from __future__ import annotations

import argparse
import csv
import re
from pathlib import Path

ID_RE = re.compile(r"^(#{1,2})\s+`([^`]+)`", re.M)
TABLE_ID_RE = re.compile(r"^\|\s*`([a-z0-9][a-z0-9-]*)`\s*\|\s*([^|]+)\|", re.M)
FENCE_RE = re.compile(r"^\s*```")


def clean(text: str, limit: int = 200) -> str:
    text = re.sub(r"`", "", text)
    text = re.sub(r"\*\*|__", "", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)
    return re.sub(r"\s+", " ", text).strip()[:limit]


def first_sentence(text: str, limit: int = 200) -> str:
    text = clean(text, 400)
    m = re.match(r"(.+?[.!?])\s", text)
    return (m.group(1) if m else text)[:limit]


def describe(body: str) -> str:
    for pattern in (
        r"\*\*história\.\*\*\s*(.+)",
        r"\*\*o que acontece\.\*\*\s*(.+)",
        r"^então\s+(.+)$",
        r"^quando\s+(.+)$",
    ):
        m = re.search(pattern, body, re.M)
        if m:
            return first_sentence(m.group(1))
    for line in body.splitlines():
        if line.strip() and not line.startswith(("#", "|", ">")):
            return first_sentence(line)
    return ""


def strip_fences(lines: list[str]) -> str:
    out, inside = [], False
    for line in lines:
        if FENCE_RE.match(line):
            inside = not inside
            continue
        if not inside:
            out.append(line)
    return "\n".join(out)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", default=".")
    ap.add_argument("--saida", default="index.csv")
    args = ap.parse_args()
    root = Path(args.raiz).resolve()
    files = sorted(
        p for p in root.rglob("*.md") if ".git" not in p.parts and ".dsh" not in p.parts
    )

    rows: dict[str, tuple[str, str]] = {}

    # 1) títulos com identificador
    for f in files:
        text = strip_fences(f.read_text(encoding="utf-8", errors="replace").splitlines())
        heads = list(ID_RE.finditer(text))
        for i, m in enumerate(heads):
            end = heads[i + 1].start() if i + 1 < len(heads) else len(text)
            body = text[m.end():end]
            ident = m.group(2)
            desc = describe(body)
            if desc and ident not in rows:
                rows[ident] = (desc, str(f.relative_to(root)))

    # 2) tabelas com identificador na primeira coluna
    for f in files:
        text = strip_fences(f.read_text(encoding="utf-8", errors="replace").splitlines())
        for m in TABLE_ID_RE.finditer(text):
            ident, desc = m.group(1), clean(m.group(2))
            if ident not in rows and desc and not desc.startswith("-"):
                rows[ident] = (desc, str(f.relative_to(root)))

    out = root / args.saida
    with out.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["identificador", "descricao", "arquivo"])
        for ident in sorted(rows):
            desc, path = rows[ident]
            w.writerow([ident, desc, path])
    print(f"{len(rows)} identificadores em {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
