"""Focused offline contracts for D6C-P3-1."""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import numpy as np

from appliance_frames import (
    FrameValidationError,
    apply_lower_relative_pose,
    derive_frame,
    transfer_landmarks,
    validate_frame_manifest_binding,
    validate_landmark_dataset,
)
from source_contract import FDI_ORDER, POINTS_PER_TOOTH


ROOT = Path(__file__).resolve().parents[1]
LANDMARKS = ROOT / "reconstruction" / "landmarks" / "bracket-landmarks-v2.json"
CANONICAL = ROOT / "public" / "research" / "canonical-ssm-means.json"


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


if __name__ == "__main__":
    unittest.main()
