"""D6C-P2 research-only landmark transfer and visual proof.

The founder selects canonical SSM point patches once.  This script transfers
those exact point indices into the two fitted public H5 clouds, averages each
patch, derives a tooth frame from O/G/M/D (and BG for 16), and renders SVG
comparison boards.  It deliberately does not import or modify ClinicalViewer.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import h5py
import numpy as np
import trimesh

from source_contract import FDI_ORDER

ANNOTATED = (11, 21, 13, 23, 24, 25, 26, 33, 43, 34, 16)
REVERSED_OG = (11, 21, 24, 25)
VIEWS = ("Front", "Right", "Left", "Upper", "Lower")
COLORS = {"O": "#d62728", "G": "#1f77b4", "M": "#2ca02c", "D": "#ff7f0e", "BG": "#9467bd"}
FAMILY_FILES = {
    "standard": "BracketMotion_Twin_Standard_D2R2.glb",
    "canine": "Canine_Right.glb",
    "premolar": "Premolar_Right.glb",
    "molar": "BracketMotion_D4B_Molar_Tube_Right.glb",
}


def unit(vector: np.ndarray, fallback: np.ndarray | None = None) -> np.ndarray:
    length = float(np.linalg.norm(vector))
    if length < 1e-9:
        if fallback is None:
            raise ValueError("Cannot normalize a zero vector")
        return unit(fallback)
    return vector / length


def load_h5(path: Path) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    with h5py.File(path, "r") as handle:
        group = handle["EMOPT"]
        upper = np.asarray(group["UPPER_PRED"][:], dtype=np.float64)
        lower = np.asarray(group["LOWER_PRED"][:], dtype=np.float64)
        rela_r = np.asarray(group["RELA_R"][:], dtype=np.float64)
        rela_t = np.asarray(group["RELA_T"][:], dtype=np.float64)
    # export_emopt.py uses row-vector multiplication by RELA_R.T and RELA_T
    # for lower teeth. Keep that exact reconstruction convention here.
    lower_world = lower @ rela_r + rela_t
    return np.concatenate((upper, lower_world)), rela_r, rela_t, lower


def load_landmarks(path: Path) -> dict[int, dict[str, list[int]]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("coordinate_space") != "canonical_mean_ssm_points":
        raise ValueError("Landmarks are not in canonical_mean_ssm_points")
    result: dict[int, dict[str, list[int]]] = {}
    for tooth in payload.get("teeth", []):
        fdi = int(tooth["fdi"])
        result[fdi] = {item["landmark"]: [int(i) for i in item["patch_point_indices"]]
                       for item in tooth["landmarks"]}
    if tuple(result) != ANNOTATED:
        raise ValueError(f"Expected annotated FDI order {ANNOTATED}, got {tuple(result)}")
    return result


def family(fdi: int) -> str:
    position = fdi % 10
    if position <= 2:
        return "standard"
    if position == 3:
        return "canine"
    if position <= 5:
        return "premolar"
    return "molar"


def transfer_marks(fdi: int, cloud: np.ndarray, patches: dict[str, list[int]]) -> dict[str, np.ndarray]:
    """Transfer the stored patches; correct only the four confirmed O/G labels."""
    marks = {name: cloud[indices].mean(axis=0) for name, indices in patches.items()}
    if fdi in REVERSED_OG:
        marks["O"], marks["G"] = marks["G"].copy(), marks["O"].copy()
    return marks


def frame_for(fdi: int, marks: dict[str, np.ndarray], cloud: np.ndarray) -> dict[str, np.ndarray]:
    o, g, m, d = (marks[name] for name in ("O", "G", "M", "D"))
    long_axis = unit(g - o)
    md = unit(d - m)
    # The landmark plane provides a facial normal without a crown PCA or
    # silhouette heuristic. Flip it toward the facial half of the crown.
    facial = unit(np.cross(md, long_axis))
    fa = (o + g + m + d) / 4.0
    if np.dot(facial, fa - cloud.mean(axis=0)) < 0:
        facial = -facial
    md = unit(np.cross(long_axis, facial), md)
    if np.dot(md, d - m) < 0:
        md = -md
    if fdi == 16 and "BG" in marks:
        # BG is the molar's local buccal reference; retain it in the frame
        # record and bias only the proposed FA centre toward the facial groove.
        fa = (fa + marks["BG"]) / 2.0
    return {"O": o, "G": g, "M": m, "D": d, **({"BG": marks["BG"]} if "BG" in marks else {}),
            "long_axis": long_axis, "mesiodistal": md, "facial": facial, "fa": fa}


def outer_buccal_support(cloud: np.ndarray, frame: dict[str, np.ndarray]) -> np.ndarray:
    """Find the fitted crown's outer buccal support for tooth 16.

    The search is local to BG, bounded by the O/G span, and uses the already
    derived facial normal. It is therefore a surface-contact calculation, not
    a case-specific translation or a new orientation heuristic.
    """
    long_axis, md, facial = frame["long_axis"], frame["mesiodistal"], frame["facial"]
    height = max(float(np.ptp(cloud @ long_axis)), 1e-6)
    width = max(float(np.ptp(cloud @ md)), 1e-6)
    long_values = cloud @ long_axis
    md_values = cloud @ md
    o_long, g_long = frame["O"] @ long_axis, frame["G"] @ long_axis
    bg_md = frame["BG"] @ md
    local = (
        (long_values >= min(o_long, g_long) - 0.20 * height) &
        (long_values <= max(o_long, g_long) + 0.20 * height) &
        (np.abs(md_values - bg_md) <= 0.30 * width)
    )
    candidates = cloud[local]
    if len(candidates) < 8:
        # Deterministic fallback remains local to BG and uses the same facial
        # support rule; it does not introduce a fitted-case offset.
        distance = ((long_values - frame["BG"] @ long_axis) / height) ** 2 + ((md_values - bg_md) / width) ** 2
        candidates = cloud[np.argsort(distance)[: max(8, min(64, len(cloud)))]]
    return candidates[np.argmax(candidates @ facial)].copy()


def baseline_frame(fdi: int, marks: dict[str, np.ndarray], cloud: np.ndarray, all_centres: dict[int, np.ndarray]) -> dict[str, np.ndarray]:
    """Approximate the current production frame for research comparison only.

    This mirrors the accepted viewer's global gingival axis plus neighbouring
    tooth tangent. It is not used to place production appliances.
    """
    arch = "upper" if fdi < 30 else "lower"
    gingival = np.array([0.0, 1.0 if arch == "upper" else -1.0, 0.0])
    quadrant, digit = divmod(fdi, 10)
    neighbour = all_centres.get(quadrant * 10 + min(7, digit + 1), cloud.mean(axis=0)) - all_centres.get(quadrant * 10 + max(1, digit - 1), cloud.mean(axis=0))
    neighbour[1] = 0
    md = unit(neighbour, np.array([1.0, 0.0, 0.0]))
    facial = unit(np.cross(md, gingival), np.array([0.0, 0.0, 1.0]))
    if np.dot(facial, cloud.mean(axis=0) - cloud.mean(axis=0)) == 0:
        facial = unit(facial)
    md = unit(np.cross(gingival, facial), md)
    return {"O": marks["O"], "G": marks["G"], "M": marks["M"], "D": marks["D"],
            **({"BG": marks["BG"]} if "BG" in marks else {}),
            "long_axis": gingival, "mesiodistal": md, "facial": facial,
            "fa": (marks["O"] + marks["G"] + marks["M"] + marks["D"]) / 4.0}


def project(point: np.ndarray, view: str) -> np.ndarray:
    if view == "Front":
        return np.array([point[0], -point[1]])
    if view == "Right":
        return np.array([point[2], -point[1]])
    if view == "Left":
        return np.array([-point[2], -point[1]])
    if view == "Upper":
        return np.array([point[0], point[2]])
    return np.array([point[0], -point[2]])


def bracket_vertices(path: Path, frame: dict[str, np.ndarray], scale: float, left: bool) -> np.ndarray:
    scene = trimesh.load(str(path), force="scene", process=False)
    vertices = np.concatenate([np.asarray(mesh.vertices) for mesh in scene.geometry.values()])
    centre = vertices.mean(axis=0)
    local_x, local_y, local_z = frame["mesiodistal"], frame["long_axis"], -frame["facial"]
    basis = np.column_stack((local_x, local_y, local_z))
    origin = frame.get("bracket_origin", frame["fa"])
    return (vertices - centre) @ basis.T * scale + origin


def svg_board(path: Path, case_label: str, view: str, clouds: dict[int, np.ndarray], records: dict[int, dict], production: bool, assets: dict[str, Path]) -> None:
    projected = np.concatenate([np.asarray([project(p, view) for p in cloud[::20]]) for cloud in clouds.values()])
    for record in records.values():
        projected = np.concatenate((projected, np.asarray([project(record["frame"][key], view) for key in ("O", "G", "M", "D")])))
        frame = record["production_frame"] if production else record["frame"]
        mesh_path = assets[family(record["fdi"])]
        bracket = bracket_vertices(mesh_path, frame, record["bracket_scale"], record["fdi"] // 10 in (2, 3))
        projected = np.concatenate((projected, np.asarray([project(p, view) for p in bracket[::12]])))
    low, high = projected.min(axis=0) - 1.5, projected.max(axis=0) + 1.5
    span = np.maximum(high - low, 1e-6)
    panel_w, panel_h, gap = 620.0, 620.0, 24.0
    width, height = panel_w * 2 + gap * 3, panel_h + 48

    def xy(point: np.ndarray) -> np.ndarray:
        q = project(point, view)
        return (q - low) / span * np.array([panel_w - 30, panel_h - 60]) + np.array([15, 42])

    body = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:g} {height:g}">', '<rect width="100%" height="100%" fill="#fbfcfe"/>', f'<text x="15" y="24" font-family="sans-serif" font-size="18">D6C-P2 {case_label} · {view} · landmark transfer</text>']
    for panel, label in enumerate(("PROPOSED LANDMARK FRAME", "CURRENT PRODUCTION FRAME")):
        ox = panel * (panel_w + gap)
        body.append(f'<text x="{ox + 15:g}" y="39" font-family="sans-serif" font-size="13" font-weight="bold">{label}</text>')
        for fdi, cloud in clouds.items():
            for point in cloud[::20]:
                q = xy(point); q[0] += ox
                body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="1.2" fill="#7f8c8d" opacity=".18"/>')
        for record in records.values():
            q = xy(record["frame"]["fa"]); q[0] += ox
            body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="3" fill="#111" opacity=".8"/>')
            frame = record["frame"] if panel == 0 else record["production_frame"]
            bracket = bracket_vertices(assets[family(record["fdi"])], frame, record["bracket_scale"], False)
            for point in bracket[::12]:
                q = xy(point); q[0] += ox
                body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r=".85" fill="#59636e" opacity=".72"/>')
            if panel == 0:
                for name in ("O", "G", "M", "D"):
                    q = xy(record["frame"][name]); q[0] += ox
                    body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="4" fill="{COLORS[name]}" stroke="white" stroke-width="1"/>')
                a, b = xy(record["frame"]["O"]), xy(record["frame"]["G"]); a[0] += ox; b[0] += ox
                body.append(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="#111" stroke-width="2"/>')
                for name in ("O", "G", "M", "D"):
                    q = xy(record["frame"][name]); q[0] += ox
                    body.append(f'<text x="{q[0]+5:.1f}" y="{q[1]-5:.1f}" font-family="sans-serif" font-size="10" fill="{COLORS[name]}">{record["fdi"]} {name}</text>')
        body.append(f'<text x="{ox + 15:g}" y="{height - 12:g}" font-family="sans-serif" font-size="10" fill="#34495e">black = proposed FA · coloured points/line = transferred landmarks and FACC axis</text>')
    body.append('</svg>')
    path.write_text("\n".join(body), encoding="utf-8")


def run(args: argparse.Namespace) -> dict:
    landmarks = load_landmarks(args.landmarks)
    assets = {name: args.assets / filename for name, filename in FAMILY_FILES.items()}
    for path in assets.values():
        if not path.is_file():
            raise FileNotFoundError(path)
    output = args.out
    output.mkdir(parents=True, exist_ok=True)
    report = {"schema": "d6c-p2-landmark-transfer-proof-r1", "method": {"patch": "stored canonical patch_point_indices", "aggregation": "arithmetic centroid of transferred patch", "og_correction": "swap transferred O/G centroids only for 11, 21, 24, 25; canonical patch data unchanged", "lower_arch_transform": "H5 EMOPT RELA_R/RELA_T, matching export_emopt.py", "frame": "O->G long axis; M->D mesiodistal; cross-product facial normal, flipped toward crown; 16 FA remains biased halfway toward BG", "tooth16_contact": "map the frozen molar tube local contact reference (0, 0, -6.8) to the outer-buccal fitted crown support found near BG within the O/G span along the transferred facial normal", "production_comparison": "research-only baseline frame using current viewer gingival axis and neighbouring-tooth tangent; no production code imported"}, "cases": {}}
    for case_name, h5_path in (("case1", args.case1), ("case0-held-out", args.case0)):
        points, rela_r, rela_t, _ = load_h5(h5_path)
        clouds = {fdi: points[index] for fdi, index in ((fdi, FDI_ORDER.index(fdi)) for fdi in FDI_ORDER)}
        marks_by_tooth: dict[int, dict[str, np.ndarray]] = {}
        frames: dict[int, dict] = {}
        centres = {fdi: cloud.mean(axis=0) for fdi, cloud in clouds.items()}
        for fdi in ANNOTATED:
            marks = transfer_marks(fdi, clouds[fdi], landmarks[fdi])
            marks_by_tooth[fdi] = marks
            frames[fdi] = frame_for(fdi, marks, clouds[fdi])
        records = {}
        for fdi in ANNOTATED:
            frame = frames[fdi]
            prod = baseline_frame(fdi, marks_by_tooth[fdi], clouds[fdi], centres)
            crown_width = float(np.ptp(clouds[fdi] @ frame["mesiodistal"]))
            mesh = trimesh.load(str(assets[family(fdi)]), force="scene", process=False)
            source = np.concatenate([np.asarray(m.vertices) for m in mesh.geometry.values()])
            bracket_scale = crown_width * 0.39 / max(float(np.ptp(source[:, 0])), 1e-6)
            if fdi == 16:
                support = outer_buccal_support(clouds[fdi], frame)
                basis = np.column_stack((frame["mesiodistal"], frame["long_axis"], -frame["facial"]))
                contact_local = np.array([0.0, 0.0, -6.8])
                frame["bracket_origin"] = support - (contact_local - source.mean(axis=0)) @ basis.T * bracket_scale
                frame["bracket_support"] = support
            records[fdi] = {"fdi": fdi, "frame": frame, "production_frame": prod, "bracket_scale": bracket_scale}
        tooth_report = []
        for fdi in ANNOTATED:
            record = records[fdi]
            angle = math.degrees(math.acos(float(np.clip(abs(np.dot(record["frame"]["long_axis"], record["production_frame"]["long_axis"])), -1, 1))))
            facial_angle = math.degrees(math.acos(float(np.clip(abs(np.dot(record["frame"]["facial"], record["production_frame"]["facial"])), -1, 1))))
            tooth_report.append({"fdi": fdi, "landmarks": {name: point.tolist() for name, point in record["frame"].items() if name in COLORS}, "frame": {name: record["frame"][name].tolist() for name in ("long_axis", "mesiodistal", "facial", "fa")}, "contact_support": record["frame"].get("bracket_support").tolist() if fdi == 16 else None, "bracket_origin": record["frame"].get("bracket_origin").tolist() if fdi == 16 else None, "production_comparison": {"long_axis_angle_deg": angle, "facial_angle_deg": facial_angle}, "patch_sizes": landmarks[fdi]})
        report["cases"][case_name] = {"h5": str(h5_path), "lower_relative_rotation": rela_r.tolist(), "lower_relative_translation": rela_t.tolist(), "teeth": tooth_report}
        case_dir = output / case_name
        case_dir.mkdir(exist_ok=True)
        for view in VIEWS:
            svg_board(case_dir / f"{view.lower()}-comparison.svg", case_name, view, clouds, records, False, assets)
    (output / "landmark-transfer-report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--landmarks", type=Path, required=True)
    parser.add_argument("--case1", type=Path, required=True)
    parser.add_argument("--case0", type=Path, required=True)
    parser.add_argument("--assets", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    report = run(args)
    print(f"Wrote D6C-P2 transfer proof for {len(report['cases'])} cases and {len(ANNOTATED)} teeth to {args.out}")


if __name__ == "__main__":
    main()
