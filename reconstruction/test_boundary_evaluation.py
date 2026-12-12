"""Synthetic-only checks for Stage 18C1 edge-boundary evaluation.

No clinical photos, TensorFlow or model files are needed by these tests.
"""
from __future__ import annotations

import ast
from pathlib import Path
import unittest


class PublicBoundaryInferenceContractTests(unittest.TestCase):
    def test_research_pipeline_parses_and_is_not_a_demo_h5_export(self):
        code = Path(__file__).with_name("evaluate_public_boundaries.py").read_text(encoding="utf-8")
        ast.parse(code)
        self.assertIn("predict_teeth_contour(model", code)
        self.assertIn("weights-teeth-boundary-model.h5", code)
        self.assertIn("tolerance_boundary_f1", code)
        self.assertIn("three_dimensional_reconstruction", code)
        self.assertNotIn("demo-tag=", code)
        self.assertNotIn("bracketmotion_cases", code)

    def test_tolerant_boundary_scores(self):
        import numpy as np
        from evaluate_public_boundaries import tolerance_boundary_f1

        a = np.zeros((36, 36), dtype=bool)
        a[8:30, 12] = True
        self.assertEqual(tolerance_boundary_f1(a, a)["f1"], 1.0)
        shifted = np.zeros_like(a)
        shifted[8:30, 15] = True
        self.assertEqual(tolerance_boundary_f1(shifted, a, radius=4)["f1"], 1.0)
        self.assertEqual(tolerance_boundary_f1(shifted, a, radius=1)["f1"], 0.0)
        self.assertEqual(tolerance_boundary_f1(np.zeros_like(a), a)["f1"], 0.0)
        with self.assertRaises(ValueError):
            tolerance_boundary_f1(a, a[:, :-1])


if __name__ == "__main__":
    unittest.main()
