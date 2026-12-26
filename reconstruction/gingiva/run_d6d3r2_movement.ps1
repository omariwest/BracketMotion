# D6D-3R2 movement regression check (not the full benchmark), run after run_d6d3r2_final.ps1:
#   powershell -ExecutionPolicy Bypass -File run_d6d3r2_movement.ps1
# One posterior pose (case 0 lower, 45 rotated 10 deg about its long axis, make_poses_r2.py): offline full
# regeneration at the final voxel on the rest lattice (reference) and the preview (preview_movement.py)
# compared with it; renders of both. Metrics are normalised (H units, per-vertex distances) because vertex
# counts differ between the preview (rest topology) and the regenerated mesh.
$ErrorActionPreference = "Continue"
$py = (Resolve-Path "..\.venv\Scripts\python.exe").Path
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$root = (Resolve-Path "..\outputs").Path + "\d6d-3r2-posterior-fit"
$mv = "$root\movement-preview"
New-Item -ItemType Directory -Force $mv | Out-Null
& $py make_poses_r2.py
$p = "rotate_45_10deg"
$rest = "$root\case0\_work\lower\rest\volume.npz"
$t = Get-Date
& $py build_full_arch.py --case 0 --arch lower --pose "$root\case0\_work\poses\$p.json" --tag "pose-$p-full" --grid-from $rest | Select-String "^\[" | Select-Object -Last 1 | ForEach-Object { $_.Line }
if ($LASTEXITCODE) { throw "offline regeneration failed: $p" }
$offline = ((Get-Date) - $t).TotalSeconds
$full = "$root\case0\_work\lower\pose-$p-full\gingiva-budget.glb"
& $py preview_movement.py --case 0 --arch lower --pose $p --reference $full --render-tag "preview-$p" --out "$mv\case0-$p-preview.json" | Select-String '"total_preview_s"|"p95_H"' | ForEach-Object { $_.Line }
if ($LASTEXITCODE) { throw "preview failed: $p" }
foreach ($tag in "pose-$p-full", "preview-$p", "rest") {
    $pre = @{ "pose-$p-full" = "case0-$p-full"; "preview-$p" = "case0-$p-preview"; "rest" = "case0-rest" }[$tag]
    & $blender -b --factory-startup -P arch_scene.py -- --case 0 --arches lower --tag $tag --prefix $pre --outdir $mv --views "tooth-45-lingual,tooth-45-facial" | Select-String "Error|Traceback" | ForEach-Object { $_.Line }
}
@{ "$p-offline-full_s" = $offline; "note" = "seconds, wall clock, this machine; generation of other arches may have been running" } |
    ConvertTo-Json | Set-Content -Encoding utf8 "$mv\wall-clock-timings.json"
