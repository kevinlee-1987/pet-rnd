@echo off
setlocal

cd /d "%~dp0"

if "%PET_RND_PORT%"=="" set "PET_RND_PORT=3417"

echo [PetR^&D] Stopping local development environment...

REM 1) 停 App:杀掉监听 PET_RND_PORT 的进程
echo [PetR^&D] Stopping app on port %PET_RND_PORT%...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":%PET_RND_PORT% .*LISTENING"') do (
  echo   killing PID %%P
  taskkill /PID %%P /F >nul 2>nul
)

REM 2) 停 Worker:杀掉运行 src/workers/index.ts 的 node 进程
echo [PetR^&D] Stopping worker (tsx src/workers)...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'src[\\/]workers[\\/]index' } | ForEach-Object { Write-Host ('  killing PID ' + $_.ProcessId); Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"

REM 3) 停基础设施(Postgres / Redis / MinIO)
echo [PetR^&D] Stopping Docker infrastructure (postgres, redis, minio)...
call npm run dev:infra:down

echo [PetR^&D] Stopped. (App, Worker, and infra containers)
endlocal
