"""Research-only case-1 diagnostic for canonical SSM tooth frames.

This script never touches ClinicalViewer or appliance placement. It loads the
pinned SJTU canonical mean point clouds and a fitted EMOPT H5, transforms a
candidate per-tooth frame through the saved pose, and writes SVG overlays plus
a JSON report for clinician review.

The canonical candidate is deliberately explicit:

* long axis: the SSM's canonical occlusal/gingival row axis (+Y);
* facial direction: radial direction from the canonical arch centroid through
  the tooth centroid in XZ;
* mesiodistal direction: finite difference of neighboring canonical tooth
  centroids in FDI order;
* FA-like point: the canonical tooth's support point in the facial direction.

These are prior-tied reference directions, not claims that the SSM stores
semantic clinical landmarks. The report therefore exposes the limitation
instead of silently converting this candidate into production metadata.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import h5py
import numpy as np

from source_contract import FDI_ORDER, LOWER_FDI, UPPER_FDI

TARGETS = (11, 21, 13, 23, 25, 33, 43, 34)
COLORS = {
    11: "#d62728", 21: "#ff7f0e", 13: "#2ca02c", 23: "#1f77b4",
    25: "#9467bd", 33: "#8c564b", 43: "#e377c2", 34: "#17becf",
}


def canonical_means(upstream: Path) -> np.ndarray:
    root = upstream / "ssm" / "eigValVec"
    return np.asarray(
        [np.load(root / f"meanAlignedPG_{fdi}.npy") for fdi in FDI_ORDER],
        dtype=np.float64,
    )


def rotation_matrices(rotvecs: np.ndarray) -> np.ndarray:
    matrices = []
    for vector in np.asarray(rotvecs, dtype=np.float64):
        angle = float(np.linalg.norm(vector))
        if angle < 1e-12:
            matrices.append(np.eye(3))
            continue
        axis = vector / angle
        cross = np.array([
            [0.0, -axis[2], axis[1]],
            [axis[2], 0.0, -axis[0]],
            [-axis[1], axis[0], 0.0],
        ])
        matrices.append(
            np.eye(3) * np.cos(angle)
            + (1.0 - np.cos(angle)) * np.outer(axis, axis)
            + np.sin(angle) * cross
        )
    return np.asarray(matrices)


def canonical_frame(means: np.ndarray, index: int) -> tuple[np.ndarray, ...]:
    arch_indices = range(14) if index < 14 else range(14, 28)
    arch_centres = means[list(arch_indices)].mean(axis=1)
    local = index if index < 14 else index - 14
    centre = arch_centres[local]
    radial = centre[[0, 2]] - arch_centres[:, [0, 2]].mean(axis=0)
    radial /= np.linalg.norm(radial)
    previous = max(0, local - 1)
    following = min(13, local + 1)
    tangent = arch_centres[following, [0, 2]] - arch_centres[previous, [0, 2]]
    tangent /= np.linalg.norm(tangent)
    facial = np.array([radial[0], 0.0, radial[1]])
    mesiodistal = np.array([tangent[0], 0.0, tangent[1]])
    long_axis = np.array([0.0, 1.0, 0.0])
    facial_support = means[index][
        np.argmax((means[index] - centre) @ facial)
    ]
    return centre, long_axis, facial, mesiodistal, facial_support


def transform_point(point, centre, scale, rotation, translation, lower_rotation, lower_translation, lower):
    transformed = scale * ((point - centre) @ rotation) + translation + centre
    if lower:
        transformed = transformed @ lower_rotation + lower_translation
    return transformed


def transform_vector(vector, rotation, lower_rotation, lower):
    transformed = vector @ rotation
    return transformed @ lower_rotation if lower else transformed


def load_case(h5_path: Path, means: np.ndarray):
    with h5py.File(h5_path, "r") as handle:
        group = handle["EMOPT"]
        points = np.concatenate((group["UPPER_PRED"][:], group["LOWER_PRED"][:]))
        rotations = rotation_matrices(group["ROT_VEC_XYZS"][:])
        rotations = np.transpose(rotations, (0, 2, 1))
        translations = np.asarray(group["TRANS_VEC_XYZS"][:], dtype=np.float64)
        scales = np.asarray(group["SCALES"][:], dtype=np.float64)
        lower_rotation = np.asarray(group["RELA_R"][:], dtype=np.float64)
        lower_translation = np.asarray(group["RELA_T"][:], dtype=np.float64)

    means_centres = means.mean(axis=1)
    return points, means_centres, rotations, translations, scales, lower_rotation, lower_translation


def frame_report(means, points, centres, rotations, translations, scales, lower_rotation, lower_translation):
    result = []
    for fdi in TARGETS:
        index = FDI_ORDER.index(fdi)
        lower = fdi in LOWER_FDI
        centre, long_axis, facial, mesiodistal, support = canonical_frame(means, index)
        args = (centre, scales[index], rotations[index], translations[index], lower_rotation, lower_translation, lower)
        origin = transform_point(support, *args)
        long_world = transform_vector(long_axis, rotations[index], lower_rotation, lower)
        facial_world = transform_vector(facial, rotations[index], lower_rotation, lower)
        mesiodistal_world = transform_vector(mesiodistal, rotations[index], lower_rotation, lower)
        cloud = points[index]
        extent = float(np.ptp(cloud, axis=0).max())
        result.append({
            "fdi": fdi,
            "canonical_origin": centre.tolist(),
            "frame_origin_fitted": origin.tolist(),
            "long_axis_fitted": long_world.tolist(),
            "facial_direction_fitted": facial_world.tolist(),
            "mesiodistal_direction_fitted": mesiodistal_world.tolist(),
            "fitted_rotation_degrees": float(np.degrees(np.arccos(np.clip((np.trace(rotations[index]) - 1.0) / 2.0, -1.0, 1.0)))),
            "fitted_scale": float(scales[index]),
            "cloud_extent": extent,
            "clinical_semantics": "not encoded by upstream SSM; candidate prior frame only",
        })
    return result


def project(point, view):
    if view == "frontal":
        return np.array([point[0], -point[1]])
    if view == "buccal":
        return np.array([point[2], -point[1]])
    return np.array([point[0], point[2]])


def svg_overlay(path: Path, points, report):
    view = path.stem.rsplit("-", 1)[-1]
    projected = [project(p, view) for fdi in TARGETS for p in points[FDI_ORDER.index(fdi)]]
    all_xy = np.asarray(projected)
    low = all_xy.min(axis=0) - 2.0
    high = all_xy.max(axis=0) + 2.0
    width, height = 1400.0, 950.0
    span = np.maximum(high - low, 1.0)

    def xy(p):
        q = project(np.asarray(p), view)
        return ((q - low) / span * np.array([width - 80.0, height - 90.0]) + np.array([40.0, 40.0]))

    body = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width:g} {height:g}">',
            f'<rect width="100%" height="100%" fill="white"/><text x="40" y="28" font-family="sans-serif" font-size="20">D6 canonical SSM frame proof — {view}</text>']
    for fdi in TARGETS:
        color = COLORS[fdi]
        cloud = points[FDI_ORDER.index(fdi)][::8]
        for p in cloud:
            q = xy(p)
            body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="1.3" fill="{color}" opacity=".25"/>')
    for item in report:
        color = COLORS[item["fdi"]]
        o = np.asarray(item["frame_origin_fitted"])
        extent = item["cloud_extent"]
        axes = [("long", np.asarray(item["long_axis_fitted"]), "#d62728", 0.70 * extent),
                ("facial", np.asarray(item["facial_direction_fitted"]), "#1f77b4", 0.42 * extent),
                ("MD", np.asarray(item["mesiodistal_direction_fitted"]), "#2ca02c", 0.42 * extent)]
        q = xy(o)
        body.append(f'<circle cx="{q[0]:.1f}" cy="{q[1]:.1f}" r="5" fill="{color}" stroke="black" stroke-width="1.5"/>')
        body.append(f'<text x="{q[0]+7:.1f}" y="{q[1]-7:.1f}" font-family="sans-serif" font-size="15" fill="{color}">{item["fdi"]}</text>')
        for label, axis, axis_color, length in axes:
            start = xy(o - axis * length / 2.0)
            end = xy(o + axis * length / 2.0)
            body.append(f'<line x1="{start[0]:.1f}" y1="{start[1]:.1f}" x2="{end[0]:.1f}" y2="{end[1]:.1f}" stroke="{axis_color}" stroke-width="3"/>')
    body.append('<text x="40" y="930" font-family="sans-serif" font-size="14">red=long axis, blue=facial, green=mesiodistal, filled point=FA-like support point</text></svg>')
    path.write_text("\n".join(body), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description="Render research-only canonical SSM tooth frame diagnostics")
    parser.add_argument("--upstream", type=Path, required=True)
    parser.add_argument("--h5", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    means = canonical_means(args.upstream)
    points, centres, rotations, translations, scales, lower_rotation, lower_translation = load_case(args.h5, means)
    report = frame_report(means, points, centres, rotations, translations, scales, lower_rotation, lower_translation)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "frame-report.json").write_text(json.dumps({
        "method": "canonical SSM prior frame; not semantic clinical metadata",
        "targets": list(TARGETS),
        "teeth": report,
    }, indent=2) + "\n", encoding="utf-8")
    for view in ("frontal", "buccal", "occlusal"):
        svg_overlay(args.out / f"case1-{view}.svg", points, report)
    print(f"Wrote {len(report)} tooth frame records and 3 SVG overlays to {args.out}")


if __name__ == "__main__":
    main()
