"""Focused offline contracts for D6C-P3-1."""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
import trimesh

from appliance_frames import (
    GEOMETRIC_MATCH_THRESHOLD,
    FrameValidationError,
    apply_lower_relative_pose,
    load_h5_world_clouds,
    validate_glb_geometry,
    derive_frame,
    transfer_landmarks,
    validate_landmark_directions,
    validate_frame_manifest_binding,
    validate_landmark_dataset,
)
from source_contract import FDI_ORDER, POINTS_PER_TOOTH, tooth_structure_id


ROOT = Path(__file__).resolve().parents[1]
LANDMARKS = ROOT / "reconstruction" / "landmarks" / "bracket-landmarks-v2.json"
CANONICAL = ROOT / "public" / "research" / "canonical-ssm-means.json"
PREVIEW = ROOT / "public" / "appliance-preview"


class ApplianceFrameTests(unittest.TestCase):
    def test_dataset_integrity_and_complete_coverage(self):
        dataset = validate_landmark_dataset(LANDMARKS, CANONICAL)
        self.assertEqual(tuple(dataset.by_fdi), FDI_ORDER)
        self.assertEqual(len(dataset.by_fdi), 28)
        for fdi, records in dataset.by_fdi.items():
            self.assertEqual(set(records), {"O", "G", "M", "D", "BG"} if fdi % 10 >= 6 else {"O", "G", "M", "D"})
            for record in records.values():
                self.assertEqual(len(record["patch_point_indices"]), 10)
                self.assertEqual(len(set(record["patch_point_indices"])), 10)
                self.assertIn(record["center_point_index"], record["patch_point_indices"])

    def test_transfer_averages_exact_patch_without_label_swaps(self):
        cloud = np.zeros((POINTS_PER_TOOTH, 3), dtype=float)
        cloud[4] = [4, 0, 0]
        cloud[9] = [9, 0, 0]
        record = {"O": {"patch_point_indices": [4, 9] + list(range(10, 18))}}
        marks = transfer_landmarks(11, cloud, record)
        expected = cloud[[4, 9] + list(range(10, 18))].mean(axis=0)
        self.assertTrue(np.allclose(marks["O"], expected))

    def test_all_teeth_produce_orthogonal_frames(self):
        dataset = validate_landmark_dataset(LANDMARKS, CANONICAL)
        rng = np.random.default_rng(11)
        for fdi, records in dataset.by_fdi.items():
            cloud = rng.normal(size=(POINTS_PER_TOOTH, 3))
            marks = transfer_landmarks(fdi, cloud, records)
            # Use a stable synthetic frame for direction checks; transfer is tested above.
            marks = {"O": np.array([0., 1., 0.]), "G": np.array([0., -1., 0.]),
                     "M": np.array([-1., 0., 0.]), "D": np.array([1., 0., 0.])}
            if fdi % 10 >= 6:
                marks["BG"] = np.array([0., 0., 0.])
            frame = derive_frame(fdi, marks, cloud)
            basis = [frame["long_axis"], frame["mesiodistal"], frame["facial"]]
            self.assertTrue(np.allclose(np.asarray(basis) @ np.asarray(basis).T, np.eye(3), atol=1e-6))
            self.assertGreater(float(np.dot(frame["mesiodistal"], marks["D"] - marks["M"])), 0.99)

    def test_lower_pose_is_applied_once(self):
        points = np.array([[[1., 2., 3.]]])
        rotation = np.array([[0., -1., 0.], [1., 0., 0.], [0., 0., 1.]])
        translation = np.array([10., 20., 30.])
        transformed = apply_lower_relative_pose(points, rotation, translation)
        self.assertTrue(np.allclose(transformed, [[[12., 19., 33.]]]))
        with self.assertRaises(FrameValidationError):
            apply_lower_relative_pose(points, rotation * 2, translation)

    def test_invalid_landmark_and_mismatched_manifest_are_rejected(self):
        dataset = json.loads(LANDMARKS.read_text(encoding="utf-8"))
        dataset["teeth"][0]["landmarks"][0]["patch_point_indices"] = [0] * 10
        with tempfile.TemporaryDirectory() as directory:
            bad = Path(directory) / "bad.json"
            bad.write_text(json.dumps(dataset), encoding="utf-8")
            with self.assertRaises(FrameValidationError):
                validate_landmark_dataset(bad, CANONICAL)
            glb = Path(directory) / "case.glb"
            manifest = Path(directory) / "case.appliance-frames.json"
            glb.write_bytes(b"glTF-test")
            manifest.write_text(json.dumps({
                "schema": "bracketmotion-appliance-frames-v1",
                "glb_sha256": "wrong", "landmarks_sha256": "wrong",
                "fdi_order": [str(fdi) for fdi in FDI_ORDER],
                "teeth": [{} for _ in FDI_ORDER],
                "upstream_commit": "4754279119ae871579b31877b2b24a308c73fc6d",
            }), encoding="utf-8")
            with self.assertRaises(FrameValidationError):
                validate_frame_manifest_binding(manifest, glb, LANDMARKS)

    def test_checked_out_landmarks_are_the_ones_the_published_manifests_record(self):
        # Fails on a checkout that rewrote the file's line endings; see .gitattributes.
        self.assertNotIn(b"\r", LANDMARKS.read_bytes())
        for case in ("case0", "case1"):
            validate_frame_manifest_binding(
                PREVIEW / f"{case}.appliance-frames.json", PREVIEW / f"{case}.glb", LANDMARKS)

    def test_altered_landmark_bytes_are_rejected(self):
        original = LANDMARKS.read_bytes()
        digit = next(index for index, byte in enumerate(original) if byte == ord("1"))
        altered = {
            "line endings": original.replace(b"\n", b"\r\n"),
            "one digit": original[:digit] + b"2" + original[digit + 1:],
            "trailing space": original + b" ",
        }
        with tempfile.TemporaryDirectory() as directory:
            copy = Path(directory) / LANDMARKS.name
            for name, data in altered.items():
                with self.subTest(name):
                    self.assertNotEqual(data, original)
                    copy.write_bytes(data)
                    with self.assertRaisesRegex(FrameValidationError, "landmark dataset"):
                        validate_frame_manifest_binding(
                            PREVIEW / "case1.appliance-frames.json", PREVIEW / "case1.glb", copy)

    def test_synthetic_geometry_binding_is_always_running(self):
        rng = np.random.default_rng(7)
        clouds = []
        scene = trimesh.Scene()
        for index, fdi in enumerate(FDI_ORDER):
            cloud = rng.normal(loc=[index * 4.0, 0.0, 0.0], scale=0.02, size=(POINTS_PER_TOOTH, 3))
            clouds.append(cloud)
            mesh = trimesh.Trimesh(vertices=cloud[:8], faces=[[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]], process=False)
            name = tooth_structure_id(fdi)
            scene.add_geometry(mesh, node_name=name, geom_name=name)
        with tempfile.TemporaryDirectory() as directory:
            glb = Path(directory) / "synthetic.glb"
            glb.write_bytes(scene.export(file_type="glb"))
            result = validate_glb_geometry(glb, clouds)
            self.assertEqual(len(result["teeth"]), 28)
            self.assertLessEqual(max(item["median_nearest_distance"] for item in result["teeth"]), GEOMETRIC_MATCH_THRESHOLD)

    def test_real_case_pairs_pass_geometric_binding(self):
        try:
            import h5py  # noqa: F401
        except ImportError:
            self.skipTest("h5py is unavailable")
        output = ROOT / "reconstruction" / "outputs" / "d6c-p3-1R1-appliance-frame-export"
        if not output.exists():
            self.skipTest("generated research pairs are unavailable")
        for case, h5_name in (("case1", "demo-tag=1.h5"), ("case0", "demo-tag=0.h5")):
            manifest = output / f"{case}.appliance-frames.json"
            glb = output / f"{case}.glb"
            h5 = ROOT / "reconstruction" / "upstream" / h5_name
            if not all(path.is_file() for path in (manifest, glb, h5)):
                self.skipTest(f"{case} generated research pair is unavailable")
            bound = validate_frame_manifest_binding(manifest, glb, LANDMARKS, h5)
            self.assertTrue(all(item["passed"] for item in bound["geometric_validation"]["teeth"]))

    def test_real_case_wrong_missing_and_double_pose_are_rejected(self):
        try:
            import h5py
        except ImportError:
            self.skipTest("h5py is unavailable")
        output = ROOT / "reconstruction" / "outputs" / "d6c-p3-1R1-appliance-frame-export"
        h5_dir = ROOT / "reconstruction" / "upstream"
        needed = (output / "case1.glb", h5_dir / "demo-tag=1.h5", h5_dir / "demo-tag=0.h5")
        if not all(path.is_file() for path in needed):
            self.skipTest("generated research pairs or H5 fits are unavailable")
        case1_glb, case1_h5, case0_h5 = needed
        with self.assertRaises(FrameValidationError):
            validate_glb_geometry(case1_glb, load_h5_world_clouds(case0_h5, True))
        with self.assertRaises(FrameValidationError):
            validate_glb_geometry(case1_glb, load_h5_world_clouds(case1_h5, False))
        raw = load_h5_world_clouds(case1_h5, False)
        with h5py.File(case1_h5, "r") as handle:
            group = handle["EMOPT"]
            posed_lower = apply_lower_relative_pose(np.asarray(raw[14:]), group["RELA_R"][:], group["RELA_T"][:])
            double_lower = apply_lower_relative_pose(posed_lower, group["RELA_R"][:], group["RELA_T"][:])
        with self.assertRaises(FrameValidationError):
            validate_glb_geometry(case1_glb, raw[:14] + list(double_lower))

    def test_canonical_direction_regression_and_reversed_negative_cases(self):
        dataset = validate_landmark_dataset(LANDMARKS, CANONICAL)
        with open(CANONICAL, encoding="utf-8") as handle:
            canonical_payload = json.load(handle)
        canonical = {int(tooth["fdi"]): np.asarray(tooth["points"], dtype=float) for tooth in canonical_payload["teeth"]}
        results = {}
        for fdi, records in dataset.by_fdi.items():
            marks = transfer_landmarks(fdi, canonical[fdi], records)
            results[fdi] = validate_landmark_directions(fdi, marks, canonical)
            self.assertTrue(results[fdi]["og_gingival"], f"FDI {fdi} O->G is not gingival")
            self.assertTrue(results[fdi]["md_distal"], f"FDI {fdi} M->D is not distal")
        facial_failures = [fdi for fdi, result in results.items() if not result["facial_outward"]]
        self.assertEqual(facial_failures, [])

        reversed_og = transfer_landmarks(11, canonical[11], dataset.by_fdi[11])
        reversed_og["O"], reversed_og["G"] = reversed_og["G"], reversed_og["O"]
        with self.assertRaises(FrameValidationError):
            validate_landmark_directions(11, reversed_og, canonical, raise_on_failure=True)
        reversed_md = transfer_landmarks(21, canonical[21], dataset.by_fdi[21])
        reversed_md["M"], reversed_md["D"] = reversed_md["D"], reversed_md["M"]
        with self.assertRaises(FrameValidationError):
            validate_landmark_directions(21, reversed_md, canonical, raise_on_failure=True)


if __name__ == "__main__":
    unittest.main()
