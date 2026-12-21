"""Small research-only contracts for D6C-P2 landmark transfer."""
from __future__ import annotations

import unittest

import numpy as np

from landmark_transfer_proof import frame_for


class LandmarkTransferTests(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
