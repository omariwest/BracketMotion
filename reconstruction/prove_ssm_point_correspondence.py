"""Research-only proof of fixed SSM point correspondence across public cases.

Point indices are selected once from each canonical mean tooth and then reused
unchanged for the canonical mean, fitted case 1, and fitted case 0. No point
selection is performed on either fitted case. The output is a set of clinician-
readable three-panel SVGs and a machine-readable JSON report.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import h5py
import numpy as np

from source_contract import FDI_ORDER, LOWER_FDI, UPSTREAM_COMMIT, UPSTREAM_URL

TARGETS = (11, 13, 25, 33, 16)
REGION_COLORS = {
    "occlusal-cusp": "#d62728",
    "cervical": "#1f77b4",
    "mesial": "#2ca02c",
    "distal": "#ff7f0e",
    "facial": "#9467bd",
    "lingual": "#8c564b",
}


def load_means(upstream: Path) -> np.ndarray:
    root = upstream / "ssm" / "eigValVec"
    return np.asarray(
        [np.load(root / f"meanAlignedPG_{fdi}.npy") for fdi in FDI_ORDER],
        dtype=np.float64,
    )


def load_h5(path: Path) -> dict[str, np.ndarray]:
    with h5py.File(path, "r") as handle:
        group = handle["EMOPT"]
        return {
            "upper_init": np.asarray(group["UPPER_INIT"][:], dtype=np.float64),
            "lower_init": np.asarray(group["LOWER_INIT"][:], dtype=np.float64),
            "upper_pred": np.asarray(group["UPPER_PRED"][:], dtype=np.float64),
            "lower_pred": np.asarray(group["LOWER_PRED"][:], dtype=np.float64),
            "rot_vec_xyzs": np.asarray(group["ROT_VEC_XYZS"][:], dtype=np.float64),
            "trans_vec_xyzs": np.asarray(group["TRANS_VEC_XYZS"][:], dtype=np.float64),
            "scales": np.asarray(group["SCALES"][:], dtype=np.float64),
        }


def canonical_region_axes(means: np.ndarray, index: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    arch = means[:14] if index < 14 else means[14:]
    centres = arch.mean(axis=1)
    local = index if index < 14 else index - 14
    arch_centre = centres.mean(axis=0)
    facial = centres[local] - arch_centre
    facial[1] = 0.0
    facial /= np.linalg.norm(facial)
    previous = max(0, local - 1)
    following = min(13, local + 1)
    mesiodistal = centres[following] - centres[previous]
    mesiodistal[1] = 0.0
    mesiodistal /= np.linalg.norm(mesiodistal)
    return np.array([0.0, 1.0, 0.0]), mesiodistal, facial


def choose_indices(points: np.ndarray, long_axis: np.ndarray, mesiodistal: np.ndarray, facial: np.ndarray):
    centre = points.mean(axis=0)
    relative = points - centre
    coordinates = {
        "occlusal-cusp": relative @ long_axis,
        "cervical": -(relative @ long_axis),
        "mesial": relative @ mesiodistal,
        "distal": -(relative @ mesiodistal),
        "facial": relative @ facial,
        "lingual": -(relative @ facial),
    }
    counts = {"occlusal-cusp": 4, "cervical": 4, "mesial": 3, "distal": 3, "facial": 3, "lingual": 3}
    selected: list[dict] = []
    used: set[int] = set()
    for region, count in counts.items():
        order = np.argsort(-coordinates[region], kind="stable")
        added = 0
        for index in order:
            point_index = int(index)
            if point_index in used:
                continue
            used.add(point_index)
            selected.append({"index": point_index, "region": region})
            added += 1
            if added == count:
                break
    if len(selected) != 20:
        raise ValueError(f"Expected 20 unique canonical indices, got {len(selected)}")
    return selected


def h5_points(data: dict[str, np.ndarray], index: int, means: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    initial = np.concatenate((data["upper_init"], data["lower_init"]))[index]
    fitted_case1 = np.concatenate((data["upper_pred"], data["lower_pred"]))[index]
    return means[index], initial, fitted_case1


def load_case_points(case0: Path, case1: Path, means: np.ndarray, index: int):
    zero = load_h5(case0)
    one = load_h5(case1)
    canonical = means[index]
    case0_points = np.concatenate((zero["upper_pred"], zero["lower_pred"]))[index]
    case1_points = np.concatenate((one["upper_pred"], one["lower_pred"]))[index]
    init = np.concatenate((one["upper_init"], one["lower_init"]))[index]
    return canonical, init, case1_points, case0_points


def rotvec_matrix(vector: np.ndarray) -> np.ndarray:
    angle = float(np.linalg.norm(vector))
    if angle < 1e-12:
        return np.eye(3)
    axis = vector / angle
    cross = np.array([[0.0, -axis[2], axis[1]], [axis[2], 0.0, -axis[0]], [-axis[1], axis[0], 0.0]])
    return np.eye(3) * np.cos(angle) + (1.0 - np.cos(angle)) * np.outer(axis, axis) + np.sin(angle) * cross


def axis_percentile_drift(canonical, fitted, marks, centre, axes, rotation, translation, scale):
    local = ((fitted - translation - centre) @ np.linalg.inv(rotation)) / scale + centre
    canonical_values = np.stack([(canonical - centre) @ axis for axis in axes], axis=1)
    local_values = np.stack([(local - centre) @ axis for axis in axes], axis=1)
    drifts = []
    for mark in marks:
        point_index = mark["index"]
        for axis_index in range(3):
            canonical_percentile = np.mean(canonical_values[:, axis_index] <= canonical_values[point_index, axis_index])
            local_percentile = np.mean(canonical_values[:, axis_index] <= local_values[point_index, axis_index])
            drifts.append(abs(float(local_percentile - canonical_percentile)))
    return float(max(drifts)), float(np.mean(drifts))


def project(point: np.ndarray, view: str) -> np.ndarray:
    if view == "frontal":
        return np.array([point[0], -point[1]])
    if view == "buccal":
        return np.array([point[2], -point[1]])
    return np.array([point[0], point[2]])


def render_svg(path: Path, fdi: int, view: str, clouds: list[tuple[str, np.ndarray]], marks: list[dict]):
    projected = np.asarray([project(point, view) for _, cloud in clouds for point in cloud])
    low = projected.min(axis=0) - 1.5
    high = projected.max(axis=0) + 1.5
    span = np.maximum(high - low, 1e-6)
    panel_width, panel_height, gap = 470.0, 560.0, 30.0
    width, height = panel_width * 3 + gap * 4, panel_height + 50.0

    def xy(point: np.ndarray, panel: int) -> np.ndarray:
        q = project(point, view)
        return (q - low) / span * np.array([panel_width - 30.0, panel_height - 60.0]) + np.array([panel * (panel_width + gap) + 15.0, 40.0])

    body = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:g} {height:g}">',
            '<rect width="100%" height="100%" fill="white"/>',
            f'<text x="15" y="24" font-family="sans-serif" font-size="18">FDI {fdi} — fixed SSM indices — {view}</text>']
    for panel, (label, cloud) in enumerate(clouds):
        body.append(f'<text x="{panel * (panel_width + gap) + 15:.1f}" y="38" font-family="sans-serif" font-size="14">{label}</text>')
        for point in cloud[::5]:
            q = xy(point, panel)
            body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="1.1" fill="#999" opacity=".22"/>')
        for mark in marks:
            q = xy(cloud[mark["index"]], panel)
            color = REGION_COLORS[mark["region"]]
            body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="4.5" fill="{color}" stroke="black" stroke-width=".7"/>')
            body.append(f'<text x="{q[0]+5:.1f}" y="{q[1]-5:.1f}" font-family="sans-serif" font-size="10" fill="{color}">{mark["index"]}</text>')
    legend_x = 15.0
    for region, color in REGION_COLORS.items():
        body.append(f'<circle cx="{legend_x:.1f}" cy="{height-15:.1f}" r="4" fill="{color}"/><text x="{legend_x+8:.1f}" y="{height-11:.1f}" font-family="sans-serif" font-size="10">{region}</text>')
        legend_x += 105.0
    body.append('</svg>')
    path.write_text("\n".join(body), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description="Prove or falsify fixed SSM point correspondence across public cases")
    parser.add_argument("--upstream", type=Path, required=True)
    parser.add_argument("--case0", type=Path, required=True)
    parser.add_argument("--case1", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    means = load_means(args.upstream)
    case0 = load_h5(args.case0)
    case1 = load_h5(args.case1)
    fitted0 = np.concatenate((case0["upper_pred"], case0["lower_pred"]))
    fitted1 = np.concatenate((case1["upper_pred"], case1["lower_pred"]))
    canonical_from_h5 = np.concatenate((case1["upper_init"], case1["lower_init"]))
    args.out.mkdir(parents=True, exist_ok=True)
    report = {
        "source": {"upstream_url": UPSTREAM_URL, "upstream_commit": UPSTREAM_COMMIT,
                   "canonical_means": "ssm/eigValVec/meanAlignedPG_<FDI>.npy",
                   "case_0_h5": str(args.case0), "case_1_h5": str(args.case1)},
        "selection": "20 unique indices selected once from canonical mean per tooth: 4 occlusal/cusp, 4 cervical, 3 mesial, 3 distal, 3 facial, 3 lingual; fitted cases never used for selection",
        "teeth": [],
    }
    for fdi in TARGETS:
        index = FDI_ORDER.index(fdi)
        canonical, h5_initial, points1, points0 = load_case_points(args.case0, args.case1, means, index)
        if not np.allclose(canonical, canonical_from_h5[index], atol=1e-6):
            raise ValueError(f"FDI {fdi}: case-1 H5 UPPER_INIT/LOWER_INIT differs from canonical SSM mean")
        long_axis, mesiodistal, facial = canonical_region_axes(means, index)
        marks = choose_indices(canonical, long_axis, mesiodistal, facial)
        warnings = []
        if not np.isfinite(points0).all() or not np.isfinite(points1).all():
            warnings.append("non-finite fitted coordinates")
        if points0.shape != canonical.shape or points1.shape != canonical.shape:
            warnings.append("point-count mismatch")
        records = []
        for mark in marks:
            point_index = mark["index"]
            records.append({
                "index": point_index,
                "region": mark["region"],
                "canonical": canonical[point_index].tolist(),
                "case1": points1[point_index].tolist(),
                "case0": points0[point_index].tolist(),
            })
        axes = canonical_region_axes(means, index)
        case_metrics = {}
        for label, data, fitted in (("case0", case0, points0), ("case1", case1, points1)):
            rotation = rotvec_matrix(data["rot_vec_xyzs"][index]).T
            maximum, average = axis_percentile_drift(
                canonical, fitted, marks, canonical.mean(axis=0), axes,
                rotation, data["trans_vec_xyzs"][index], data["scales"][index],
            )
            case_metrics[label] = {"max_axis_percentile_drift": maximum, "mean_axis_percentile_drift": average}
            if maximum > 0.10:
                warnings.append(f"{label}: selected point exceeds 0.10 canonical-axis percentile drift")
        report["teeth"].append({"fdi": fdi, "indices": [mark["index"] for mark in marks], "points": records, "pose-normalized-drift": case_metrics, "warnings": warnings})
        for view in ("frontal", "buccal", "occlusal"):
            render_svg(args.out / f"fdi-{fdi}-{view}.svg", fdi, view,
                       [("CANONICAL MEAN", canonical), ("CASE 1", points1), ("CASE 0", points0)], marks)
    (args.out / "correspondence-report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote fixed-index correspondence proof for {len(TARGETS)} teeth to {args.out}")


if __name__ == "__main__":
    main()
