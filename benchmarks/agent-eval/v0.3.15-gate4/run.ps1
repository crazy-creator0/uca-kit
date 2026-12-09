# Runs gate4.cjs until every run has a result (a model's "taskkill /IM node.exe" also stops the script).
# Usage (PowerShell, in this folder):  .\run.ps1 haiku <kit ref> 2 [kit]
param([string]$Model = "haiku", [string]$Ref = "kit/0.3.15", [int]$Runs = 2, [string]$Arms = "nokit,kit")
$want = $Runs * ($Arms.Split(",").Count)
for ($try = 1; $try -le 6; $try++) {
  node gate4.cjs $Model $Ref $Runs $Arms
  $done = @(Get-ChildItem -Path results -Filter *.json -ErrorAction SilentlyContinue).Count
  if ($done -ge $want) { Write-Host "All $want runs done."; break }
  Write-Host "Only $done of $want runs done; starting again (try $($try + 1))."
}
