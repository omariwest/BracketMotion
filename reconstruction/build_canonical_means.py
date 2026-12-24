"""Build the complete canonical SSM point-cloud payload from pinned means.

This is a research-data builder only. It reads the original upstream
``meanAlignedPG_<FDI>.npy`` files without mirroring, synthesizing, or
reordering points, and verifies that the previously annotated 11 teeth remain
numerically unchanged before writing the expanded JSON payload.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from source_contract import FDI_ORDER, POINTS_PER_TOOTH, UPSTREAM_COMMIT, UPSTREAM_URL

ANNOTATED_FDI = (11, 21, 13, 23, 24, 25, 26, 33, 43, 34, 16)


def read_previous(path: Path) -> dict[int, np.ndarray]:
    if not path.is_file():
        return {}
    payload = json.loads(path.read_text(encoding="utf-8"))
    return {
        int(tooth["fdi"]): np.asarray(tooth["points"], dtype=np.float64)
        for tooth in payload.get("teeth", [])
        if "fdi" in tooth and "points" in tooth
    }


def load_means(upstream: Path) -> dict[int, np.ndarray]:
    root = upstream / "ssm" / "eigValVec"
    means: dict[int, np.ndarray] = {}
    for fdi in FDI_ORDER:
        path = root / f"meanAlignedPG_{fdi}.npy"
        if not path.is_file():
            raise FileNotFoundError(f"Missing pinned canonical mean: {path}")
        points = np.asarray(np.load(path, allow_pickle=False))
        if points.shape != (POINTS_PER_TOOTH, 3):
            raise ValueError(f"FDI {fdi}: expected {(POINTS_PER_TOOTH, 3)}, got {points.shape}")
        if not np.isfinite(points).all():
            raise ValueError(f"FDI {fdi}: non-finite canonical coordinates")
        means[fdi] = points.astype(np.float64, copy=False)
    return means


def verify_existing(means: dict[int, np.ndarray], previous: dict[int, np.ndarray]) -> None:
    missing = [fdi for fdi in ANNOTATED_FDI if fdi not in previous]
    if missing:
        raise ValueError(f"Previous canonical payload is missing annotated teeth: {missing}")
    for fdi in ANNOTATED_FDI:
        old = previous[fdi]
        if old.shape != means[fdi].shape or not np.array_equal(old, means[fdi]):
            raise ValueError(f"FDI {fdi}: canonical point array changed")


def build_payload(means: dict[int, np.ndarray]) -> dict:
    return {
        "upstream_commit": UPSTREAM_COMMIT,
        "coordinate_space": "canonical_mean_ssm_points",
        "teeth": [
            {"fdi": str(fdi), "points": means[fdi].tolist()}
            for fdi in FDI_ORDER
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build all 28 canonical SSM means")
    parser.add_argument("--upstream", type=Path, required=True, help="Pinned upstream checkout root")
    parser.add_argument("--out", type=Path, required=True, help="Canonical JSON output path")
    parser.add_argument("--previous", type=Path, required=True, help="Previous canonical JSON for 11-tooth equality check")
    args = parser.parse_args()

    means = load_means(args.upstream)
    verify_existing(means, read_previous(args.previous))
    payload = build_payload(means)
    if len(payload["teeth"]) != 28 or len({tooth["fdi"] for tooth in payload["teeth"]}) != 28:
        raise ValueError("Canonical payload did not contain 28 unique FDI teeth")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {len(payload['teeth'])} canonical teeth from {UPSTREAM_URL}@{UPSTREAM_COMMIT}")


if __name__ == "__main__":
    main()
