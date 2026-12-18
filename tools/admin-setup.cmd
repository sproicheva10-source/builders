@echo off
setlocal
cd /d "%~dp0.."
if not exist "bin\Release\net8.0\StroiHub.dll" (
    dotnet build StroiHub.csproj -c Release
    if errorlevel 1 goto failed
)
dotnet "bin\Release\net8.0\StroiHub.dll" --local-admin-setup
if errorlevel 1 goto failed
exit /b 0
:failed
echo Start StroiHub in Development mode on this Windows account first.
pause
exit /b 1
