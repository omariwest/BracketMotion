# Fresh local checkouts with Windows (autocrlf=true) and LF (autocrlf=false) settings, before and after BFP-3.
param([string]$Repo, [string]$Work, [string]$Before, [string]$After)
$py = "$Repo\reconstruction\.venv\Scripts\python.exe"; $file = "reconstruction/landmarks/bracket-landmarks-v2.json"
New-Item -ItemType Directory -Force $Work | Out-Null
foreach ($case in @("before-windows", $Before, "true"), @("before-lf", $Before, "false"), @("after-windows", $After, "true"), @("after-lf", $After, "false")) {
  $name, $commit, $crlf = $case; $dir = "$Work\$name"
  git -c core.autocrlf=$crlf clone -q --no-checkout $Repo $dir; git -C $dir config core.autocrlf $crlf; git -C $dir checkout -q --detach $commit
  foreach ($h5 in "demo-tag=0.h5", "demo-tag=1.h5") { $from = "$Repo\reconstruction\upstream\$h5"; if ((Test-Path $from) -and -not (Test-Path "$dir\reconstruction\upstream\$h5")) { New-Item -ItemType Directory -Force "$dir\reconstruction\upstream" | Out-Null; Copy-Item $from "$dir\reconstruction\upstream\$h5" } }
  $pairs = "reconstruction\outputs\d6c-p3-1R1-appliance-frame-export"; if (-not (Test-Path "$dir\$pairs") -and (Test-Path "$Repo\$pairs")) { New-Item -ItemType Directory -Force "$dir\$pairs" | Out-Null; Copy-Item "$Repo\$pairs\*" "$dir\$pairs" }
  Push-Location $dir; $eol = git ls-files --eol $file; $sha = (Get-FileHash $file).Hash.ToLower().Substring(0, 16)
  $log = "$Work\$name.txt"; $p = Start-Process $py -ArgumentList '-m unittest discover -s reconstruction -p "test_*.py"' -NoNewWindow -Wait -PassThru -RedirectStandardError $log -RedirectStandardOutput "$log.out"
  $tail = (Get-Content $log | Select-String "^Ran|^OK|^FAILED|^ERROR:|^FAIL:") -join " ; "; $status = @(git status --porcelain).Count
  "$name | $(($eol -split '\s+')[0..1] -join ' ') | sha256 $sha | exit $($p.ExitCode) | $tail | changed files after checkout and tests: $status"; Pop-Location
}
# An existing Windows checkout that moves from the old commit to the new one.
$dir = "$Work\before-windows"; git -C $dir checkout -q --detach $After 2>$null; "existing Windows checkout after moving to BFP-3 | $((git -C $dir ls-files --eol $file) -replace '\s+', ' ')"
Remove-Item "$dir\$file"; git -C $dir checkout -q -- $file; "after deleting and restoring that one file | $((git -C $dir ls-files --eol $file) -replace '\s+', ' ') | sha256 $((Get-FileHash "$dir\$file").Hash.ToLower().Substring(0, 16))"
