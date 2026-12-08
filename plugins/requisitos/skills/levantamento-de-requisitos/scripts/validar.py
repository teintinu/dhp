#!/usr/bin/env python3
"""Valida a gramática de um repositório de levantamento de requisitos.

Uso:
    python3 validar.py [--raiz CAMINHO] [--estrito]

Confere identificadores, duplicatas, links relativos, campos de card,
cenário, caso e pergunta aberta. Sai com código 1 se houver erro.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ID_RE = re.compile(r"^(#{1,2})\s+`([^`]+)`")
LINK_RE = re.compile(r"\]\(([^)\s]+)\)")
FENCE_RE = re.compile(r"^\s*```")
QUESTION_RE = re.compile(
    r"^- `([a-z0-9][a-z0-9-]*)`\s*—\s*(.+?)\s*impacto:\s*(alto|médio|baixo)\.?\s*$"
)
VALID_ID_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.info: list[str] = []

    def error(self, where: str, msg: str) -> None:
        self.errors.append(f"{where}: {msg}")

    def warn(self, where: str, msg: str) -> None:
        self.warnings.append(f"{where}: {msg}")

    def note(self, where: str, msg: str) -> None:
        self.info.append(f"{where}: {msg}")


def read_lines(path: Path) -> list[str]:
    return path.read_text(encoding="utf-8", errors="replace").splitlines()


def visible(lines: list[str]) -> list[tuple[int, str]]:
    """Linhas fora de bloco de código, com número original."""
    out: list[tuple[int, str]] = []
    inside = False
    for n, line in enumerate(lines, 1):
        if FENCE_RE.match(line):
            inside = not inside
            continue
        if not inside:
            out.append((n, line))
    return out


def blocks(lines: list[str]) -> list[tuple[int, int, str, str]]:
    """Blocos (linha, nível, id, texto) iniciados por título com identificador."""
    vis = visible(lines)
    heads: list[tuple[int, int, str, int]] = []
    for n, line in vis:
        m = ID_RE.match(line)
        if m:
            heads.append((n, len(m.group(1)), m.group(2), line))
    result = []
    for i, (n, level, ident, _) in enumerate(heads):
        end = len(lines)
        for n2, level2, _, _ in heads[i + 1:]:
            if level2 <= level:
                end = n2
                break
        body = "\n".join(lines[n:end])
        result.append((n, level, ident, body))
    return result


def check_ids(files: list[Path], report: Report) -> dict[str, Path]:
    seen: dict[str, Path] = {}
    for f in files:
        for n, level, ident, _ in blocks(read_lines(f)):
            if not VALID_ID_RE.match(ident):
                report.warn(f"{f}:{n}", f"identificador fora do padrão: `{ident}`")
            if ident in seen and seen[ident] != f:
                report.error(f"{f}:{n}", f"identificador duplicado `{ident}` (já em {seen[ident]})")
            else:
                seen[ident] = f
    return seen


def check_links(files: list[Path], root: Path, report: Report) -> None:
    for f in files:
        for n, line in visible(read_lines(f)):
            for target in LINK_RE.findall(line):
                if target.startswith(("http://", "https://", "#", "mailto:")):
                    continue
                path = (f.parent / target.split("#")[0]).resolve()
                if not path.exists():
                    report.error(f"{f}:{n}", f"link quebrado: {target}")


def check_features(files: list[Path], report: Report) -> None:
    for f in files:
        if "features" not in f.parts:
            continue
        lines = read_lines(f)
        for n, level, ident, body in blocks(lines):
            if level == 1:
                for section in ("## história", "## quem usa", "## entra", "## sai"):
                    if section not in body:
                        report.warn(f"{f}:{n}", f"card completo `{ident}` sem `{section[3:]}`")
            elif level == 2:
                for label in ("**história.**", "**sai.**"):
                    if label not in body:
                        report.warn(f"{f}:{n}", f"card `{ident}` sem `{label}`")


def check_family_maps(files: list[Path], report: Report) -> None:
    for f in files:
        if "features" not in f.parts:
            continue
        lines = read_lines(f)
        text = "\n".join(lines)
        if "## Mapa da família" not in text:
            continue
        heads = {ident for _, level, ident, _ in blocks(lines) if level in (1, 2)}
        rows = re.findall(r"^\|\s*`([a-z0-9][a-z0-9-]*)`\s*\|", text, re.M)
        rows_set = set(rows)
        for ident in sorted(heads - rows_set):
            report.error(f"{f}", f"`{ident}` sem linha no mapa da família")
        for ident in sorted(rows_set - heads):
            report.note(f"{f}", f"mapa cita `{ident}` definido em outro arquivo")


def check_scenarios(files: list[Path], report: Report) -> None:
    for f in files:
        if "cenarios" not in f.parts or f.name == "README.md":
            continue
        for n, level, ident, body in blocks(read_lines(f)):
            if level != 2:
                continue
            for label in (
                "**quem.**",
                "**onde.**",
                "**o que acontece.**",
                "**o que se espera.**",
            ):
                if label not in body:
                    report.error(f"{f}:{n}", f"cenário `{ident}` sem `{label}`")


def check_cases(files: list[Path], report: Report) -> None:
    for f in files:
        if "test-cases" not in f.parts or f.name == "README.md":
            continue
        for n, level, ident, body in blocks(read_lines(f)):
            if level != 2:
                continue
            for verb in ("dado", "quando", "então"):
                if not re.search(rf"^{verb}\b", body, re.M):
                    report.error(f"{f}:{n}", f"caso `{ident}` sem `{verb}`")
            if "cenário:" not in body:
                report.warn(f"{f}:{n}", f"caso `{ident}` sem `cenário:`")
            if "feature:" not in body:
                report.warn(f"{f}:{n}", f"caso `{ident}` sem `feature:`")


def check_questions(files: list[Path], report: Report) -> None:
    for f in files:
        lines = read_lines(f)
        inside = False
        for n, line in visible(lines):
            if line.startswith("## Perguntas abertas"):
                inside = True
                continue
            if inside and line.startswith("## "):
                inside = False
            if inside and line.startswith("- `"):
                if not QUESTION_RE.match(line):
                    report.warn(
                        f"{f}:{n}",
                        "pergunta fora do formato `- \\`id\\` — texto. impacto: alto|médio|baixo.`",
                    )


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raiz", default=".")
    ap.add_argument("--estrito", action="store_true")
    args = ap.parse_args()
    root = Path(args.raiz).resolve()
    files = [
        p
        for p in root.rglob("*.md")
        if ".git" not in p.parts and ".dsh" not in p.parts
    ]
    report = Report()
    check_ids(files, report)
    check_links(files, root, report)
    check_features(files, report)
    check_family_maps(files, report)
    check_scenarios(files, report)
    check_cases(files, report)
    check_questions(files, report)

    for msg in report.errors:
        print(f"ERRO  {msg}")
    for msg in report.warnings:
        print(f"AVISO {msg}")
    if not args.estrito:
        for msg in report.info:
            print(f"INFO  {msg}")
    print(
        f"\n{len(files)} arquivos · {len(report.errors)} erros · "
        f"{len(report.warnings)} avisos"
    )
    if report.errors:
        return 1
    if args.estrito and report.warnings:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
