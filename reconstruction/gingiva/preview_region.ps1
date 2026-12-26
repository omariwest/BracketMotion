# D6D-3R1 inexpensive diagnostic preview (Windows PowerShell 5.1), run from reconstruction/gingiva:
#   powershell -ExecutionPolicy Bypass -File preview_region.ps1 -Case 0 -Arch lower -Crop 45,46,47 `
#       -Views tooth-47-facial,tooth-47-distal -Out <dir> [-Voxel 0.025] [-Tag r1-prev]
# Generates a cropped coarse gingiva (build_full_arch.py --crop) and renders the named views of that
# arch only (arch_scene.py, preview stage). Crop-box faces in the renders are not anatomy.
param([string]$Case = "0", [string]$Arch = "lower", [string]$Crop = "", [string]$Views = "",
      [string]$Out = "", [string]$Voxel = "0.025", [string]$Tag = "r1-prev", [switch]$Appliances,
      [switch]$NoGenerate)
$ErrorActionPreference = "Continue"
$py = "..\.venv\Scripts\python.exe"
$blender = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"
if (-not $NoGenerate) {
    $args_ = @("build_full_arch.py", "--case", $Case, "--arch", $Arch, "--voxel", $Voxel, "--tag", $Tag)
    if ($Crop) { $args_ += @("--crop", $Crop) }
    & $py @args_ 2>&1 | Select-String -Pattern "^\[|tissue frames" | ForEach-Object { $_.Line }
    if ($LASTEXITCODE) { throw "generation failed" }
}
if ($Views) {
    $o = [System.IO.Path]::GetFullPath($Out)
    $bargs = @("-b", "--factory-startup", "-P", "arch_scene.py", "--", "--case", $Case, "--arches", $Arch,
               "--tag", $Tag, "--prefix", $Tag, "--outdir", $o, "--views", $Views)
    if ($Appliances) { $bargs += "--appliances" }
    & $blender @bargs | Select-String "Error|Traceback" | ForEach-Object { $_.Line }
}
