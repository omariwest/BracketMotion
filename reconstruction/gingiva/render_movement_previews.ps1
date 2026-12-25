# D6D-3 Part A: renders of the regenerated tissue at the finalised poses (case 1 upper), for the movement board.
# Run from reconstruction/gingiva after run_movement_regeneration.py.
$ErrorActionPreference = "Continue"
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$mv = Join-Path (Resolve-Path "..\outputs\d6d-3-full-arch-gingiva").Path "movement"   # absolute for Blender
$jobs = @(
    @("rotate_12_15deg", "detail-12"),
    @("diastema_11_21_0.15OG", "frontal"),
    @("extrude_12_0.10OG", "detail-12")
)
foreach ($j in $jobs) {
    foreach ($mode in "full", "local") {
        & $blender -b --factory-startup -P arch_scene.py -- --case 1 --arches upper --tag "pose-$($j[0])-$mode" --views $j[1] --outdir $mv --prefix "case1-$($j[0])-$mode" --no-gum-variants
        if ($LASTEXITCODE) { throw "render failed: $($j[0]) $mode" }
    }
}
