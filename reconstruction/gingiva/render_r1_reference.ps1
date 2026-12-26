# D6D-3R2: renders of the unchanged D6D-3R1 gingiva with the R2 cameras, lighting and neutral materials, for
# the R1-vs-R2 boards. Reads the R1 rest meshes (BM_GINGIVA_OUT), writes only into the R2 folder.
#   powershell -ExecutionPolicy Bypass -File render_r1_reference.ps1 [-Cases 0,1]
param([string[]]$Cases = @("0", "1"))
$Cases = @($Cases | ForEach-Object { $_ -split "," } | Where-Object { $_ })
$ErrorActionPreference = "Continue"
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$out = (Resolve-Path "..\outputs").Path + "\d6d-3r2-posterior-fit\r1-reference-renders"
. .\d6d3r2_views.ps1
$env:BM_GINGIVA_OUT = "d6d-3r1-gingiva-refinement"
try {
    foreach ($c in $Cases) {
        & $blender -b --factory-startup -P arch_scene.py -- --case $c --arches upper,lower --tag rest --prefix r1 --outdir "$out\case$c" --views $D6D3R2_VIEWS | Select-String "Error|Traceback" | ForEach-Object { $_.Line }
        if ($LASTEXITCODE) { throw "reference render failed: case $c" }
    }
} finally { Remove-Item Env:BM_GINGIVA_OUT }
