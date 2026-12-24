"""Convert the upstream research reconstruction HDF5 into per-tooth GLB nodes.

Reads H5 results made by the original research optimizer, either saved author
samples (18B) or newly fitted research results (18C3C). This module does not
run five-photo inference or the parametric optimization.

Geometry reconstruction follows the documented Open3D Poisson approach in
SJTUzhou/3D-Teeth-Reconstruction-from-Five-Intra-oral-Images (MIT License,
Copyright 2023 CHEN Yizhou). Keep the accompanying license notice.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from source_contract import (
    FDI_ORDER, LOWER_FDI, POINTS_PER_TOOTH, RESEARCH_SOURCE,
    UPPER_FDI, UPSTREAM_COMMIT, tooth_structure_id,
)


def load_saved_reconstruction(h5_path: Path):
    """Validate a research EMOPT H5 without assuming an arbitrary mesh is valid."""
    import h5py
    import numpy as np

    with h5py.File(h5_path, "r") as handle:
        if "EMOPT" not in handle:
            raise ValueError("Missing EMOPT group in reconstruction result")
        group = handle["EMOPT"]
        for name in ("UPPER_PRED", "LOWER_PRED"):
            if name not in group:
                raise ValueError(f"Missing EMOPT/{name} surface points")
        upper = np.asarray(group["UPPER_PRED"][:], dtype=np.float64)
        lower = np.asarray(group["LOWER_PRED"][:], dtype=np.float64)

    required = (len(UPPER_FDI), POINTS_PER_TOOTH, 3)
    for label, array in (("UPPER_PRED", upper), ("LOWER_PRED", lower)):
        if array.shape != required:
            raise ValueError(f"{label}: expected {required}, got {array.shape}")
        if not np.isfinite(array).all():
            raise ValueError(f"{label}: non-finite surface coordinates")
        if any(float(np.ptp(tooth, axis=0).max()) <= 0 for tooth in array):
            raise ValueError(f"{label}: one or more teeth have degenerate coordinates")
    return upper, lower


def poisson_tooth_mesh(points, max_faces: int):
    """Use the original project's normal-orientation and Poisson mesh procedure."""
    import numpy as np
    import open3d as o3d

    cloud = o3d.geometry.PointCloud()
    cloud.points = o3d.utility.Vector3dVector(points)
    cloud.estimate_normals()
    cloud.orient_normals_consistent_tangent_plane(k=30)
    cloud.normalize_normals()
    normals = np.asarray(cloud.normals)
    outward = points - np.mean(points, axis=0)
    normals[np.sum(outward * normals, axis=1) < 0] *= -1
    cloud.normals = o3d.utility.Vector3dVector(normals)

    mesh, _densities = o3d.geometry.TriangleMesh.create_from_point_cloud_poisson(
        cloud, depth=8, scale=1.1
    )
    if mesh.is_empty() or len(mesh.triangles) == 0:
        raise ValueError("Poisson reconstruction returned an empty tooth")
    if len(mesh.triangles) > max_faces:
        mesh = mesh.simplify_quadric_decimation(max_faces)
    mesh.compute_vertex_normals()
    return mesh


