# D6D-3R1: renders of the unchanged D6D-3 gingiva with the R1 cameras, lighting and neutral materials,
# for side-by-side boards. Reads the D6D-3 rest meshes (BM_GINGIVA_OUT), writes only into the R1 folder.
#   powershell -ExecutionPolicy Bypass -File render_d6d3_reference.ps1 [-Cases 0,1]
param([string[]]$Cases = @("0", "1"))
$Cases = @($Cases | ForEach-Object { $_ -split "," } | Where-Object { $_ })   # -File passes "1,0" as one string
$ErrorActionPreference = "Continue"
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$out = (Resolve-Path "..\outputs").Path + "\d6d-3r1-gingiva-refinement\d6d3-reference-renders"
$views = "frontal,right,left,oblique,upper-occlusal,lower-occlusal,anterior,detail-12," +
         "tooth-17-post,tooth-27-post,tooth-37-post,tooth-47-post," +
         "tooth-37-linguh,tooth-47-linguh,tooth-34-lingual,tooth-44-lingual"
$env:BM_GINGIVA_OUT = "d6d-3-full-arch-gingiva"
try {
    foreach ($c in $Cases) {
        & $blender -b --factory-startup -P arch_scene.py -- --case $c --arches upper,lower --tag rest --prefix d6d3 --outdir "$out\case$c" --views $views | Select-String "Error|Traceback" | ForEach-Object { $_.Line }
        if ($LASTEXITCODE) { throw "reference render failed: case $c" }
    }
} finally { Remove-Item Env:BM_GINGIVA_OUT }
