@echo off
rem Each build runs Codex with full access and without questions, in its own folder under work\.
rem A model that stops every node.exe also stops the runner; this starts it again. Finished parts are skipped.
cd /d "%~dp0"
if exist results\check.txt findstr /b /c:"OK" results\check.txt >nul 2>&1 && goto go
node spar.cjs check
findstr /b /c:"OK" results\check.txt >nul 2>&1 || goto end
:go
for /L %%i in (1,1,30) do if not exist results\all-done.txt (node spar.cjs & if errorlevel 3 goto end)
:end
pause
