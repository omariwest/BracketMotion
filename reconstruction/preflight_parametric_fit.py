"""Task 18C3: test the ORIGINAL SJTU five-view optimizer in bounded stages.

This research-only probe consumes edge masks independently inferred from the
public SJTU photos. It loads statistical teeth priors and attempts the actual
EMOpt5Views initialization, camera fitting and optional per-tooth pose M-steps.
NO saved demo H5 is read, and no fake reconstructed result is produced on failure.

This is an optimizer feasibility check, not a clinically validated reconstruction.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

from source_contract import FDI_ORDER, POINTS_PER_TOOTH, UPSTREAM_COMMIT, UPSTREAM_PHOTO_SLOTS


def load_research_shape_priors(upstream: Path):
    """Load EXACT original mean/eigen pose priors with validated FDI ordering."""
    import numpy as np

    shape_root = upstream / "ssm" / "eigValVec"
    means = []
    std_eig = []
    principal = []
    for fdi in FDI_ORDER:
        meanfile = shape_root / f"meanAlignedPG_{fdi}.npy"
        eigfile = shape_root / f"eigVal_{fdi}.npy"
        vecfile = shape_root / f"eigVec_{fdi}.npy"
        for target in (meanfile, eigfile, vecfile):
            if not target.is_file():
                raise FileNotFoundError(f"Missing published research shape prior: {target.name}")
        means.append(np.load(meanfile))
        std_eig.append(np.sqrt(np.load(eigfile)))
        principal.append(np.load(vecfile))
    means = np.asarray(means, dtype=np.float32)
    std_eig = np.asarray(std_eig, dtype=np.float32)[:, np.newaxis, :10]
    principal = np.asarray(principal, dtype=np.float32)[..., :10]
    pose = np.load(upstream / "ssm" / "cpdGpParams" / "PoseCovMats.npy")
    scale = np.load(upstream / "ssm" / "cpdGpParams" / "ScaleCovMat.npy")
    if means.shape != (28, POINTS_PER_TOOTH, 3):
        raise ValueError(f"Invalid 28-tooth means shape {means.shape}")
    if std_eig.shape != (28, 1, 10) or principal.shape != (28, POINTS_PER_TOOTH * 3, 10):
        raise ValueError(f"Invalid SSM eigen-parameter dimensions: {std_eig.shape}, {principal.shape}")
    if pose.shape != (28, 6, 6) or scale.shape != (28, 28):
        raise ValueError(f"Invalid pose/scale prior dimensions: {pose.shape}, {scale.shape}")
    if not all(np.isfinite(x).all() for x in (means, std_eig, principal, pose, scale)):
        raise ValueError("Shape model contains invalid coordinates or parameters")
    return means, std_eig, principal, pose, scale


def read_inferred_masks(directory: Path, case: int):
    import numpy as np
    from PIL import Image

    masks = []
    pixel_counts = []
    for expected_index, (_slot, index) in enumerate(UPSTREAM_PHOTO_SLOTS):
        if index != expected_index:
            raise AssertionError("Upstream research view indices are no longer ordered")
        target = directory / f"edge-{case}-{index}.png"
        if not target.is_file():
            raise FileNotFoundError(f"Missing learned public-photo mask {target.name}")
        with Image.open(target) as image:
            if image.mode != "L":
                raise ValueError(f"Expected actual uint8 single-channel predicted mask: {target.name}")
            mask = np.asarray(image, dtype=np.uint8).copy()
        pixels = int(np.count_nonzero(mask))
        if mask.ndim != 2 or mask.shape[1] != 800 or pixels < 100:
            raise ValueError(f"Invalid inferred edge mask: {target.name}")
        masks.append(mask)
        pixel_counts.append(pixels)
    return masks, pixel_counts


def main():
    ap = argparse.ArgumentParser(description="Probe real optimizer initialization on five inferred public-photo masks")
    ap.add_argument("--upstream", required=True, type=Path)
    ap.add_argument("--masks", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--case", type=int, choices=(0, 1), default=0)
    ap.add_argument("--stage0-maxiter", type=int, default=0, help="Bounded stage-0 camera M-step; 0 retains E-step-only preflight")
    ap.add_argument("--stage0-passes", type=int, choices=(1, 3, 6), default=1, help="1 original pass (default), or 3/6 rollback-safe original camera E/M passes")
    ap.add_argument("--initial-relative-z", type=int, choices=(0, 3, 6), default=0, help="Original source frontal jaw-depth initialization candidates; default 0 preserves selected v108")
    ap.add_argument("--stage2-maxiter", type=int, default=0, help="Bounded stage-1/2 tooth pose M-steps; 0 keeps 18C3A behavior")
    ap.add_argument("--stage3-maxiter", type=int, default=0, help="Bounded original tooth shape M-step; requires stage-2")
    ap.add_argument("--fitted-h5", type=Path, help="Newly computed research H5; only with stage-3 enabled")
    ap.add_argument("--original-contours-out", type=Path, help="Optional original optimizer P_pred coordinates (public case only)")
    ap.add_argument("--pose-shape-cycles", type=int, choices=(0, 1, 2), default=0, help="Extra original alternating pose/shape E/M cycles after baseline; 0 keeps previously verified output")
    args = ap.parse_args()
    if args.stage0_maxiter not in (0, 2, 3, 4, 5, 15):
        ap.error("--stage0-maxiter must be 0, 2-5, or the bounded 15-iteration research probe")
    if args.stage0_passes > 1 and not args.stage0_maxiter:
        ap.error("Repeated camera E/M requires --stage0-maxiter")
    if args.stage2_maxiter not in (0, 2, 3, 4, 5, 20) or (args.stage2_maxiter and not args.stage0_maxiter):
        ap.error("--stage2-maxiter requires stage-0 fitting and must be 2-5 or 20 research iterations")
    if args.stage3_maxiter not in (0, 3, 5, 8, 20) or bool(args.stage3_maxiter) != bool(args.fitted_h5):
        ap.error("--stage3-maxiter 3/5/8/20 requires --fitted-h5; neither is allowed alone")
    if args.stage3_maxiter and not args.stage2_maxiter:
        ap.error("--stage3-maxiter requires stage-2 tooth-pose optimization")
    if args.original_contours_out and not args.stage3_maxiter:
        ap.error("--original-contours-out requires a newly fitted stage-3 model")
    if args.pose_shape_cycles and not args.stage3_maxiter:
        ap.error("--pose-shape-cycles requires Stage-3 photo fitting")

    upstream = args.upstream.resolve()
    if not (upstream / "emopt5views.py").is_file():
        ap.error("Pinned public source checkout with emopt5views.py is required")
    # The original project's const.py uses source-relative paths on import.
    os.chdir(upstream)
    sys.path.insert(0, str(upstream))

    import numpy as np
    import scipy
    import open3d as o3d
    from const import PHOTO_TYPES, TOOTH_EXIST_MASK, VISIBLE_MASKS
    from emopt5views import EMOpt5Views

    t0 = time.perf_counter()
    masks, counts = read_inferred_masks(args.masks.resolve(), args.case)
    means, std_eig, principal, pose, scale = load_research_shape_priors(upstream)
    np.random.seed(0)
    normals = EMOpt5Views.computePointNormals(means)
    if normals.shape != means.shape or not np.isfinite(normals).all():
        raise ValueError("SSM tooth normals invalid")

    case_mask = TOOTH_EXIST_MASK[str(args.case)]
    if len(case_mask) != 28 or not bool(np.all(case_mask)):
        raise ValueError("The published case must have the default 28-tooth presence mask")
    # Original class, original five-camera geometry and original edge observations.
    em = EMOpt5Views(
        masks, PHOTO_TYPES, VISIBLE_MASKS, case_mask,
        means, normals, std_eig, principal, pose, scale,
        1.1463183505325343, 0.13909168140778128,
    )
    if len(em.P_true) != 5 or any(len(x) < 100 for x in em.P_true):
        raise ValueError("Original optimizer did not import all five learned edges")
    # Single original-author jaw-depth initialization candidate, no grid search.
    # The flag defaults to 0 and preserves our verified v108 behavior.
    if args.initial_relative_z:
        em.assignValue2RelaPoseParamByName("rela.t.z", float(args.initial_relative_z))
    em.expectation_step_5Views(-1, verbose=False)
    losses = [float(x) for x in em.loss_expectation_step]
    total = float(em.get_e_loss())
    if len(losses) != 5 or not np.isfinite(losses).all() or not np.isfinite(total) or total <= 0:
        raise ValueError(f"Initial five-view optimizer loss was not finite: {losses}")

    stage0 = None
    if args.stage0_maxiter:
        # The original research sequence begins with stage 0: camera/arch-pose fitting.
        # This intentionally CANNOT be described as a newly fitted tooth shape/mesh.
        before = {key: value.copy() for key, value in em.get_current_e_step_result().items()}
        teeth_before = em.X_trans.copy()
        best_camera_e = total
        best_camera_state = before
        camera_passes = []
        m_loss = float("nan")
        for pass_index in range(args.stage0_passes):
            # The pinned upstream routine alternates a bounded M-step with
            # a fresh E-step. Preserve only improved, finite fitted cameras.
            em.maximization_step_5Views(
                stage=0, step=-1, maxiter=args.stage0_maxiter, verbose=False
            )
            m_loss = float(em.loss_maximization_step)
            em.expectation_step_5Views(stage=0, verbose=False)
            candidate_e = float(em.get_e_loss())
            if not np.isfinite([m_loss, candidate_e]).all() or candidate_e <= 0:
                raise ValueError("Repeated original camera optimizer produced nonfinite loss")
            accepted = bool(candidate_e < best_camera_e)
            camera_passes.append({
                "pass": pass_index + 1,
                "maxiter": args.stage0_maxiter,
                "m_loss": m_loss,
                "e_loss": candidate_e,
                "accepted": accepted,
            })
            if not accepted:
                em.load_e_step_result_from_dict(best_camera_state)
                em.expectation_step_5Views(stage=0, verbose=False)
                break
            best_camera_e = candidate_e
            best_camera_state = {
                key: value.copy() for key, value in em.get_current_e_step_result().items()
            }
        em.load_e_step_result_from_dict(best_camera_state)
        em.expectation_step_5Views(stage=0, verbose=False)
        post_e_loss = float(em.get_e_loss())
        changes = {
            key: float(np.max(np.abs(value - before[key])))
            for key, value in em.get_current_e_step_result().items()
        }
        camera_keys = ("np_ex_rxyz", "np_ex_txyz", "np_focLth", "np_dpix", "np_u0", "np_v0", "np_rela_rxyz", "np_rela_txyz")
        camera_change = max(changes[key] for key in camera_keys)
        tooth_change = float(np.max(np.abs(em.X_trans - teeth_before)))
        if not np.isfinite([m_loss, post_e_loss, *changes.values(), tooth_change]).all() or post_e_loss <= 0:
            raise ValueError("Stage-0 M-step returned nonfinite optimization results")
        if camera_change <= 1e-8:
            raise ValueError("Stage-0 M-step did not update any camera/relative-arch parameter")
        if tooth_change > 1e-7:
            raise ValueError("Stage-0 camera-only probe unexpectedly changed tooth geometry")
        stage0 = {
            "maxiter": args.stage0_maxiter,
            "passes_requested": args.stage0_passes,
            "camera_passes_attempted": camera_passes,
            "maximization_loss": m_loss,
            "expectation_loss_after": post_e_loss,
            "expectation_loss_delta": post_e_loss - total,
            "parameter_max_abs_changes": changes,
            "camera_or_relative_arch_parameters_updated": True,
            "tooth_geometry_changed": False,
            "tooth_optimization": "not_run",
            "shape_optimization": "not_run",
        }

    stage2 = None
    if args.stage2_maxiter:
        # Follow the original stage order. Try one bounded row-scale proposal first,
        # reverting it if the five-view objective gets worse.
        stage0_state = {
            key: value.copy() for key, value in em.get_current_e_step_result().items()
        }
        row_loss_before = float(em.get_e_loss())
        em.maximization_step_5Views(stage=1, step=-1, maxiter=args.stage2_maxiter, verbose=False)
        row_m_loss = float(em.loss_maximization_step)
        em.expectation_step_5Views(stage=1, verbose=False)
        row_e_loss = float(em.get_e_loss())
        if not np.isfinite([row_m_loss, row_e_loss]).all():
            raise ValueError("Stage-1 arch scaling returned nonfinite losses")
        row_accepted = bool(row_e_loss < row_loss_before and np.all(em.rowScaleXZ > 0))
        if row_accepted:
            em.anistropicRowScale2ScalesAndTransVecs()
        else:
            em.load_e_step_result_from_dict(stage0_state)
        em.expectation_step_5Views(stage=2, verbose=False)

        # A changed camera cannot count as tooth fitting. Use the stage-2
        # pre-pose point cloud and 28 FDI tooth states as the comparison.
        pose_start = em.X_trans.copy()
        pose_initial_loss = float(em.get_e_loss())
        best_state = {
            key: value.copy() for key, value in em.get_current_e_step_result().items()
        }
        best_e_loss = pose_initial_loss
        step_reports = []
        for step, name in ((1, "translation"), (2, "rotation"), (3, "scale")):
            em.maximization_step_5Views(
                stage=2, step=step, maxiter=args.stage2_maxiter, verbose=False
            )
            proposed_m_loss = float(em.loss_maximization_step)
            em.expectation_step_5Views(stage=2, verbose=False)
            proposed_e_loss = float(em.get_e_loss())
            if not np.isfinite([proposed_m_loss, proposed_e_loss]).all():
                raise ValueError(f"Stage-2 {name} M-step returned nonfinite losses")
            if not np.isfinite(em.X_trans).all():
                raise ValueError(f"Stage-2 {name} produced nonfinite tooth coordinates")
            proposed_state = em.get_current_e_step_result()
            valid_scales = bool(np.all(proposed_state["np_scales"] > 0))
            accepted = bool(valid_scales and proposed_e_loss < best_e_loss)
            step_reports.append({
                "step": step,
                "parameter_group": name,
                "maxiter": args.stage2_maxiter,
                "m_loss": proposed_m_loss,
                "e_loss": proposed_e_loss,
                "accepted_for_lower_e_loss": accepted,
                "positive_tooth_scales": valid_scales,
            })
            if accepted:
                best_e_loss = proposed_e_loss
                best_state = {key: value.copy() for key, value in proposed_state.items()}
            else:
                em.load_e_step_result_from_dict(best_state)
                em.expectation_step_5Views(stage=2, verbose=False)

        # Resolve accepted pose once from the actual original 3D transform.
        em.load_e_step_result_from_dict(best_state)
        em.expectation_step_5Views(stage=2, verbose=False)
        centroid_before = pose_start.mean(axis=1)
        centroid_after = em.X_trans.mean(axis=1)
        centroids_moved = np.linalg.norm(centroid_after - centroid_before, axis=1)
        point_changes = np.max(np.linalg.norm(em.X_trans - pose_start, axis=2), axis=1)
        rotations = np.linalg.norm(em.rotVecXYZs, axis=1)
        scale_changes = np.abs(em.scales - 1.0)
        if em.X_trans.shape != (28, POINTS_PER_TOOTH, 3):
            raise ValueError(f"Unexpected optimized 3D tooth array shape {em.X_trans.shape}")
        if not np.isfinite(
            np.concatenate([centroids_moved, point_changes, rotations, scale_changes])
        ).all():
            raise ValueError("Optimized tooth-pose measurements are invalid")
        if not np.allclose(em.featureVec, 0.0, atol=1e-9):
            raise ValueError("Shape coefficients unexpectedly changed in pose-only task")
        moved_count = int(np.count_nonzero(point_changes > 1e-5))
        if moved_count < 1 or best_e_loss >= pose_initial_loss:
            raise ValueError(
                "Original bounded pose optimization did not produce an accepted "
                "FDI-tooth movement with improved five-view loss"
            )
        stage2 = {
            "stage1": {
                "bounded_maxiter": args.stage2_maxiter,
                "m_loss": row_m_loss,
                "e_loss_before": row_loss_before,
                "e_loss_after_proposal": row_e_loss,
                "accepted": row_accepted,
            },
            "stage2": {
                "bounded_maxiter_per_step": args.stage2_maxiter,
                "e_loss_before": pose_initial_loss,
                "e_loss_after": best_e_loss,
                "step_proposals": step_reports,
                "changed_teeth": moved_count,
                "largest_point_displacement_source_units": float(point_changes.max()),
                "largest_centroid_displacement_source_units": float(centroids_moved.max()),
                "shape_deformation": "not_run",
                "geometry_export": "not_run",
                "distance_units": "upstream_native_uncalibrated",
                "teeth_by_fdi": [
                    {
                        "fdi": str(fdi),
                        "max_point_change": float(point_changes[i]),
                        "centroid_displacement": float(centroids_moved[i]),
                        "rotation_vector_radians": float(rotations[i]),
                        "scale_deviation_from_one": float(scale_changes[i]),
                    }
                    for i, fdi in enumerate(FDI_ORDER)
                ],
            },
        }

    stage3 = None
    if args.stage3_maxiter:
        # Original method optimizes 28 independent 10-component statistical
        # tooth shapes. The preceding accepted tooth poses are preserved.
        pose_only = em.X_trans.copy()
        shape_loss_before = float(em.get_e_loss())
        em.maximization_step_5Views(
            stage=3, step=-1, maxiter=args.stage3_maxiter, verbose=False
        )
        shape_m_loss = float(em.loss_maximization_step)
        em.expectation_step_5Views(stage=3, verbose=False)
        shape_loss_after = float(em.get_e_loss())
        pose_shape_probe = None
        if args.pose_shape_cycles:
            # The pinned author's run_emopt alternates rotation, scale,
            # shape, translation, then a Stage-3 E-step (main.py).
            # Keep the selected three-pass camera INITIALIZATION unchanged;
            # original pose/shape M-steps may also jointly refine cameras.
            baseline_cycle_loss = shape_loss_after
            best_cycle_e = baseline_cycle_loss
            best_cycle_state = {
                key: value.copy() for key, value in em.get_current_e_step_result().items()
            }
            cycle_records = []
            for cycle in range(args.pose_shape_cycles):
                for stage, step in ((2, 2), (2, 3), (3, -1), (2, 1)):
                    em.maximization_step_5Views(
                        stage=stage, step=step,
                        maxiter=(args.stage3_maxiter if stage == 3 else args.stage2_maxiter),
                        verbose=False,
                    )
                em.expectation_step_5Views(stage=3, verbose=False)
                candidate_e = float(em.get_e_loss())
                valid_geometry = (
                    em.X_trans.shape == (28, POINTS_PER_TOOTH, 3)
                    and np.isfinite(em.X_trans).all()
                    and np.isfinite(em.featureVec).all()
                    and np.isfinite(em.scales).all()
                    and np.all(em.scales > 0)
                )
                if not np.isfinite(candidate_e) or not valid_geometry:
                    raise ValueError("Original alternating E/M produced invalid model geometry/loss")
                accepted = bool(candidate_e < best_cycle_e - 1e-9)
                cycle_records.append({
                    "cycle": cycle + 1,
                    "candidate_e_loss": candidate_e,
                    "accepted_for_lower_e_loss": accepted,
                })
                if not accepted:
                    em.load_e_step_result_from_dict(best_cycle_state)
                    em.expectation_step_5Views(stage=3, verbose=False)
                    break
                best_cycle_e = candidate_e
                best_cycle_state = {
                    key: value.copy() for key, value in em.get_current_e_step_result().items()
                }
            em.load_e_step_result_from_dict(best_cycle_state)
            em.expectation_step_5Views(stage=3, verbose=False)
            shape_loss_after = float(em.get_e_loss())
            pose_shape_probe = {
                "requested_additional_cycles": args.pose_shape_cycles,
                "attempted_cycles": cycle_records,
                "accepted_cycles": sum(int(item["accepted_for_lower_e_loss"]) for item in cycle_records),
                "baseline_e_loss": baseline_cycle_loss,
                "selected_e_loss": shape_loss_after,
                "authors_original_order": "rotation_scale_shape_translation_then_E",
                "camera_initialization": "selected_three_pass_stage0",
                "camera_during_joint_optimization": "may_change_as_in_original_M_step",
                "fidelity_selection": "PENDING_five_photo_comparison",
            }
        coef = em.featureVec.copy()
        shape_delta = np.max(
            np.linalg.norm(em.X_trans - pose_only, axis=2), axis=1
        )
        deformed_count = int(np.count_nonzero(shape_delta > 1e-6))
        if not np.isfinite([shape_m_loss, shape_loss_after, *shape_delta]).all():
            raise ValueError("Original stage-3 M/E objective or geometry is nonfinite")
        if em.X_trans.shape != (28, POINTS_PER_TOOTH, 3) or not np.isfinite(coef).all():
            raise ValueError("Stage-3 feature vectors or FDI tooth coordinates invalid")
        if shape_loss_after >= shape_loss_before:
            raise ValueError(
                "Stage-3 shape fit did not improve five-view objective; "
                "do not export rejected teeth"
            )
        if deformed_count < 1 or float(np.max(np.abs(coef))) <= 1e-8:
            raise ValueError("Stage-3 did not deform an actual FDI tooth")
        if args.fitted_h5.exists():
            raise FileExistsError("Refusing to overwrite an existing H5 model")
        # The ORIGINAL research writer now saves NEW geometry produced by
        # this five-photo optimization run, never a published demo-result H5.
        em.saveDemo2H5(str(args.fitted_h5))
        import h5py
        from export_emopt import load_saved_reconstruction
        upper, lower = load_saved_reconstruction(args.fitted_h5)
        saved = np.concatenate((upper, lower), axis=0)
        with h5py.File(args.fitted_h5, "r") as saved_h5:
            saved_features = np.asarray(saved_h5["EMOPT"]["FEATURE_VEC"])
        if not np.allclose(saved, em.X_trans, atol=1e-8, rtol=1e-8):
            raise ValueError("Generated H5 tooth positions differ from optimizer output")
        if not np.allclose(saved_features, coef, atol=1e-8, rtol=1e-8):
            raise ValueError("Generated H5 shape coefficients differ from fitted parameters")
        if args.original_contours_out:
            # The upstream optimizer already computed these *visible* contour
            # pixel coordinates during its final Stage 3 expectation step.
            # Preserve them exactly, with no ConvexHull/GLB rasterization.
            original_points = {}
            for view_index, contour in enumerate(em.P_pred):
                points = np.asarray(contour, dtype=float)
                if points.ndim != 2 or points.shape[1] != 2 or len(points) < 50:
                    raise ValueError(f"Original visible contour missing for view {view_index}")
                if not np.isfinite(points).all():
                    raise ValueError(f"Nonfinite original contour in view {view_index}")
                original_points[f"view_{view_index}"] = points
            if len(original_points) != 5 or args.original_contours_out.exists():
                raise ValueError("Missing source view or existing contour output")
            args.original_contours_out.parent.mkdir(parents=True, exist_ok=True)
            np.savez_compressed(args.original_contours_out, **original_points)
        stage3 = {
            "bounded_maxiter": args.stage3_maxiter,
            "m_loss": shape_m_loss,
            "e_loss_before": shape_loss_before,
            "e_loss_after": shape_loss_after,
            "independent_fdi_teeth": 28,
            "number_of_shape_deformed_teeth": deformed_count,
            "shape_coefficient_max_abs": float(np.max(np.abs(coef))),
            "max_fitted_surface_point_change_native_units": float(np.max(shape_delta)),
            "per_fdi_max_point_shape_change_native_units": {
                str(fdi): float(shape_delta[i]) for i, fdi in enumerate(FDI_ORDER)
            },
            "source_geometry": "newly_fitted_from_original_public_five_photo_masks",
            "shape_model": "pinned_original_emopt_statistical_teeth",
            "h5_output": args.fitted_h5.name,
            "geometry_units": "unknown_upstream_native",
            "independent_clinical_accuracy": "not_assessed",
            "convergence": "not_established_bounded_m_step",
            "pose_shape_cycle_probe": pose_shape_probe,
            "original_visible_contours": "saved_five_views" if args.original_contours_out else "not_requested",
        }

    report = {
        "stage": "18C2_original_optimizer_initial_expectation_only",
        "source_commit": UPSTREAM_COMMIT,
        "source_images": "public_original_case_images",
        "edge_input": "actual_pretrained_network_predictions_from_18C1",
        "case": str(args.case),
        "input_edge_pixels": counts,
        "modeled_teeth": em.numTooth,
        "shape_model": [int(v) for v in means.shape],
        "initial_loss_by_view": losses,
        "initial_total_loss": total,
        "source_initial_relative_z": args.initial_relative_z,
        "elapsed_seconds": round(time.perf_counter() - t0, 3),
        "full_parametric_optimization": "not_run",
        "3d_output": "not_generated",
        "clinical_accuracy": "not_established",
    }
    if stage0 is not None:
        report["stage"] = "18C3A_original_bounded_stage0_camera_optimization"
        report["stage0_probe"] = stage0
    if stage2 is not None:
        report["stage"] = "18C3B_original_bounded_fdi_tooth_pose_optimization"
        report["stage2_probe"] = stage2
    if stage3 is not None:
        report["stage"] = "18C3C_new_photo_derived_fdi_tooth_shape_and_h5"
        report["stage3_probe"] = stage3
        report["3d_output"] = "newly_calculated_H5_GLB_export_separate"
        report["full_parametric_optimization"] = "bounded_initial_pass_not_full_convergence"
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps({
        "initial_five_view_loss": total,
        "modeled_teeth": em.numTooth,
        "elapsed_seconds": report["elapsed_seconds"],
        "FULL_3D_RECONSTRUCTION": "RESEARCH_H5_ONLY_NOT_CLINICALLY_VALIDATED" if stage3 is not None else "NOT_YET_RUN",
        "stage0_camera_optimization": "PASSED" if stage0 is not None else "NOT_RUN",
        "stage2_tooth_pose_optimization": "PASSED" if stage2 is not None else "NOT_RUN",
        "changed_fdi_teeth": stage2["stage2"]["changed_teeth"] if stage2 is not None else 0,
        "shape_deformed_fdi_teeth": stage3["number_of_shape_deformed_teeth"] if stage3 is not None else 0,
        "new_h5_created": bool(stage3),
    }))


if __name__ == "__main__":
    main()
