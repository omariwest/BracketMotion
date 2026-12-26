"""D6D-3R1 Part D: rewrite existing JSON reports as strict JSON (no Infinity / NaN).

    python strictify_reports.py <dir> [--check]

Every *.json under <dir> is parsed (Python's parser accepts Infinity / NaN); files that contain a
non-finite number are rewritten with null in its place, and the affected paths are listed in a
top-level "unavailable_measurements" entry (dict reports only). Nothing else is changed: values,
thresholds and pass/fail results are kept as they were. --check only reports.
"""
import json
import sys
from pathlib import Path

from validate_full_arch import strict_json


def main():
    root = Path(sys.argv[1]); check = "--check" in sys.argv
    for f in sorted(root.rglob("*.json")):
        txt = f.read_text()
        try:
            json.loads(txt, parse_constant=lambda c: (_ for _ in ()).throw(ValueError(c)))
            continue                                   # already strict
        except ValueError:
            pass
        obj = json.loads(txt)
        fixed, missing = strict_json(obj)
        print(f"{f}: {len(missing)} non-finite value(s)" + ("" if check else " -> null"))
        if check:
            continue
        if isinstance(fixed, dict):
            fixed["unavailable_measurements"] = {
                "paths": missing,
                "meaning": "null = not measurable (written as Infinity before D6D-3R1; e.g. a 5-degree bin of a "
                           "crown with no covered sample has no margin height). Converted by strictify_reports.py; "
                           "no other value changed."}
        f.write_text(json.dumps(fixed, indent=1, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
