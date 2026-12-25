"""Turns a crate's .rt files into plain Rust: drops clauses, ghost code and Rattle's attributes.

usage: python strip.py SRC_DIR OUT_DIR
rustc's verdict on the result is a check of types, borrows and behaviour as Rust. It is not Rattle's verdict.
"""
import pathlib, re, sys

CLAUSE = re.compile(r"^\s*(requires|ensures|always|total_if|panics_only_if)\b[^{\n]*\{")
GHOST = re.compile(r"^\s*(pub\s+)?ghost\b|^\s*prove!\s*\{|^\s*impl\b.*\bModel for\b")
MODEL = re.compile(r"^\s*use (core|std)::marker::Model;")
ATTR = re.compile(r"^\s*#!?\[(total|never_panics|partial|unconfined|targets\(.*\)|dialect\(.*\))\]\s*$")


def strip(text):
    out, lines, i = [], text.split("\n"), 0
    while i < len(lines):
        line = lines[i]
        if ATTR.match(line) or MODEL.match(line):
            i += 1
            continue
        if CLAUSE.match(line) or GHOST.match(line):
            depth = 0
            while True:
                depth += lines[i].count("{") - lines[i].count("}")
                i += 1
                if depth <= 0:
                    break
            continue
        if re.match(r"^\s*#\[derive\(", line):
            names = re.search(r"derive\((.*?)\)", line).group(1).split(",")
            names = [n.strip() for n in names if n.strip() not in ("Drop", "")]
            if not names:
                i += 1
                continue
            line = re.sub(r"derive\(.*?\)", "derive(" + ", ".join(names) + ")", line)
        out.append(line)
        i += 1
    return "\n".join(out)


src, dst = map(pathlib.Path, sys.argv[1:3])
for file in src.rglob("*.rt"):
    to = (dst / file.relative_to(src)).with_suffix(".rs")
    to.parent.mkdir(parents=True, exist_ok=True)
    to.write_text(strip(file.read_text(encoding="utf-8")), encoding="utf-8", newline="\n")
