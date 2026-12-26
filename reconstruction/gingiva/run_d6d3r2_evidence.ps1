# D6D-3R2 evidence after run_d6d3r2_final.ps1 and render_r1_reference.ps1 (Windows PowerShell 5.1):
#   powershell -ExecutionPolicy Bypass -File run_d6d3r2_evidence.ps1
# 1. independent cervical measurements (measure_cervical.py), R1 vs R2 exported GLBs, all four arches
# 2. diagnostic field sections of the final R2 field with the R2 rest mesh overlaid (same arguments as the
#    R1 sections in diagnostics/sections-r1, which were made from the R1 code and R1 rest meshes)
# 3. papilla-tip and seal failures located in frame-independent terms (locate_tip_seal.py)
# 4. validation comparison R1 vs R2 (compare_validation.py; thresholds read from the reports), summary.md
# 5. review boards (make_d6d3r2_boards.py)
$ErrorActionPreference = "Continue"
$py = (Resolve-Path "..\.venv\Scripts\python.exe").Path
$outs = (Resolve-Path "..\outputs").Path
$out = "$outs\d6d-3r2-posterior-fit"
$r1 = "$outs\d6d-3r1-gingiva-refinement"
New-Item -ItemType Directory -Force "$out\cervical", "$out\diagnostics\sections-final" | Out-Null
foreach ($c in "0", "1") {
    foreach ($a in "upper", "lower") {
        & $py measure_cervical.py --case $c --arch $a --mesh "$r1\case$c\case$c.gingiva-$a.glb" --label R1 `
            --mesh "$out\case$c\case$c.gingiva-$a.glb" --label R2 --json "$out\cervical\cervical-case$c-$a.json" 2>$null |
            Out-File -Encoding utf8 "$out\cervical\cervical-case$c-$a.txt"
    }
}
$s = "$out\diagnostics\sections-final"
& $py section_field.py --case 0 --arch lower --tooth 47 --dir buccal,distal,tangent --tag rest --out $s 2>$null
& $py section_field.py --case 0 --arch lower --tooth 45 --dir buccal,distal --tag rest --out $s 2>$null
& $py section_field.py --case 0 --arch lower --tooth 37 --dir buccal,tangent --tag rest --out $s 2>$null
& $py section_field.py --case 0 --arch lower --tooth 44 --dir buccal,distal --tag rest --out $s 2>$null
& $py section_field.py --case 0 --arch lower --tooth 46 --plan-level 0.05 --tag rest --out $s 2>$null
& $py section_field.py --case 1 --arch lower --tooth 37 --dir buccal,tangent --tag rest --out $s 2>$null
& $py section_field.py --case 1 --arch lower --tooth 37 --plan-level 0.15 --tag rest --out $s 2>$null
& $py section_field.py --case 1 --arch lower --tooth 47 --dir buccal --tag rest --out $s 2>$null
& $py section_field.py --case 1 --arch lower --tooth 34 --dir buccal --tag rest --out $s 2>$null
foreach ($c in "0", "1") {
    & $py locate_tip_seal.py --case $c --arch lower --pairs "47-46,46-45,45-44,34-35,35-36,36-37" --teeth "47,46,45,44,34,35,36,37" --json "$out\diagnostics\tip-seal-case$c-lower.json" 2>$null | Out-Null
    & $py locate_tip_seal.py --case $c --arch upper --pairs "17-16,16-15,15-14,24-25,25-26,26-27" --teeth "17,16,15,14,24,25,26,27" --json "$out\diagnostics\tip-seal-case$c-upper.json" 2>$null | Out-Null
}
& $py compare_validation.py --label R1 "$r1\case0" "$r1\case1" --label R2 "$out\case0" "$out\case1" `
    --json "$out\validation-comparison-r1-r2.json" | Out-File -Encoding utf8 "$out\validation-comparison-r1-r2.txt"
& $py summarise_d6d3r2.py | Out-Null
& $py make_d6d3r2_boards.py
