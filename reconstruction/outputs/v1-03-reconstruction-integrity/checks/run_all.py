"""V1-03: runs every offline check, five at a time, and writes one text file per topic.
  python run_all.py <records dir> <scene dir> <measurements dir> [topic ...]
"""
import os, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

records, scenes, out, only = sys.argv[1], sys.argv[2], Path(sys.argv[3]), sys.argv[4:]
here = Path(__file__).parent
both = lambda script, *sections: [(script, records, c, s) for s in sections for c in "01"]
TOPICS = {
    "1-provenance": [("provenance.py", records)],
    "2-viewer-import": [("viewer.py", scenes)],
    "3-crowns-and-bite": both("crowns.py", "overlaps", "placement", "cause", "teeth"),
    "4-photo-outlines": both("photos.py", "outlines", "hidden", "arch:0", "arch:1"),
    "5-photo-record-identity": both("photos.py", *(f"{k}:reference:{v}" for v in range(5) for k in ("aim", "cross"))) + both("photos.py", "aim:fitted:2", "aim:fitted:3", "stretch:reference:2", "stretch:reference:3", "flip:reference:2", "flip:reference:3"),
    "6-bite-from-photos": both("photos.py", "bite:fitted:234", "bite:reference:234", "profile:x", "profile:y", "profile:z") + [("photos.py", records, "1", f"bite:reference:{v}") for v in ("23", "24", "34")],
    "7-placement-and-product-check": both("appliances.py", "placement", "product"),
    "8-region-43-44": both("appliances.py", "region") + [("appliances.py", records, "0", "region", "019x025"), ("appliances.py", records, "0", "brackets")],
    "9-bite-raisers-and-axis": both("appliances.py", "raisers", "axis"),
}
jobs = [(t, i, j) for t, js in TOPICS.items() if not only or t in only for i, j in enumerate(js)]


def run(job):
    t0 = time.time(); r = subprocess.run([sys.executable, str(here / job[2][0]), *job[2][1:]], capture_output=True, text=True, encoding="utf-8", env={**os.environ, "OMP_NUM_THREADS": "2", "PYTHONDONTWRITEBYTECODE": "1", "PYTHONIOENCODING": "utf-8"})
    print(f"{'ok  ' if r.returncode == 0 else 'FAIL'} {time.time() - t0:4.0f} s  {job[0]}  {' '.join([job[2][0], *(a for a in job[2][1:] if a not in (records, scenes))])}", flush=True)
    return job, r


t0 = time.time(); out.mkdir(parents=True, exist_ok=True)
with ThreadPoolExecutor(5) as pool: done = list(pool.map(run, jobs))
for t in dict.fromkeys(j[0] for j, _ in done):
    text = [r.stdout.rstrip() + (f"\nFAILED\n{r.stderr[-1500:]}" if r.returncode else "") for j, r in done if j[0] == t]
    (out / f"{t}.txt").write_text("\n\n".join(text) + "\n", encoding="utf-8", newline="\n")
print(f"{len(done)} runs, {sum(r.returncode != 0 for _, r in done)} failed, {time.time() - t0:.0f} s")
sys.exit(any(r.returncode for _, r in done))