def export_saved_case(h5_path: Path, glb_path: Path, manifest_path: Path, max_faces: int, origin: str = "upstream_saved_demo"):
    import numpy as np
    import trimesh

    if max_faces < 250:
        raise ValueError("--max-faces must be at least 250")
    if origin not in ("upstream_saved_demo", "new_five_photo_fit"):
        raise ValueError("Explicit source origin must be upstream saved or newly fitted")
    if glb_path.suffix.lower() != ".glb" or manifest_path.suffix.lower() != ".json":
        raise ValueError("Expected .glb output and .json manifest")
    if glb_path.resolve() == manifest_path.resolve():
        raise ValueError("The model and manifest must use different paths")
    if glb_path.exists() or manifest_path.exists():
        raise FileExistsError("Output already exists. Choose new file paths; source data is never overwritten")

    upper, lower = load_saved_reconstruction(h5_path)
    # The upstream EM optimizer stores lower-arch tooth clouds in their
    # local coordinates and the actual jaw relationship separately in H5.
    # Apply that rigid pose to lower GLB nodes for NEW photo fits only.
    lower_node_transform = np.eye(4)
    if origin == "new_five_photo_fit":
        import h5py
        with h5py.File(h5_path, "r") as saved:
            if "RELA_R" not in saved["EMOPT"] or "RELA_T" not in saved["EMOPT"]:
                raise ValueError("New photo fit is missing the original interarch pose")
            rotation_row = np.asarray(saved["EMOPT"]["RELA_R"], dtype=np.float64)
            translation = np.asarray(saved["EMOPT"]["RELA_T"], dtype=np.float64)
        if (
            rotation_row.shape != (3, 3)
            or translation.shape != (3,)
            or not np.isfinite(rotation_row).all()
            or not np.isfinite(translation).all()
            or not np.allclose(rotation_row @ rotation_row.T, np.eye(3), atol=1e-4)
            or not np.isclose(np.linalg.det(rotation_row), 1.0, atol=1e-4)
        ):
            raise ValueError("Invalid fitted lower-arch rigid pose")
        lower_node_transform[:3, :3] = rotation_row.T
        lower_node_transform[:3, 3] = translation
    scene = trimesh.Scene()
    summary = []

    for tooth_index, (fdi, cloud) in enumerate(zip(FDI_ORDER, list(upper) + list(lower))):
        original = poisson_tooth_mesh(cloud, max_faces)
        vertices = np.asarray(original.vertices, dtype=np.float32)
        faces = np.asarray(original.triangles, dtype=np.int64)
        if len(vertices) < 4 or len(faces) < 4:
            raise ValueError(f"FDI {fdi}: reconstructed mesh is degenerate")
        if not np.isfinite(vertices).all():
            raise ValueError(f"FDI {fdi}: non-finite geometry")
        name = tooth_structure_id(fdi)
        tooth = trimesh.Trimesh(vertices=vertices, faces=faces, process=False)
        tooth.visual.face_colors = [235, 230, 219, 255]
        # Keep all 28 FDI-labelled teeth as independent GLB nodes.
        scene.add_geometry(
            tooth, node_name=name, geom_name=name,
            transform=lower_node_transform if tooth_index >= len(UPPER_FDI) else np.eye(4),
        )
        summary.append({"fdi": str(fdi), "node": name, "vertices": len(vertices), "faces": len(faces)})

    if len(scene.geometry) != 28 or len(summary) != 28:
        raise ValueError("The reconstruction did not preserve 28 separately editable teeth")

    # IMPORTANT: Upstream coordinates are uncalibrated here: no claim of mm precision.
    manifest = {
        "contract_version": 1,
        "type": "research_photo_fitted_emopt_mesh" if origin == "new_five_photo_fit" else "research_demo_emopt_mesh",
        "h5_source_kind": origin,
        "upstream": RESEARCH_SOURCE,
        "upstream_commit": UPSTREAM_COMMIT,
        "format": "glb",
        "coordinate_frame": "upper_row_with_fitted_lower_relative_pose" if origin == "new_five_photo_fit" else "upstream_native_unaligned",
        "lower_relative_pose_applied": origin == "new_five_photo_fit",
        "units": "unverified",
        "patient_specific_clinical_accuracy": "not_assessed",
        "clinical_approval": False,
        "contains_gingiva": False,
        "teeth": summary,
    }

    glb_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    glb_bytes = scene.export(file_type="glb")
    if not isinstance(glb_bytes, bytes) or not glb_bytes.startswith(b"glTF"):
        raise ValueError("GLB exporter returned an invalid asset")
    glb_path.write_bytes(glb_bytes)
    manifest["glb_sha256"] = hashlib.sha256(glb_bytes).hexdigest()
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def export_appliance_frames(
    h5_path: Path,
    glb_path: Path,
    frames_manifest_path: Path,
    landmarks_path: Path,
    canonical_path: Path,
    origin: str,
    upper,
    lower,
    rela_r,
    rela_t,
    glb_sha256: str,
) -> dict:
    """Write frame data bound to the exact GLB and pre-remesh H5 fit."""
    from appliance_frames import (
        GEOMETRIC_MATCH_THRESHOLD,
        derive_frame,
        frame_to_json,
        load_h5_world_clouds,
        transfer_landmarks,
        validate_glb_geometry,
        validate_landmark_dataset,
    )

    if frames_manifest_path.exists():
        raise FileExistsError("Frame manifest already exists; choose a new output path")
    dataset = validate_landmark_dataset(landmarks_path, canonical_path)
    lower_applied = origin == "new_five_photo_fit"
    # Reload the actual supplied H5 rather than trusting caller-provided arrays.
    # This makes the provenance and the geometry check refer to one source.
    world_clouds = load_h5_world_clouds(h5_path, lower_applied)
    actual_glb_sha256 = hashlib.sha256(glb_path.read_bytes()).hexdigest()
    if actual_glb_sha256 != glb_sha256:
        raise ValueError("The GLB hash changed before frame validation")
    geometry = validate_glb_geometry(glb_path, world_clouds, GEOMETRIC_MATCH_THRESHOLD)
    frames = []
    for index, fdi in enumerate(FDI_ORDER):
        marks = transfer_landmarks(fdi, world_clouds[index], dataset.by_fdi[fdi])
        frame = derive_frame(fdi, marks, world_clouds[index])
        frames.append({
            "fdi": str(fdi),
            "point_cloud_index": index,
            "landmarks": {name: value.tolist() for name, value in marks.items()},
            "frame": frame_to_json(frame),
        })
    manifest = {
        "schema": "bracketmotion-appliance-frames-v1",
        "glb_sha256": glb_sha256,
        "landmarks_sha256": dataset.sha256,
        "h5_sha256": hashlib.sha256(h5_path.read_bytes()).hexdigest(),
        "upstream_commit": UPSTREAM_COMMIT,
        "fdi_order": [str(fdi) for fdi in FDI_ORDER],
        "coordinate_convention": "H5 row points; GLB world uses upper points and lower points @ RELA_R + RELA_T; frame vectors are GLB world directions",
        "lower_relative_pose_applied": lower_applied,
        "lower_relative_rotation": rela_r.tolist(),
        "lower_relative_translation": rela_t.tolist(),
        "units": "unverified",
        "clinical_approval": False,
        "surface_support_is_not_mesh_placement": True,
        "geometric_validation": geometry,
        "teeth": frames,
    }
    frames_manifest_path.parent.mkdir(parents=True, exist_ok=True)
    frames_manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main():
    parser = argparse.ArgumentParser(description="Task 18A: convert a saved SJTU demo EMOPT result to per-tooth GLB")
    parser.add_argument("--h5", type=Path, required=True, help="Saved upstream demo-tag=0/1 H5")
    parser.add_argument("--glb", type=Path, required=True, help="Output research-only GLB file")
    parser.add_argument("--manifest", type=Path, required=True, help="Output research-only JSON manifest")
    parser.add_argument("--max-faces", type=int, default=10000, help="Maximum triangles per tooth")
    parser.add_argument("--origin", choices=("upstream_saved_demo", "new_five_photo_fit"), default="upstream_saved_demo")
    parser.add_argument("--landmarks", type=Path, help="v2 canonical landmark dataset; emits <glb>.appliance-frames.json")
    parser.add_argument("--canonical", type=Path, help="Canonical SSM means used to validate --landmarks")
    parser.add_argument("--frames-manifest", type=Path, help="Optional explicit appliance frame manifest path")
    args = parser.parse_args()
    if not args.h5.is_file():
        parser.error("The input HDF5 reconstruction result does not exist")
    manifest = export_saved_case(args.h5, args.glb, args.manifest, args.max_faces, origin=args.origin)
    if args.landmarks:
        from appliance_frames import validate_frame_manifest_binding
        canonical = args.canonical or (Path(__file__).resolve().parents[1] / "public" / "research" / "canonical-ssm-means.json")
        frames_path = args.frames_manifest or args.glb.with_name(f"{args.glb.stem}.appliance-frames.json")
        with __import__("h5py").File(args.h5, "r") as saved:
            group = saved["EMOPT"]
            upper = __import__("numpy").asarray(group["UPPER_PRED"][:], dtype=float)
            lower = __import__("numpy").asarray(group["LOWER_PRED"][:], dtype=float)
            rela_r = __import__("numpy").asarray(group["RELA_R"][:], dtype=float)
            rela_t = __import__("numpy").asarray(group["RELA_T"][:], dtype=float)
        export_appliance_frames(args.h5, args.glb, frames_path, args.landmarks, canonical, args.origin,
                                upper, lower, rela_r, rela_t, manifest["glb_sha256"])
        validate_frame_manifest_binding(frames_path, args.glb, args.landmarks, args.h5)
        print(f"Wrote {len(FDI_ORDER)} validated appliance frames to {frames_path}")
    print(f"Exported {len(manifest['teeth'])} separately named research teeth; clinical fit not established.")


if __name__ == "__main__":
    main()
