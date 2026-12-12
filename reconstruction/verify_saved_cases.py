"""Independent, research-only verification of both upstream saved 3D demo outputs.

Does not run five-photo inference or process patient photographs. This verifies
the mesh conversion, 28 separate FDI nodes, bounds, geometry, and produces a
3D-geometry-only montage for human review. No screenshots of patient photos.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from source_contract import FDI_ORDER, LOWER_FDI, tooth_structure_id


def inspect_case(h5_path: Path, glb_path: Path, manifest_path: Path, report_path: Path, preview_path: Path, research_stage: str = "18B"):
    import numpy as np
    import trimesh

    from export_emopt import load_saved_reconstruction

    upper, lower = load_saved_reconstruction(h5_path)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    expected_nodes = {tooth_structure_id(fdi) for fdi in FDI_ORDER}
    assert manifest["format"] == "glb"
    assert manifest["clinical_approval"] is False
    assert manifest["units"] == "unverified"
    if research_stage not in ("18B", "18C3C"):
        raise ValueError("Unexpected research stage")
    expected_source = "new_five_photo_fit" if research_stage == "18C3C" else "upstream_saved_demo"
    assert manifest.get("h5_source_kind") == expected_source
    assert manifest.get("lower_relative_pose_applied") == (research_stage == "18C3C")
    assert {tooth["node"] for tooth in manifest["teeth"]} == expected_nodes

    scene = trimesh.load(str(glb_path), force="scene", process=False)
    nodes = list(scene.graph.nodes_geometry)
    if len(nodes) != 28 or set(nodes) != expected_nodes:
        raise ValueError(f"GLB must have 28 independently named FDI nodes, got {len(nodes)}")
    if len(scene.geometry) != 28:
        raise ValueError(f"Expected 28 separate geometries, got {len(scene.geometry)}")
    if research_stage == "18C3C":
        import h5py
        with h5py.File(h5_path, "r") as fitted:
            rotation_row = np.asarray(fitted["EMOPT"]["RELA_R"])
            translation = np.asarray(fitted["EMOPT"]["RELA_T"])
        lower_pose = np.eye(4)
        lower_pose[:3, :3] = rotation_row.T
        lower_pose[:3, 3] = translation
        for fdi in FDI_ORDER:
            transform, _geometry = scene.graph[tooth_structure_id(fdi)]
            expected = lower_pose if fdi in LOWER_FDI else np.eye(4)
            if not np.allclose(transform, expected, atol=1e-5):
                raise ValueError(f"FDI {fdi}: wrong fitted lower-arch pose in GLB")


    geom_records = []
    points_for_preview = []
    min_extent = float("inf")
    max_extent = 0.0
    for fdi in FDI_ORDER:
        node = tooth_structure_id(fdi)
        transform, geometry_name = scene.graph[node]
        tooth = scene.geometry[geometry_name]
        vertices = np.asarray(tooth.vertices)
        triangles = np.asarray(tooth.faces)
        if len(vertices) < 4 or len(triangles) < 4:
            raise ValueError(f"{node}: empty mesh")
        if not np.isfinite(vertices).all() or not np.isfinite(transform).all():
            raise ValueError(f"{node}: nonfinite geometry or transform")
        world_vertices = trimesh.transform_points(vertices, transform)
        extents = np.ptp(world_vertices, axis=0)
        if np.min(extents) <= 0:
            raise ValueError(f"{node}: zero 3D extent")
        min_extent = min(min_extent, float(np.max(extents)))
        max_extent = max(max_extent, float(np.max(extents)))
        geom_records.append({
            "fdi": fdi, "node": node,
            "vertices": int(len(vertices)), "triangles": int(len(triangles)),
            "bbox_extent_native_units": [round(float(v), 5) for v in extents],
            "watertight": bool(tooth.is_watertight),
        })
        points_for_preview.append(world_vertices[::max(1, len(world_vertices) // 220)])

    if len(points_for_preview) != 28:
        raise ValueError("Some individual tooth nodes were lost")
    all_points = np.concatenate(points_for_preview)
    if not np.isfinite(all_points).all():
        raise ValueError("Nonfinite coordinates in geometry preview")
    if np.max(np.ptp(all_points, axis=0)) <= 0:
        raise ValueError("Collapsed dental arrangement")

    report = {
        "stage": research_stage,
        "source_kind": ("newly_optimized_H5_from_public_five_photos" if research_stage == "18C3C" else "upstream_saved_demo_H5_not_photo_inference"),
        "h5_file": h5_path.name,
        "h5_upper_shape": list(upper.shape),
        "h5_lower_shape": list(lower.shape),
        "mesh_file": glb_path.name,
        "glb_size_bytes": glb_path.stat().st_size,
        "independent_fdi_nodes": len(nodes),
        "triangles_total": sum(record["triangles"] for record in geom_records),
        "watertight_tooth_meshes": sum(record["watertight"] for record in geom_records),
        "fitted_lower_relative_pose_verified": research_stage == "18C3C",
        "bbox_span_native_units": [round(float(v), 5) for v in np.ptp(all_points, axis=0)],
        "units": "unverified",
        "accuracy": "not_measured",
        "clinical_approval": False,
        "mesh_by_fdi": geom_records,
    }
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    # Mesh-only images: native source axes intentionally NOT labelled clinical
    # front/upper/right until orientation is independently established.
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig = plt.figure(figsize=(15, 5))
    for index, (elev, azim, name) in enumerate(
        [(90, -90, "+Z view"), (0, -90, "+X view"), (0, 0, "+Y view")], start=1
    ):
        ax = fig.add_subplot(1, 3, index, projection="3d")
        for j, vertices in enumerate(points_for_preview):
            ax.scatter(
                vertices[:, 0], vertices[:, 1], vertices[:, 2],
                s=0.13, alpha=0.65,
                color="#4882a0" if j < 14 else "#ad857b",
                rasterized=True,
            )
        ax.set_title(f"Native coordinates: {name}")
        ax.view_init(elev=elev, azim=azim)
        ax.set_box_aspect([1, 1, 1], zoom=0.90)
        ax.set_xlabel("X")
        ax.set_ylabel("Y")
        ax.set_zlabel("Z")
    fig.suptitle(f"Task {research_stage}: {h5_path.name} (research geometry, not clinical validation)")
    fig.tight_layout()
    fig.savefig(preview_path, dpi=140)
    plt.close(fig)
    print(
        f"{h5_path.name}: PASS {len(nodes)} teeth, "
        f"{report['triangles_total']} triangles, "
        f"{report['watertight_tooth_meshes']}/28 watertight, "
        f"{report['glb_size_bytes']} bytes GLB"
    )
    return report



def projected_boundary_metrics(model_edge, reference_edge):
    """2D boundary agreement in PIXELS, not crown geometry or clinical accuracy."""
    import numpy as np
    from scipy.ndimage import distance_transform_edt

    model = np.asarray(model_edge, dtype=bool)
    reference = np.asarray(reference_edge, dtype=bool)
    if model.ndim != 2 or model.shape != reference.shape or not model.any() or not reference.any():
        raise ValueError("Projection and reference must be nonempty matched 2D edge masks")
    to_reference = distance_transform_edt(~reference)[model]
    to_model = distance_transform_edt(~model)[reference]
    scores = {
        "model_edge_pixels": int(model.sum()),
        "reference_edge_pixels": int(reference.sum()),
        "symmetric_mean_distance_px": round(float((to_reference.mean() + to_model.mean()) / 2), 3),
        "symmetric_p95_distance_px": round(float(max(np.percentile(to_reference, 95), np.percentile(to_model, 95))), 3),
    }
    for radius in (4, 8):
        precision = float(np.mean(to_reference <= radius))
        recall = float(np.mean(to_model <= radius))
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        scores[f"f1_tolerance_{radius}px"] = round(f1, 5)
        scores[f"precision_tolerance_{radius}px"] = round(precision, 5)
        scores[f"recall_tolerance_{radius}px"] = round(recall, 5)
    return scores


def projection_from_saved_camera(vertices, rotvec, translation, focal, dpix, u0, v0):
    """Independent projection using upstream H5 camera conventions (row-vector rotations)."""
    import numpy as np
    from scipy.spatial.transform import Rotation

    points = np.asarray(vertices, dtype=np.float64)
    camera = points @ Rotation.from_rotvec(rotvec).as_matrix().T + translation
    if camera.ndim != 2 or camera.shape[1] != 3 or not np.isfinite(camera).all():
        raise ValueError("Invalid 3D tooth points/camera transform")
    if np.min(camera[:, 2]) <= 1e-5 or not np.isfinite([focal, dpix, u0, v0]).all() or dpix <= 0:
        raise ValueError("Non-positive camera depth or invalid fitted camera parameters")
    xy = camera[:, :2] * (float(focal) / float(dpix)) / camera[:, [2]]
    xy += np.array([u0, v0])
    if not np.isfinite(xy).all():
        raise ValueError("Invalid camera reprojection")
    return xy, float(camera[:, 2].mean())


def compare_fitted_to_five_public_photos(h5_path, glb_path, upstream, masks_dir, case, report_path, overlays_dir, original_contours=None):
    """Research-only GLB-to-photo boundary comparison, NOT a patient validation study."""
    import importlib.util
    import os
    import numpy as np
    import h5py
    import trimesh
    from scipy.spatial import ConvexHull
    from PIL import Image, ImageDraw
    from source_contract import FDI_ORDER, LOWER_FDI, UPSTREAM_PHOTO_SLOTS, tooth_structure_id

    upstream = upstream.resolve()
    masks_dir = masks_dir.resolve()
    if case not in (0, 1) or not (upstream / "const.py").is_file():
        raise ValueError("Use the original pinned public research source and demo case")
    spec = importlib.util.spec_from_file_location("bracketmotion_pinned_const", upstream / "const.py")
    if spec is None or spec.loader is None:
        raise ValueError("Cannot load original five-view visibility contract")
    source_module = importlib.util.module_from_spec(spec)
    old_directory = os.getcwd()
    try:
        os.chdir(upstream)
        spec.loader.exec_module(source_module)
    finally:
        os.chdir(old_directory)
    if tuple(source_module.UPPER_INDICES + source_module.LOWER_INDICES) != FDI_ORDER:
        raise ValueError("Original research tooth order changed")
    if len(source_module.VISIBLE_MASKS) != 5 or not all(len(m) == 28 for m in source_module.VISIBLE_MASKS):
        raise ValueError("Original research view-mask contract changed")

    scene = trimesh.load(str(glb_path), force="scene", process=False)
    if len(scene.graph.nodes_geometry) != 28:
        raise ValueError("Expected 28 individual FDI GLB nodes")
    with h5py.File(h5_path, "r") as handle:
        g = handle["EMOPT"]
        cameras = {key: np.asarray(g[key][:], dtype=float) for key in (
            "EX_RXYZ", "EX_TXYZ", "FOCLTH", "DPIX", "U0", "V0", "RELA_R", "RELA_T",
        )}
        if np.asarray(g["MASK"][:]).shape != (28,) or not np.all(g["MASK"][:] == 1):
            raise ValueError("Only the original public all-28-teeth case is supported")
    for key in ("EX_RXYZ", "EX_TXYZ"):
        if cameras[key].shape != (5, 3):
            raise ValueError(f"Invalid fitted H5 camera vector {key}")
    if cameras["RELA_R"].shape != (3, 3) or cameras["RELA_T"].shape != (3,):
        raise ValueError("Missing original fitted lower relative jaw pose")
    if not all(np.isfinite(value).all() for value in cameras.values()):
        raise ValueError("Fitted H5 contains nonfinite camera/interarch values")

    # The GLB already stores lower teeth in upper-arch world coordinates.
    # The original LOWER occlusal camera is local to lower teeth; undo that
    # specific jaw transformation ONLY for the lower occlusal projection.
    lower_transform = np.eye(4)
    lower_transform[:3, :3] = cameras["RELA_R"].T
    lower_transform[:3, 3] = cameras["RELA_T"]
    inverse_lower_transform = np.linalg.inv(lower_transform)
    mesh_vertices = {}
    for fdi in FDI_ORDER:
        node = tooth_structure_id(fdi)
        transform, geometry_name = scene.graph[node]
        mesh_vertices[fdi] = trimesh.transform_points(
            scene.geometry[geometry_name].vertices, transform,
        )

    # Optional direct upstream EMOpt P_pred: source-model contours, NOT
    # a second renderer or a reconstruction from the saved demo H5.
    direct_source = None
    if original_contours is not None:
        if not original_contours.is_file():
            raise FileNotFoundError("Original optimizer contour evidence is missing")
        with np.load(original_contours, allow_pickle=False) as supplied:
            expected_keys = {f"view_{v}" for v in range(5)}
            if set(supplied.files) != expected_keys:
                raise ValueError("Original source-contour archive must contain five views")
            direct_source = {key: np.asarray(supplied[key], dtype=float) for key in expected_keys}
        for key, value in direct_source.items():
            if value.ndim != 2 or value.shape[1] != 2 or len(value) < 50 or not np.isfinite(value).all():
                raise ValueError(f"Invalid original P_pred coordinates for {key}")
    overlays_dir.mkdir(parents=True, exist_ok=True)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    if any(overlays_dir.iterdir()) or report_path.exists():
        raise FileExistsError("Projection output already exists; do not overwrite QA evidence")
    views = []
    contact_sheet = Image.new("RGB", (3 * 520, 2 * 450), "#e7e8ea")
    original_contact_sheet = Image.new("RGB", (3 * 520, 2 * 450), "#e7e8ea") if direct_source else None
    for slot, view in UPSTREAM_PHOTO_SLOTS:
        observed_path = masks_dir / f"edge-{case}-{view}.png"
        photo_path = upstream / "seg" / "valid" / "image" / f"{case}-{view}.png"
        annotated_path = upstream / "seg" / "valid" / "label" / f"{case}-{view}.png"
        if not all(p.is_file() for p in (observed_path, photo_path, annotated_path)):
            raise FileNotFoundError(f"Missing actual public photo, predicted edge or annotation: {slot}")
        with Image.open(observed_path) as observed_image:
            if observed_image.mode != "L":
                raise ValueError(f"Inferred public edge not single-channel for {slot}")
            observed = np.asarray(observed_image, dtype=np.uint8) > 0
        height, width = observed.shape
        if width != 800 or height < 300:
            raise ValueError(f"Unexpected original inferred-mask resolution for {slot}")
        selected = [idx for idx, visible in enumerate(source_module.VISIBLE_MASKS[view]) if visible]
        visible_tooth_shapes = []
        total_projected = 0
        in_frame_projected = 0
        for idx in selected:
            fdi = FDI_ORDER[idx]
            points = mesh_vertices[fdi]
            if view == 1 and fdi in LOWER_FDI:
                points = trimesh.transform_points(points, inverse_lower_transform)
            image_uv, mean_depth = projection_from_saved_camera(
                points, cameras["EX_RXYZ"][view], cameras["EX_TXYZ"][view],
                cameras["FOCLTH"][view], cameras["DPIX"][view],
                cameras["U0"][view], cameras["V0"][view],
            )
            total_projected += len(image_uv)
            in_frame_projected += int(np.count_nonzero(
                (image_uv[:, 0] >= 0) & (image_uv[:, 0] < width)
                & (image_uv[:, 1] >= 0) & (image_uv[:, 1] < height)
            ))
            # Rasterized per-tooth convex hulls are an approximate visible
            # silhouette, NOT a depth-correct ray-traced 3D image.
            if len(image_uv) < 4:
                raise ValueError(f"FDI {fdi}: too few vertices for silhouette")
            hull = ConvexHull(image_uv).vertices
            polygon = [tuple(map(float, vertex)) for vertex in image_uv[hull]]
            visible_tooth_shapes.append((mean_depth, idx + 1, polygon))
        labels_image = Image.new("I", (width, height), 0)
        drawer = ImageDraw.Draw(labels_image)
        for _depth, label, polygon in sorted(visible_tooth_shapes, key=lambda item: -item[0]):
            drawer.polygon(polygon, fill=label)
        labels = np.asarray(labels_image, dtype=np.int32)
        model_edge = np.zeros((height, width), dtype=bool)
        vertical = labels[1:] != labels[:-1]
        model_edge[1:] |= vertical & (labels[1:] > 0)
        model_edge[:-1] |= vertical & (labels[:-1] > 0)
        horizontal = labels[:, 1:] != labels[:, :-1]
        model_edge[:, 1:] |= horizontal & (labels[:, 1:] > 0)
        model_edge[:, :-1] |= horizontal & (labels[:, :-1] > 0)
        if not model_edge.any():
            raise ValueError(f"{slot}: fitted GLB silhouette is empty")

        scores = projected_boundary_metrics(model_edge, observed)
        source_scores = None
        source_to_glb = None
        original_contour_mask = None
        if direct_source is not None:
            contour_points = np.rint(direct_source[f"view_{view}"]).astype(np.int32)
            in_frame = (
                (contour_points[:, 0] >= 0) & (contour_points[:, 0] < width)
                & (contour_points[:, 1] >= 0) & (contour_points[:, 1] < height)
            )
            original_contour_mask = np.zeros((height, width), dtype=bool)
            original_contour_mask[
                contour_points[in_frame, 1], contour_points[in_frame, 0],
            ] = True
            if int(original_contour_mask.sum()) < 50:
                raise ValueError(f"Not enough original visible contour pixels for {slot}")
            source_scores = projected_boundary_metrics(original_contour_mask, observed)
            source_to_glb = projected_boundary_metrics(original_contour_mask, model_edge)
        with Image.open(annotated_path) as author_label:
            author_edges = np.asarray(
                author_label.convert("L").resize((width, height), Image.Resampling.NEAREST),
                dtype=np.uint8,
            ) > 127
        author_scores = projected_boundary_metrics(model_edge, author_edges)
        with Image.open(photo_path) as original:
            if original.mode != "RGB":
                original = original.convert("RGB")
            original_dimensions = list(original.size)
            resized_photo = original.resize((width, height), Image.Resampling.BILINEAR)
        pixels = np.asarray(resized_photo, dtype=np.uint8).copy()
        overlay = pixels.astype(np.float32)
        overlay[observed] = 0.3 * overlay[observed] + 0.7 * np.array([0, 216, 245])
        overlay[model_edge] = 0.3 * overlay[model_edge] + 0.7 * np.array([240, 60, 70])
        overlay[model_edge & observed] = np.array([255, 220, 0])
        output = Image.fromarray(np.clip(overlay, 0, 255).astype(np.uint8), "RGB")
        band = Image.new("RGB", (width, height + 38), "#fafafa")
        band.paste(output, (0, 38))
        draw = ImageDraw.Draw(band)
        draw.text((10, 10), f"{slot}  F1(4px)={scores['f1_tolerance_4px']:.3f}  mean distance={scores['symmetric_mean_distance_px']:.1f}px", fill="#171717")
        band.save(overlays_dir / f"view-{view}-{slot}.png")
        if original_contour_mask is not None:
            # Separate overlay avoids conflating source P_pred and GLB convex
            # hulls with two different definitions of a tooth boundary.
            source_overlay = pixels.astype(np.float32)
            source_overlay[observed] = (
                0.3 * source_overlay[observed] + 0.7 * np.array([0, 216, 245])
            )
            source_overlay[original_contour_mask] = np.array([54, 245, 65])
            source_band = Image.new("RGB", (width, height + 38), "#fafafa")
            source_band.paste(
                Image.fromarray(np.clip(source_overlay, 0, 255).astype(np.uint8), "RGB"),
                (0, 38),
            )
            ImageDraw.Draw(source_band).text(
                (10, 10),
                f"{slot}  ORIGINAL P_pred (green) vs inferred edges (cyan)  "
                f"F1(4px)={source_scores['f1_tolerance_4px']:.3f}",
                fill="#171717",
            )
            source_band.save(overlays_dir / f"source-view-{view}-{slot}.png")
            source_contact = source_band.copy()
            source_contact.thumbnail((510, 430), Image.Resampling.LANCZOS)
            original_contact_sheet.paste(
                source_contact, ((view % 3) * 520 + 5, (view // 3) * 450 + 5),
            )
        contact_image = band.copy()
        contact_image.thumbnail((510, 430), Image.Resampling.LANCZOS)
        contact_sheet.paste(contact_image, ((view % 3) * 520 + 5, (view // 3) * 450 + 5))

        ys, xs = np.where(model_edge)
        views.append({
            "slot": slot,
            "view_index": view,
            "public_photo_original_dimensions": original_dimensions,
            "resized_photo_and_edge_dimensions": [width, height],
            "source_visible_fdi_teeth": [int(FDI_ORDER[i]) for i in selected],
            "model_edge_bbox_xyxy": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())],
            "fraction_mesh_vertices_in_photo_frame": round(in_frame_projected / total_projected, 5),
            "against_photo_inferred_edges": scores,
            "original_source_contour_vs_inferred": source_scores,
            "original_source_contour_vs_GLB_convex_hull": source_to_glb,
            "direct_original_contour_points": int(len(direct_source[f"view_{view}"])) if direct_source else None,
            "against_original_author_annotations": {
                "f1_tolerance_4px": author_scores["f1_tolerance_4px"],
                "symmetric_mean_distance_px": author_scores["symmetric_mean_distance_px"],
            },
            "overlay_file": f"view-{view}-{slot}.png",
        })
    montage = overlays_dir / "five-view-projection-montage.png"
    contact_sheet.save(montage)
    if original_contact_sheet is not None:
        original_contact_sheet.save(overlays_dir / "five-source-contour-montage.png")
    summary = {
        "stage": "18C3D",
        "case": case,
        "input": "newly photo-fitted research GLB + matching H5 saved cameras + five original public photographs",
        "projection": "independent H5 camera matrix reprojection of exported GLB vertices",
        "rasterization_limit": "depth-sorted per-tooth convex hull boundaries; approximate silhouette, not ray-traced tooth-surface occlusion",
        "original_optimizer_contours": "P_pred direct final Stage-3 visible contour coordinates" if direct_source else "not_provided",
        "comparison_warning": "Source P_pred is a sparse point set, while the GLB boundary is a dense raster; F1/recall can depend on sampling density. Compare model-to-reference precision and distances alongside symmetric scores." if direct_source else None,
        "loss_metric": "4px/8px tolerance F1 and symmetric distance in resized-image pixels",
        "independence_limit": "same five published case photos used to optimize the geometry; inferred edge network and author annotations may overlap model training",
        "clinical_accuracy": "NOT_ESTABLISHED",
        "unseen_patient_generalization": "NOT_TESTED",
        "human_appearance_review": "REQUIRED",
        "median_f1_4px_against_inferred_edges": round(float(np.median([
            view["against_photo_inferred_edges"]["f1_tolerance_4px"] for view in views
        ])), 5),
        "median_original_source_f1_4px_against_inferred": round(float(np.median([
            view["original_source_contour_vs_inferred"]["f1_tolerance_4px"] for view in views
        ])), 5) if direct_source else None,
        "views": views,
    }
    report_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "stage": "18C3D",
        "measured_views": len(views),
        "median_f1_4px": summary["median_f1_4px_against_inferred_edges"],
        "clinical_accuracy": "NOT_ESTABLISHED",
    }))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--h5", type=Path, required=True)
    parser.add_argument("--glb", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--preview", type=Path, required=True)
    parser.add_argument("--research-stage", choices=("18B", "18C3C"), default="18B")
    parser.add_argument("--photo-upstream", type=Path)
    parser.add_argument("--photo-masks", type=Path)
    parser.add_argument("--projection-report", type=Path)
    parser.add_argument("--photo-overlays", type=Path)
    parser.add_argument("--original-contours", type=Path)
    parser.add_argument("--public-case", type=int, choices=(0, 1), default=0)
    args = parser.parse_args()
    inspect_case(args.h5, args.glb, args.manifest, args.report, args.preview, research_stage=args.research_stage)
    photo_arguments = (
        args.photo_upstream, args.photo_masks, args.projection_report, args.photo_overlays,
    )
    if args.original_contours is not None and not all(value is not None for value in photo_arguments):
        parser.error("--original-contours requires all five-photo comparison arguments")
    if any(value is not None for value in photo_arguments):
        if args.research_stage != "18C3C" or any(value is None for value in photo_arguments):
            parser.error("Five-view photo comparison requires 18C3C research geometry and all four photo paths")
        compare_fitted_to_five_public_photos(
            args.h5, args.glb, args.photo_upstream, args.photo_masks,
            args.public_case, args.projection_report, args.photo_overlays,
            original_contours=args.original_contours,
        )


if __name__ == "__main__":
    main()
