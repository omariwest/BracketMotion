"""Small research-only contracts for D6C-P2 landmark transfer."""
from __future__ import annotations

import unittest

import numpy as np

from landmark_transfer_proof import frame_for, outer_buccal_support, transfer_marks


class LandmarkTransferTests(unittest.TestCase):
    def test_only_confirmed_teeth_swap_og_centroids(self):
        cloud = np.array([[1.0, 0.0, 0.0], [2.0, 0.0, 0.0], [8.0, 0.0, 0.0], [9.0, 0.0, 0.0]])
        patches = {"O": [0, 1], "G": [2, 3], "M": [0], "D": [3]}
        corrected = transfer_marks(11, cloud, patches)
        untouched = transfer_marks(13, cloud, patches)
        self.assertTrue(np.allclose(corrected["O"], [8.5, 0.0, 0.0]))
        self.assertTrue(np.allclose(corrected["G"], [1.5, 0.0, 0.0]))
        self.assertTrue(np.allclose(untouched["O"], [1.5, 0.0, 0.0]))
        self.assertTrue(np.allclose(untouched["G"], [8.5, 0.0, 0.0]))

    def test_frame_is_orthonormal_and_uses_landmark_centroids(self):
        cloud = np.array([
            [-1.0, -1.0, 0.0], [1.0, -1.0, 0.0],
            [-1.0, 1.0, 0.0], [1.0, 1.0, 0.0],
        ])
        marks = {
            "O": np.array([0.0, 1.0, 0.0]),
            "G": np.array([0.0, -1.0, 0.0]),
            "M": np.array([-1.0, 0.0, 0.0]),
            "D": np.array([1.0, 0.0, 0.0]),
        }
        frame = frame_for(11, marks, cloud)
        self.assertTrue(np.allclose(frame["long_axis"], [0.0, -1.0, 0.0]))
        self.assertAlmostEqual(float(np.dot(frame["long_axis"], frame["mesiodistal"])), 0.0, places=6)
        self.assertAlmostEqual(float(np.dot(frame["long_axis"], frame["facial"])), 0.0, places=6)
        self.assertAlmostEqual(float(np.linalg.norm(frame["long_axis"])), 1.0, places=6)
        self.assertAlmostEqual(float(np.linalg.norm(frame["mesiodistal"])), 1.0, places=6)
        self.assertAlmostEqual(float(np.linalg.norm(frame["facial"])), 1.0, places=6)

    def test_molar_bg_moves_proposed_fa_without_replacing_landmarks(self):
        cloud = np.zeros((4, 3), dtype=float)
        marks = {
            "O": np.array([0.0, 1.0, 0.0]), "G": np.array([0.0, -1.0, 0.0]),
            "M": np.array([-1.0, 0.0, 0.0]), "D": np.array([1.0, 0.0, 0.0]),
            "BG": np.array([0.0, 0.0, 2.0]),
        }
        frame = frame_for(16, marks, cloud)
        self.assertTrue(np.allclose(frame["BG"], marks["BG"]))
        self.assertTrue(np.allclose(frame["fa"], np.array([0.0, 0.0, 1.0])))

    def test_outer_buccal_support_is_selected_from_local_crown_surface(self):
        cloud = np.array([
            [-1.0, -1.0, 1.0], [0.0, -1.0, 2.0], [1.0, -1.0, 1.0],
            [-1.0, 1.0, 1.0], [0.0, 1.0, 2.0], [1.0, 1.0, 1.0],
        ])
        frame = {"O": np.array([0.0, 1.0, 0.0]), "G": np.array([0.0, -1.0, 0.0]),
                 "BG": np.array([0.0, 0.0, 1.0]), "long_axis": np.array([0.0, 1.0, 0.0]),
                 "mesiodistal": np.array([1.0, 0.0, 0.0]), "facial": np.array([0.0, 0.0, 1.0]),
                 "fa": np.array([0.0, 0.0, 1.0])}
        self.assertTrue(np.allclose(outer_buccal_support(cloud, frame), [0.0, -1.0, 2.0]) or
                        np.allclose(outer_buccal_support(cloud, frame), [0.0, 1.0, 2.0]))


if __name__ == "__main__":
    unittest.main()
