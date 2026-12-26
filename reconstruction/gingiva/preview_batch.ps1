# D6D-3R2 parallel diagnostic previews (Windows PowerShell 5.1), run from reconstruction/gingiva:
#   powershell -ExecutionPolicy Bypass -File preview_batch.ps1 -Tag p4 -Out <dir> -Jobs "0;lower;43,44,45;tooth-47-post,tooth-44-lingual/1;lower;35,36,37;tooth-37-linguh"
# Jobs are separated by "/", fields by ";": case;arch;crop teeth;views. The cropped coarse gingivas are generated in
# parallel (build_full_arch.py --crop), then each job's views are rendered (arch_scene.py, that arch only).
# Crop-box faces in the renders are not anatomy. Logs: <Out>\<Tag>-c<case>-<arch>.log
param([string]$Tag = "prev", [string]$Out = "", [string]$Voxel = "0.025", [string]$Jobs = "", [switch]$NoGenerate)
$ErrorActionPreference = "Continue"
$py = (Resolve-Path "..\.venv\Scripts\python.exe").Path
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
$o = [System.IO.Path]::GetFullPath($Out)
New-Item -ItemType Directory -Force $o | Out-Null
$list = @($Jobs -split "/" | Where-Object { $_ } | ForEach-Object { , ($_ -split ";") })
if (-not $NoGenerate) {
    $procs = foreach ($j in $list) {
        Start-Process -FilePath $py -ArgumentList @("build_full_arch.py", "--case", $j[0], "--arch", $j[1], "--voxel", $Voxel,
            "--tag", $Tag, "--crop", $j[2]) -WorkingDirectory (Get-Location).Path -NoNewWindow -PassThru `
            -RedirectStandardOutput "$o\$Tag-c$($j[0])-$($j[1]).log" -RedirectStandardError "$o\$Tag-c$($j[0])-$($j[1]).err"
    }
    $procs | ForEach-Object { $null = $_.Handle }
    $procs | Wait-Process
    foreach ($p in $procs) { if ($p.ExitCode) { Write-Output "generation failed (exit $($p.ExitCode)); see $o\*.err" } }
}
foreach ($j in $list) {
    & $blender -b --factory-startup -P arch_scene.py -- --case $j[0] --arches $j[1] --tag $Tag --prefix "$Tag-c$($j[0])" `
        --outdir $o --views $j[3] | Select-String "Error|Traceback" | ForEach-Object { $_.Line }
    Get-Content "$o\$Tag-c$($j[0])-$($j[1]).log" -ErrorAction SilentlyContinue | Select-Object -Last 1
}
