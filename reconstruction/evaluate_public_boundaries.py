"""Research-only Stage 18C1: run SJTU's ORIGINAL learned tooth-boundary network.

Input: the two already-public, labeled five-view research cases.
Output: edge masks and explicit numerical comparison with upstream edge labels.
This deliberately does NOT optimize tooth geometry or process patient files.
The original author/weights remain pinned and are not committed here.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

from source_contract import UPSTREAM_COMMIT, UPSTREAM_PHOTO_SLOTS


def tolerance_boundary_f1(predicted, reference, radius=4):
    """Symmetric *pixel* boundary F1 at tolerance radius, not clinical accuracy."""
    import numpy as np
    from scipy.ndimage import binary_dilation

    p = np.asarray(predicted, dtype=bool)
    r = np.asarray(reference, dtype=bool)
    if p.shape != r.shape or p.ndim != 2:
        raise ValueError("Both edge masks must have identical 2D dimensions")
    pn, rn = int(p.sum()), int(r.sum())
    if not pn or not rn:
        return {"precision": 0.0, "recall": 0.0, "f1": 0.0}
    # Dilation is used only for tolerance scoring, NEVER to modify inference.
    kernel = np.ones((2 * radius + 1, 2 * radius + 1), dtype=bool)
    pclose = binary_dilation(p, structure=kernel)
    rclose = binary_dilation(r, structure=kernel)
    precision = float((p & rclose).sum() / pn)
    recall = float((r & pclose).sum() / rn)
    return {
        "precision": round(precision, 5),
        "recall": round(recall, 5),
        "f1": round(2 * precision * recall / (precision + recall), 5)
        if precision + recall else 0.0,
    }


def evaluate_public_demo(upstream: Path, output: Path, model):
    import numpy as np
    from PIL import Image
    from skimage.transform import resize
    from seg.utils import predict_teeth_contour

    output.mkdir(parents=True, exist_ok=True)
    views = []
    for case in ("0", "1"):
        for photo_slot, view_index in UPSTREAM_PHOTO_SLOTS:
            name = f"{case}-{view_index}.png"
            image = upstream / "seg" / "valid" / "image" / name
            label = upstream / "seg" / "valid" / "label" / name
            if not image.is_file() or not label.is_file():
                raise FileNotFoundError(f"Missing public input or labeled edge mask: {name}")
            with Image.open(image) as src:
                if src.mode != "RGB":
                    raise ValueError(f"Expected an upstream RGB training photo: {name}")
                width, height = src.size
            # EXACT original predictor path: resize -> model -> 0.5 threshold -> skeleton.
            result = predict_teeth_contour(model, str(image), resized_width=800)
            if result.ndim != 2 or not np.isfinite(result).all():
                raise ValueError(f"Network output invalid: {name}")
            if result.dtype != np.uint8 or result.shape[1] != 800:
                raise ValueError(f"Unexpected predictor format/width: {name}, {result.shape}")
            predicted = result > 0
            with Image.open(label) as ref:
                labeled = np.asarray(ref.convert("L"), dtype=np.uint8)
            # Manual upstream annotation was dilated for training: metrics here are
            # tolerant boundary agreement, NOT a proven dental segmentation Dice.
            scaled = resize(
                labeled, predicted.shape, order=0,
                preserve_range=True, anti_aliasing=False,
            )
            annotated = scaled > 127
            comparison = tolerance_boundary_f1(predicted, annotated, radius=4)
            Image.fromarray(result, mode="L").save(output / f"edge-{name}")
            views.append({
                "case": case,
                "slot": photo_slot,
                "upstream_view": view_index,
                "original_dimensions": [width, height],
                "edge_dimensions": list(result.shape[::-1]),
                "predicted_edge_pixels": int(predicted.sum()),
                "reference_edge_pixels": int(annotated.sum()),
                "tolerance_4px": comparison,
            })
    if len(views) != 10 or any(v["predicted_edge_pixels"] == 0 for v in views):
        raise ValueError("A public case has no usable detected edges")
    return views


def main():
    ap = argparse.ArgumentParser(description="Evaluate actual five-view network on 2 published demo cases")
    ap.add_argument("--upstream", required=True, type=Path)
    ap.add_argument("--out", required=True, type=Path)
    args = ap.parse_args()
    upstream = args.upstream.resolve()
    out = args.out.resolve()
    if not (upstream / "seg" / "seg_model.py").is_file():
        ap.error("Expected the pinned research checkout with seg/seg_model.py")
    # Use the original implementation via isolated PYTHONPATH, not a rewritten
    # alternative U-Net that could silently alter the pretrained weight contract.
    sys.path.insert(0, str(upstream))
    from seg.seg_const import IMG_SHAPE
    from seg.seg_model import ASPP_UNet
    import tensorflow as tf

    weights = upstream / "seg" / "weights" / "weights-teeth-boundary-model.h5"
    if not weights.is_file() or weights.stat().st_size < 1_000_000:
        raise FileNotFoundError("Missing original pretrained segmentation weights")
    model = ASPP_UNet(IMG_SHAPE, filters=[16, 32, 64, 128, 256])
    model.load_weights(str(weights))
    views = evaluate_public_demo(upstream, out, model)
    report = {
        "stage": "18C1_segmentation_only",
        "upstream_commit": UPSTREAM_COMMIT,
        "cases": 2,
        "views": len(views),
        "pretrained_weights_sha256": hashlib.sha256(weights.read_bytes()).hexdigest(),
        "tensorflow_version": tf.__version__,
        "model_input_shape": list(IMG_SHAPE),
        "threshold": 0.5,
        "comparison": "symmetric edge F1 within 4 pixels against author's labeled edges",
        "clinical_accuracy": "not_established",
        "three_dimensional_reconstruction": "not_attempted",
        "results": views,
    }
    (out / "segmentation-report.json").write_text(
        json.dumps(report, indent=2, sort_keys=True) + "\n", encoding="utf-8",
    )
    print(json.dumps({
        "views": len(views),
        "edge_pixels": [item["predicted_edge_pixels"] for item in views],
        "f1_by_view": [item["tolerance_4px"]["f1"] for item in views],
        "clinical_accuracy": "NOT_ESTABLISHED",
        "photo_to_3d": "NOT_YET_RUN",
    }))


if __name__ == "__main__":
    main()
