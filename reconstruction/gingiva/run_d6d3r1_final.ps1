# D6D-3R1 final pipeline (Windows PowerShell 5.1), run from reconstruction/gingiva:
#   powershell -ExecutionPolicy Bypass -File run_d6d3r1_final.ps1 [-Cases 0,1] [-SkipGenerate]
# Outputs go to reconstruction/outputs/d6d-3r1-gingiva-refinement (arch_common.OUT_ROOT); D6D-3 stays intact.
# 1. appliance placement (unchanged appliance_placement.mjs) into the R1 work folder
# 2. upper and lower gingiva at the final voxel, in parallel (rest volume kept for local regeneration)
# 3. Blender: orientation contract, GLB export with binding extras, renders, master .blend
# 4. Blender: the same views with the established appliances (explicit arch membership)
# 5. computed validation of the exported GLBs (original checks + replacement evidence, strict JSON)
param([string[]]$Cases = @("0", "1"), [switch]$SkipGenerate)
$Cases = @($Cases | ForEach-Object { $_ -split "," } | Where-Object { $_ })   # -File passes "1,0" as one string
$ErrorActionPreference = "Continue"   # native stderr (numpy warnings) must not abort; exit codes are checked
$py = (Resolve-Path "..\.venv\Scripts\python.exe").Path
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$out = (Resolve-Path "..\outputs").Path + "\d6d-3r1-gingiva-refinement"
$views = "frontal,right,left,oblique,upper-occlusal,lower-occlusal,anterior,detail-12," +
         "tooth-17-post,tooth-27-post,tooth-37-post,tooth-47-post," +
         "tooth-37-linguh,tooth-47-linguh,tooth-34-lingual,tooth-44-lingual"
foreach ($c in $Cases) {
    node appliance_placement.mjs $c "$out\case$c\_work" | Out-Null
    if ($LASTEXITCODE) { throw "appliance placement failed: case $c" }
    if (-not $SkipGenerate) {
        $jobs = foreach ($a in "upper", "lower") {
            Start-Process -FilePath $py -ArgumentList @("build_full_arch.py", "--case", $c, "--arch", $a, "--keep-volume", "--keep-dense") `
                -WorkingDirectory (Get-Location).Path -NoNewWindow -PassThru `
                -RedirectStandardOutput "$out\case$c-$a-generate.log" -RedirectStandardError "$out\case$c-$a-generate.err"
        }
        $jobs | ForEach-Object { $null = $_.Handle }   # PS 5.1: keeps ExitCode readable after exit
        $jobs | Wait-Process
        foreach ($j in $jobs) { if ($j.ExitCode) { throw "generation failed: case $c (see $out\case$c-*-generate.err)" } }
    }
    $r = "$out\case$c\renders"
    & $blender -b --factory-startup -P arch_scene.py -- --case $c --arches upper,lower --stage final --tag rest --prefix final --outdir $r --views $views | Select-String "Error|Traceback|visibility" | ForEach-Object { $_.Line }
    if ($LASTEXITCODE) { throw "blender final failed: case $c" }
    & $blender -b --factory-startup -P arch_scene.py -- --case $c --arches upper,lower --tag rest --appliances --prefix appliances --outdir $r --views $views | Select-String "Error|Traceback|visibility" | ForEach-Object { $_.Line }
    if ($LASTEXITCODE) { throw "blender appliances failed: case $c" }
    foreach ($a in "upper", "lower") {
        & $py validate_full_arch.py --case $c --arch $a | Select-Object -First 30
    }
}

