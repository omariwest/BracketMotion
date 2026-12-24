"""Bounded P3-4 contracts for the committed landmark preview path.

These checks deliberately inspect the production source and committed preview
pair metadata. They do not reimplement Three.js placement math; the geometric
placement report is produced separately from the actual GLB/appliance meshes.
"""
from __future__ import annotations

import hashlib
import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
VIEWER = (ROOT / "src" / "ClinicalViewer.tsx").read_text(encoding="utf-8")
APP = (ROOT / "src" / "App.tsx").read_text(encoding="utf-8")
FDI_ORDER = [
    "11", "12", "13", "14", "15", "16", "17", "21", "22", "23", "24", "25", "26", "27",
    "31", "32", "33", "34", "35", "36", "37", "41", "42", "43", "44", "45", "46", "47",
]


class ViewerPlacementContractTests(unittest.TestCase):
    def test_committed_preview_pairs_have_28_teeth_and_matching_glb_hashes(self):
        for case in ("case0", "case1"):
            manifest_path = ROOT / "public" / "appliance-preview" / f"{case}.appliance-frames.json"
            glb_path = ROOT / "public" / "appliance-preview" / f"{case}.glb"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(manifest["schema"], "bracketmotion-appliance-frames-v1")
            self.assertEqual(manifest["fdi_order"], FDI_ORDER)
            self.assertEqual(len(manifest["teeth"]), 28)
            self.assertEqual(
                hashlib.sha256(glb_path.read_bytes()).hexdigest(), manifest["glb_sha256"]
            )

    def test_landmark_path_contract_is_production_and_case_agnostic(self):
        for required in (
            "function projectLandmarkSurface(",
            "const landmarkLocalX = new Vector3().crossVectors(landmarkVertical, localZ).normalize();",
            "const finalVisualScale = APPLIANCE_VISUAL_SCALE[arch][family]",
            "frameManifestUrl",
            "toothRelative",
        ):
            self.assertIn(required, VIEWER, required)
        self.assertIn("frameManifestUrl = previewBase + `case${previewCase}.appliance-frames.json`", APP)
        self.assertNotIn("placement=legacy", APP)
        for obsolete in (
            "APPROVED_CASE1_MATRICES",
            "CASE1_CANINE_ORIENTATION_CORRECTIONS",
            "case1Thirteen",
            "case1Sixteen",
            "blenderWorldToThree(",
        ):
            self.assertNotIn(obsolete, VIEWER, obsolete)


if __name__ == "__main__":
    unittest.main()
