"""D6D-3R1 Part C evidence: which appliance objects the D6D-3 occlusal visibility rule left visible.

    blender -b --factory-startup -P audit_appliance_visibility.py -- --out <json>

Imports appliances-{upper,lower}.glb for both cases exactly as arch_scene.py does and evaluates
  old rule (D6D-3):   hidden = ("lower" in obj.name) for upper-occlusal, ("upper" in obj.name) for lower-occlusal
  new rule (D6D-3R1): hidden = obj["bm_arch"] != isolated arch  (membership set from the source GLB)
Read-only: nothing is exported or saved.
"""
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from arch_common import OUT_ROOT  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out = Path(argv[argv.index("--out") + 1]) if "--out" in argv else OUT_ROOT / "appliance-visibility-audit.json"

report = {}
for case in ("0", "1"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objs = []
    for arch in ("upper", "lower"):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(OUT_ROOT / f"case{case}" / "_work" / f"appliances-{arch}.glb"))
        for o in bpy.data.objects:
            if o not in before and o.type == "MESH":
                o["bm_arch"] = arch
                objs.append(o)
    rows = {}
    for view, only in (("upper-occlusal", "upper"), ("lower-occlusal", "lower")):
        other = "lower" if only == "upper" else "upper"
        old_vis = [o for o in objs if not ((only == "upper" and "lower" in o.name) or (only == "lower" and "upper" in o.name))]
        new_vis = [o for o in objs if o["bm_arch"] == only]
        rows[view] = {
            "old_rule_visible_total": len(old_vis),
            "old_rule_visible_from_other_arch": sorted(o.name for o in old_vis if o["bm_arch"] == other),
            "new_rule_visible_total": len(new_vis),
            "new_rule_visible_from_other_arch": [o.name for o in new_vis if o["bm_arch"] == other],
        }
    report[f"case{case}"] = {"objects_per_arch": {a: sum(o["bm_arch"] == a for o in objs) for a in ("upper", "lower")},
                             "sample_names": sorted(o.name for o in objs)[:6], "views": rows}
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(report, indent=1))
print("AUDIT", json.dumps({c: {v: (r["old_rule_visible_total"], len(r["old_rule_visible_from_other_arch"]), r["new_rule_visible_total"])
                              for v, r in d["views"].items()} for c, d in report.items()}))
