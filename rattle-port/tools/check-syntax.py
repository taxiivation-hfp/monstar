"""check-syntax.py FILE.rt...: parses files with Rattle's own grammar, evaluated by AnTT.

The grammar is compiler/syntax/specs/Grammar.antt, which Rattle's reference front end uses. A file that
passes "parses". Names, types, borrows and contracts are not checked: a clause is only split into words.
"""
import json, os, pathlib, re, subprocess, sys

root = os.environ["RATTLE"] + "/rattle/reference"
antt = os.environ["ANTT"]
work = pathlib.Path(os.environ["WORK"]) / f"syntax-{os.getpid()}"
(work / "src").mkdir(parents=True, exist_ok=True)

project = json.load(open(root + "/antt-project.json", encoding="utf-8"))
project["mounts"] = {k: os.path.normpath(f"{root}/{v}") for k, v in project["mounts"].items()}
project["mounts"]["RattleReference"] = root
project["name"] = "PortSyntax"
json.dump(project, open(work / "antt-project.json", "w"))

HEAD = """from RattleReference.Names.Declarations use parse_items
from RattleReference.Prelude use Bool, List, [], accepted, false, refused, true, ℕ, ◌∷◌
"""


def parses(sources):
    """One verdict for each source, all in one run."""
    terms = []
    for source in sources:
        bytes_ = ", ".join(map(str, source.encode())) or "32"
        terms.append(f"(elim (parse_items [ {bytes_} ] tt) [ accepted _ ↦ true | refused _ ↦ false ])")
    text = HEAD + "\nabbrev pub value : List Bool\nvalue = " + " ∷ ".join(terms + ["[]"]) + "\n"
    (work / "src/Lib.antt").write_text(text, encoding="utf-8", newline="\n")
    run = subprocess.run(
        [antt, "nf", "--whole", "--step-limit", "400000000000", "src/Lib.antt", "value"],
        cwd=work, capture_output=True, text=True, encoding="utf-8")
    if run.returncode:
        sys.exit(run.stdout + run.stderr)
    found = re.findall(r"\b(true|false)\b", run.stdout.split("=", 1)[-1])
    if len(found) != len(sources):
        sys.exit("unexpected output: " + run.stdout[:2000])
    return [it == "true" for it in found]


def items(source):
    """Cuts a file before each line that starts in column 0 with an item, to find the item that fails."""
    cuts = [m.start() for m in re.finditer(r"(?m)^(?=(///|#\[|pub |fn |struct |enum |impl|use |const |mod |trait |static |type |ghost ))", source)]
    parts, start = [], 0
    for cut in cuts:
        before = source[start:cut]
        if before.strip() and not re.search(r"(?m)^(///.*|#\[.*|)\Z", before.rstrip("\n")):
            parts.append((source[:start].count("\n") + 1, before))
            start = cut
    parts.append((source[:start].count("\n") + 1, source[start:]))
    return parts


files = sys.argv[1:]
bad = 0
for file in files:  # one run each, so that a huge file can't take the others down
    source = pathlib.Path(file).read_text(encoding="utf-8")
    good = parses([source])[0]
    print("parses" if good else "failed", file, flush=True)
    if not good:
        bad = 1
        parts = items(source)
        for (line, part), fine in zip(parts, parses([p for _, p in parts])):
            if not fine:
                print(f"    item at line {line}: {part.strip().splitlines()[0][:100]}", flush=True)
sys.exit(bad)
