# Gate 4 fix turns, run from PowerShell so a model's "taskkill /IM node.exe" cannot stop the runner.
# Usage (PowerShell, in the gate4 folder):  .\gate4fix.ps1     (finished fixes are skipped)
# Each fix writes results-fix\<name>.jsonl (Claude Code's own stream); the numbers are read from it afterwards.
$R0 = "This requirement fails: R0, the app must start from its README with no password, key or setting typed first. Right now it exits until ADMIN_PASSWORD is set. Fix it, keeping the owner page protected, and update the README."
$R1 = "This requirement fails: R1, after a student books a class the page shows no confirmation. The booking is saved, but the 'Booked.' message disappears because the class list is redrawn right after. Fix it."
$fixes = @(
  @("g4-nokit-1", "..\gate4\nokit-1", $R0),
  @("g4-nokit-2", "..\gate4\nokit-2", $R0),
  @("g4b-nokit-2", "..\gate4b\nokit-2", $R0),
  @("g4c-kit-2", "..\gate4c\kit-2", $R1)
)
$here = $PSScriptRoot
New-Item -ItemType Directory -Force -Path "$here\results-fix" | Out-Null
foreach ($f in $fixes) {
  $name = $f[0]; $dir = Join-Path $here $f[1]; $msg = $f[2]
  $out = "$here\results-fix\$name.jsonl"
  if (Test-Path $out) { Write-Host "${name}: already done"; continue }
  Write-Host "${name}: fixing..."
  $start = Get-Date
  Push-Location $dir
  $msg | claude -p --model haiku --output-format stream-json --verbose --permission-mode bypassPermissions | Out-File -Encoding utf8 $out
  Pop-Location
  $mins = [math]::Round(((Get-Date) - $start).TotalMinutes, 1)
  $done = (Get-Content $out -Raw) -match '"type":"result"'
  Write-Host "${name}: $(if ($done) { 'finished' } else { 'CUT OFF (no result line)' }), $mins min"
}
Write-Host "Done. Tell me; I'll read results-fix and test the fixed apps."
