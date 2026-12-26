# D6D-3R1 Part E benchmark (Windows PowerShell 5.1), run from reconstruction/gingiva after run_d6d3r1_final.ps1:
#   powershell -ExecutionPolicy Bypass -File run_movement_preview_benchmark.ps1
# For each case 1 upper pose: offline full regeneration at the final voxel on the rest lattice (reference),
# the preview (preview_movement.py: cached context + incremental update + vertex projection) compared with it,
# and renders of both. The D6D-3 local regeneration (--local-from) is timed once for comparison.
param([string[]]$Poses = @("rotate_12_15deg", "diastema_11_21_0.15OG", "extrude_12_0.10OG"), [switch]$SkipLocal)
$Poses = @($Poses | ForEach-Object { $_ -split "," } | Where-Object { $_ })
$ErrorActionPreference = "Continue"
$py = (Resolve-Path "..\.venv\Scripts\python.exe").Path
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$root = (Resolve-Path "..\outputs").Path + "\d6d-3r1-gingiva-refinement"
$mv = "$root\movement-preview"
New-Item -ItemType Directory -Force $mv | Out-Null
$rest = "$root\case1\_work\upper\rest\volume.npz"
$timing = @{}
foreach ($p in $Poses) {
    $pose = "$root\case1\_work\poses\$p.json"
    $t = Get-Date
    & $py build_full_arch.py --case 1 --arch upper --pose $pose --tag "pose-$p-full" --grid-from $rest | Select-String "^\[" | Select-Object -Last 1 | ForEach-Object { $_.Line }
    if ($LASTEXITCODE) { throw "offline regeneration failed: $p" }
    $timing["$p-offline-full"] = ((Get-Date) - $t).TotalSeconds
    $full = "$root\case1\_work\upper\pose-$p-full\gingiva-budget.glb"
    & $py preview_movement.py --case 1 --arch upper --pose $p --reference $full --render-tag "preview-$p" --out "$mv\case1-$p-preview.json" | Select-String '"total_preview_s"|"p95_H"' | ForEach-Object { $_.Line }
    if ($LASTEXITCODE) { throw "preview failed: $p" }
    $view = if ($p -like "diastema*") { "frontal" } else { "detail-12" }
    foreach ($tag in "pose-$p-full", "preview-$p") {
        $pre = if ($tag -like "preview*") { "case1-$p-preview" } else { "case1-$p-full" }
        & $blender -b --factory-startup -P arch_scene.py -- --case 1 --arches upper --tag $tag --prefix $pre --outdir $mv --views $view | Select-String "Error|Traceback" | ForEach-Object { $_.Line }
    }
}
if (-not $SkipLocal) {
    $t = Get-Date
    & $py build_full_arch.py --case 1 --arch upper --pose "$root\case1\_work\poses\rotate_12_15deg.json" --tag "pose-rotate_12_15deg-local" --local-from $rest | Select-String "^\[" | Select-Object -Last 1 | ForEach-Object { $_.Line }
    $timing["rotate_12_15deg-local-regeneration-d6d3-method"] = ((Get-Date) - $t).TotalSeconds
}
$timing["note"] = "seconds, wall clock, this machine (4 cores / 8 threads, 16 GB), no other generation running"
$timing | ConvertTo-Json | Set-Content -Encoding utf8 "$mv\wall-clock-timings.json"
$timing | Format-Table -AutoSize
