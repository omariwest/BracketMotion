"""Reference token ids and embeddings for every sentence of the evaluation.

python -I parity.py <model directory> <sentences.json> <out.json>
Needs tokenizers (0.21), onnxruntime and numpy. Reads local files only.
"""
import json
import sys

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

folder, sentences, out = sys.argv[1:4]
texts = json.load(open(sentences, encoding="utf-8"))
tokenizer = Tokenizer.from_file(folder + "/tokenizer.json")
tokenizer.enable_truncation(128)
session = ort.InferenceSession(folder + "/model_quint8_avx2.onnx", providers=["CPUExecutionProvider"])
rows = []
for text in texts:
    encoded = tokenizer.encode(text)
    ids = [i for i, used in zip(encoded.ids, encoded.attention_mask) if used]  # the file pads to a fixed length
    feed = {
        "input_ids": np.array([ids], dtype=np.int64),
        "attention_mask": np.ones((1, len(ids)), dtype=np.int64),
        "token_type_ids": np.zeros((1, len(ids)), dtype=np.int64),
    }
    hidden = session.run(None, feed)[0][0]
    mean = hidden.mean(axis=0)
    rows.append({"ids": ids, "vector": (mean / np.linalg.norm(mean)).round(6).tolist()})
json.dump(rows, open(out, "w"))
print(len(rows), "sentences")
