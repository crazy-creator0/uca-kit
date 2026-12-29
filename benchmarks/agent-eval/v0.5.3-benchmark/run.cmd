@echo off
rem A model that stops every node.exe also stops the runner; this starts it again. Finished builds are skipped.
cd /d "%~dp0"
if exist results\check.txt findstr /b /c:"OK" results\check.txt >nul 2>&1 && goto go
node bench.cjs check
findstr /b /c:"OK" results\check.txt >nul 2>&1 || goto end
:go
for /L %%i in (1,1,30) do if not exist results\all-done.txt node bench.cjs
:end
pause
