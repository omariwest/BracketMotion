"""Task 18 research-only contract for SJTU's five-photo reconstruction.

No patient photos, identifiers, credentials or model files are stored here.
The upstream algorithm is NOT yet integrated into BracketMotion's live workflow.
"""
from __future__ import annotations

from collections.abc import Mapping

UPSTREAM_URL = "https://github.com/SJTUzhou/3D-Teeth-Reconstruction-from-Five-Intra-oral-Images"
UPSTREAM_COMMIT = "4754279119ae871579b31877b2b24a308c73fc6d"
RESEARCH_SOURCE = "SJTU-2023-five-photo-parametric-teeth"

# Exact 14+14 order from upstream const.py. Third molars are unsupported.
UPPER_FDI = (11, 12, 13, 14, 15, 16, 17, 21, 22, 23, 24, 25, 26, 27)
LOWER_FDI = (31, 32, 33, 34, 35, 36, 37, 41, 42, 43, 44, 45, 46, 47)
FDI_ORDER = UPPER_FDI + LOWER_FDI
POINTS_PER_TOOTH = 1500

# The research paper's PHOTO enum is UPPER=0, LOWER=1, LEFT=2,
# RIGHT=3, FRONTAL=4. BracketMotion's existing upload keys differ.
UPSTREAM_PHOTO_SLOTS = (
    ("upperOcclusal", 0),
    ("lowerOcclusal", 1),
    ("leftBuccal", 2),
    ("rightBuccal", 3),
    ("frontal", 4),
)

TOOTH_TYPES = (
    "central-incisor", "lateral-incisor", "canine",
    "first-premolar", "second-premolar", "first-molar", "second-molar",
)


def tooth_structure_id(fdi: int) -> str:
    """Match the EXISTING ClinicalViewer tooth-node convention exactly."""
    if fdi not in FDI_ORDER:
        raise ValueError("FDI tooth is outside the supported 28 permanent crowns")
    quadrant, position = divmod(fdi, 10)
    jaw = "upper" if quadrant in (1, 2) else "lower"
    side = "right" if quadrant in (1, 4) else "left"
    return f"{jaw}-{side}-{TOOTH_TYPES[position - 1]}"


def research_photo_order(photo_paths: Mapping[str, str]) -> tuple[tuple[int, str, str], ...]:
    """Reject partial/duplicate slot sets; return the research model's exact input order."""
    expected = {slot for slot, _ in UPSTREAM_PHOTO_SLOTS}
    if set(photo_paths) != expected:
        raise ValueError("Five named intraoral views are required: frontal, upper/lower occlusal, left/right buccal")
    if any(not isinstance(path, str) or not path.strip() for path in photo_paths.values()):
        raise ValueError("Every intraoral view must have a nonempty file reference")
    return tuple((idx, slot, photo_paths[slot]) for slot, idx in UPSTREAM_PHOTO_SLOTS)
