"""Offline landmark transfer and appliance-frame construction.

Landmarks are authored on the canonical 1,500-point SSM means and transferred
to the matching fitted H5 point clouds before any surface remeshing.  This
module contains no viewer, case-detection, correction-angle, or placement code.
"""
from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from source_contract import FDI_ORDER, POINTS_PER_TOOTH, UPSTREAM_COMMIT

MOLAR_FDI = frozenset((16, 17, 26, 27, 36, 37, 46, 47))
LANDMARKS = ("O", "G", "M", "D")
ALL_LANDMARKS = LANDMARKS + ("BG",)


class FrameValidationError(ValueError):
    """Raised when landmark data or a fitted frame is unsafe to export."""


@dataclass(frozen=True)
class LandmarkDataset:
    payload: dict[str, Any]
    sha256: str
    by_fdi: dict[int, dict[str, dict[str, Any]]]


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _finite_vector(value: Any, label: str) -> np.ndarray:
    vector = np.asarray(value, dtype=np.float64)
    if vector.shape != (3,) or not np.isfinite(vector).all():
        raise FrameValidationError(f"{label}: expected three finite coordinates")
    return vector


def validate_landmark_dataset(path: Path, canonical_path: Path) -> LandmarkDataset:
    """Validate v2 against the exact canonical point arrays and indices."""
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        canonical = json.loads(canonical_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise FrameValidationError(f"Unable to read landmark dataset: {exc}") from exc

    if payload.get("schema") != "bracket-landmarks-v2":
        raise FrameValidationError("Expected bracket-landmarks-v2 dataset")
    upstream = payload.get("upstream", {})
    if upstream.get("commit") != UPSTREAM_COMMIT or canonical.get("upstream_commit") != UPSTREAM_COMMIT:
        raise FrameValidationError("Landmark and canonical data use the wrong upstream commit")
    if payload.get("coordinate_space") != "canonical_mean_ssm_points":
        raise FrameValidationError("Landmarks must be in canonical_mean_ssm_points")
    if len(payload.get("teeth", [])) != len(FDI_ORDER):
        raise FrameValidationError("Expected exactly 28 annotated teeth")
    canonical_teeth = {int(tooth["fdi"]): tooth for tooth in canonical.get("teeth", [])}
    if tuple(canonical_teeth) != FDI_ORDER:
        raise FrameValidationError("Canonical teeth are not in the supported FDI order")

    by_fdi: dict[int, dict[str, dict[str, Any]]] = {}
    seen: list[int] = []
    for tooth in payload["teeth"]:
        try:
            fdi = int(tooth["fdi"])
        except (KeyError, TypeError, ValueError) as exc:
            raise FrameValidationError("Every tooth must have an integer FDI identity") from exc
        if fdi in by_fdi or fdi not in FDI_ORDER:
            raise FrameValidationError(f"Invalid or duplicate FDI tooth: {fdi}")
        seen.append(fdi)
        canonical_points = np.asarray(canonical_teeth[fdi].get("points"), dtype=np.float64)
        if canonical_points.shape != (POINTS_PER_TOOTH, 3) or not np.isfinite(canonical_points).all():
            raise FrameValidationError(f"FDI {fdi}: canonical points are invalid")
        records = tooth.get("landmarks")
        if not isinstance(records, list):
            raise FrameValidationError(f"FDI {fdi}: missing landmarks")
        labels = [record.get("landmark") for record in records]
        required = set(LANDMARKS) | ({"BG"} if fdi in MOLAR_FDI else set())
        if set(labels) != required or len(labels) != len(required):
            raise FrameValidationError(f"FDI {fdi}: expected labels {sorted(required)}")
        by_fdi[fdi] = {}
        for record in records:
            label = record["landmark"]
            try:
                centre = int(record["center_point_index"])
                indices = [int(index) for index in record["patch_point_indices"]]
            except (KeyError, TypeError, ValueError) as exc:
                raise FrameValidationError(f"FDI {fdi} {label}: invalid point indices") from exc
            if len(indices) != 10 or len(set(indices)) != 10:
                raise FrameValidationError(f"FDI {fdi} {label}: patch must contain ten distinct indices")
            if centre not in indices or not 0 <= centre < POINTS_PER_TOOTH or any(
                index < 0 or index >= POINTS_PER_TOOTH for index in indices
            ):
                raise FrameValidationError(f"FDI {fdi} {label}: invalid centre or patch index")
            coordinates = _finite_vector(record.get("canonical_coordinates"), f"FDI {fdi} {label}")
            if not np.allclose(coordinates, canonical_points[centre], rtol=0.0, atol=1e-6):
                raise FrameValidationError(f"FDI {fdi} {label}: centre coordinates do not match canonical point")
            by_fdi[fdi][label] = record
    if tuple(seen) != FDI_ORDER:
        raise FrameValidationError(f"Expected FDI order {FDI_ORDER}, got {tuple(seen)}")
    return LandmarkDataset(payload, _sha256(path), by_fdi)


def _unit(vector: np.ndarray, label: str, tolerance: float = 1e-9) -> np.ndarray:
    length = float(np.linalg.norm(vector))
    if not np.isfinite(length) or length <= tolerance:
        raise FrameValidationError(f"{label}: degenerate direction")
    return vector / length


def transfer_landmarks(fdi: int, cloud: np.ndarray, records: dict[str, dict[str, Any]]) -> dict[str, np.ndarray]:
    """Average each stored patch on a fitted, pre-remesh point cloud."""
    points = np.asarray(cloud, dtype=np.float64)
    if points.shape != (POINTS_PER_TOOTH, 3) or not np.isfinite(points).all():
        raise FrameValidationError(f"FDI {fdi}: fitted cloud must be {POINTS_PER_TOOTH}x3 and finite")
    marks: dict[str, np.ndarray] = {}
    for label, record in records.items():
        indices = [int(index) for index in record["patch_point_indices"]]
        if len(indices) != 10 or len(set(indices)) != 10 or any(index < 0 or index >= len(points) for index in indices):
            raise FrameValidationError(f"FDI {fdi} {label}: invalid transfer patch")
        marks[label] = points[indices].mean(axis=0)
    return marks


def apply_lower_relative_pose(points: np.ndarray, rotation_row: np.ndarray, translation: np.ndarray) -> np.ndarray:
    """Apply the H5 lower pose once using the exporter's row-point convention."""
    cloud = np.asarray(points, dtype=np.float64)
    rotation = np.asarray(rotation_row, dtype=np.float64)
    offset = np.asarray(translation, dtype=np.float64)
    if cloud.ndim != 3 or cloud.shape[2] != 3 or rotation.shape != (3, 3) or offset.shape != (3,):
        raise FrameValidationError("Invalid lower relative pose shapes")
    if not np.isfinite(rotation).all() or not np.isfinite(offset).all():
        raise FrameValidationError("Lower relative pose is non-finite")
    if not np.allclose(rotation @ rotation.T, np.eye(3), atol=1e-4) or not np.isclose(np.linalg.det(rotation), 1.0, atol=1e-4):
        raise FrameValidationError("Lower relative rotation is not a proper rotation")
    return cloud @ rotation + offset


def _local_buccal_support(cloud: np.ndarray, marks: dict[str, np.ndarray], long_axis: np.ndarray,
                          mesiodistal: np.ndarray, facial: np.ndarray) -> np.ndarray:
    """Find a local fitted-cloud support near a molar's buccal-groove landmark."""
    long_values = cloud @ long_axis
    md_values = cloud @ mesiodistal
    height = max(float(np.ptp(long_values)), 1e-9)
    width = max(float(np.ptp(md_values)), 1e-9)
    o_long, g_long = marks["O"] @ long_axis, marks["G"] @ long_axis
    bg_long, bg_md = marks["BG"] @ long_axis, marks["BG"] @ mesiodistal
    local = (
        (long_values >= min(o_long, g_long, bg_long) - 0.20 * height)
        & (long_values <= max(o_long, g_long, bg_long) + 0.20 * height)
        & (np.abs(md_values - bg_md) <= 0.30 * width)
    )
    candidates = cloud[local]
    if len(candidates) < 4:
        distance = ((long_values - bg_long) / height) ** 2 + ((md_values - bg_md) / width) ** 2
        candidates = cloud[np.argsort(distance)[: max(4, min(64, len(cloud)))]]
    if len(candidates) < 4:
        raise FrameValidationError("Molar: insufficient local buccal support")
    support = candidates[np.argmax(candidates @ facial)].copy()
    if not np.isfinite(support).all():
        raise FrameValidationError("Molar: non-finite buccal support")
    return support


def derive_frame(fdi: int, marks: dict[str, np.ndarray], cloud: np.ndarray) -> dict[str, np.ndarray]:
    """Derive an orthogonal O/G, M/D, facial frame with explicit checks."""
    points = np.asarray(cloud, dtype=np.float64)
    if points.shape != (POINTS_PER_TOOTH, 3) or not np.isfinite(points).all():
        raise FrameValidationError(f"FDI {fdi}: invalid fitted cloud")
    if float(np.ptp(points, axis=0).max()) <= 1e-9:
        raise FrameValidationError(f"FDI {fdi}: fitted cloud is degenerate")
    if any(label not in marks for label in LANDMARKS):
        raise FrameValidationError(f"FDI {fdi}: O/G/M/D are required")
    o, g, m, d = (np.asarray(marks[label], dtype=np.float64) for label in LANDMARKS)
    if any(point.shape != (3,) or not np.isfinite(point).all() for point in (o, g, m, d)):
        raise FrameValidationError(f"FDI {fdi}: landmark coordinates are invalid")
    long_axis = _unit(g - o, f"FDI {fdi} O-to-G")
    md_raw = _unit(d - m, f"FDI {fdi} M-to-D")
    facial = _unit(np.cross(md_raw, long_axis), f"FDI {fdi} facial normal")
    candidate = (o + g + m + d) / 4.0
    if float(np.dot(facial, candidate - points.mean(axis=0))) < 0.0:
        facial = -facial
    mesiodistal = _unit(np.cross(long_axis, facial), f"FDI {fdi} mesiodistal direction")
    if float(np.dot(mesiodistal, d - m)) < 0.0:
        mesiodistal = -mesiodistal
    if max(abs(float(np.dot(long_axis, mesiodistal))), abs(float(np.dot(long_axis, facial))),
           abs(float(np.dot(mesiodistal, facial)))) > 1e-6:
        raise FrameValidationError(f"FDI {fdi}: frame is not orthogonal")
    # Facial direction is selected from the crown, while M->D and O->G retain
    # their anatomical directions.  Their cross-product sign can therefore be
    # either handedness across arches; the invariant is a finite orthonormal
    # frame with the documented directional axes, not a global arch sign.
    result = {"O": o, "G": g, "M": m, "D": d, "long_axis": long_axis,
              "mesiodistal": mesiodistal, "facial": facial, "facial_centre": candidate}
    if fdi in MOLAR_FDI:
        if "BG" not in marks:
            raise FrameValidationError(f"FDI {fdi}: BG is required for molars")
        result["BG"] = np.asarray(marks["BG"], dtype=np.float64)
        result["buccal_support"] = _local_buccal_support(points, marks, long_axis, mesiodistal, facial)
    return result


def frame_to_json(frame: dict[str, np.ndarray]) -> dict[str, list[float]]:
    return {key: np.asarray(value, dtype=np.float64).tolist() for key, value in frame.items()}


def validate_frame_manifest_binding(manifest_path: Path, glb_path: Path, landmarks_path: Path) -> dict[str, Any]:
    """Reject a manifest paired with a different GLB or landmark dataset."""
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise FrameValidationError(f"Unable to read frame manifest: {exc}") from exc
    if manifest.get("schema") != "bracketmotion-appliance-frames-v1":
        raise FrameValidationError("Unexpected appliance frame schema")
    if manifest.get("glb_sha256") != _sha256(glb_path):
        raise FrameValidationError("Frame manifest does not match the exported GLB")
    if manifest.get("landmarks_sha256") != _sha256(landmarks_path):
        raise FrameValidationError("Frame manifest does not match the landmark dataset")
    if tuple(int(fdi) for fdi in manifest.get("fdi_order", [])) != FDI_ORDER:
        raise FrameValidationError("Frame manifest has the wrong FDI order")
    if len(manifest.get("teeth", [])) != len(FDI_ORDER):
        raise FrameValidationError("Frame manifest does not contain all 28 teeth")
    if manifest.get("upstream_commit") != UPSTREAM_COMMIT:
        raise FrameValidationError("Frame manifest uses the wrong upstream commit")
    return manifest
