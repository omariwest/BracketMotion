# D6D-3 final pipeline (Windows PowerShell 5.1), run from reconstruction/gingiva:
#   powershell -ExecutionPolicy Bypass -File run_d6d3_final.ps1 [-Cases 1,0]
# 1. generate upper and lower gingiva at the final voxel (stores the rest volume for local regeneration)
# 2. Blender: orientation contract, GLB export with binding extras, renders, master .blend
# 3. Blender: renders with the established appliances (placement from appliance_placement.mjs)
# 4. computed validation of the exported GLBs (with appliance clearance)
param([string[]]$Cases = @("1", "0"))
$ErrorActionPreference = "Continue"   # native stderr (numpy warnings) must not abort; exit codes are checked
$py = "..\.venv\Scripts\python.exe"
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$out = "..\outputs\d6d-3-full-arch-gingiva"
$views = "frontal,right,left,oblique,upper-occlusal,lower-occlusal,detail-12"
foreach ($c in $Cases) {
    foreach ($a in "upper", "lower") {
        & $py build_full_arch.py --case $c --arch $a --keep-volume
        if ($LASTEXITCODE) { throw "generation failed: case $c $a" }
    }
    # absolute: Blender does not resolve a relative --outdir against this working directory
    $r = Join-Path (Resolve-Path $out).Path "case$c\renders"
    & $blender -b --factory-startup -P arch_scene.py -- --case $c --arches upper,lower --stage final --tag rest --prefix final --outdir $r --views $views
    if ($LASTEXITCODE) { throw "blender final failed: case $c" }
    & $blender -b --factory-startup -P arch_scene.py -- --case $c --arches upper,lower --tag rest --appliances --prefix appliances --outdir $r --views $views
    if ($LASTEXITCODE) { throw "blender appliances failed: case $c" }
    foreach ($a in "upper", "lower") {
        & $py validate_full_arch.py --case $c --arch $a
        & $py summarize_validation.py "$out\case$c\validation-$a.json"
    }
}
