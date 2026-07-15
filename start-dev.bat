@echo off
setlocal

cd /d "%~dp0"

echo [PetR&D] Starting local development environment...

if "%PET_RND_PORT%"=="" set "PET_RND_PORT=3417"

where docker >nul 2>nul
if errorlevel 1 (
  echo [PetR&D] ERROR: Docker is not installed or not available in PATH.
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [PetR&D] ERROR: npm is not installed or not available in PATH.
  exit /b 1
)

if not exist ".env" (
  if exist ".env.local.example" (
    copy ".env.local.example" ".env" >nul
    echo [PetR&D] Created .env from .env.local.example.
  ) else (
    echo [PetR&D] ERROR: .env is missing and .env.local.example was not found.
    exit /b 1
  )
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$p='.env'; $s=Get-Content -Raw $p; $s=$s -replace 'localhost:5432/pet_rnd','127.0.0.1:55432/pet_rnd' -replace 'localhost:55432/pet_rnd','127.0.0.1:55432/pet_rnd' -replace 'localhost:6379','127.0.0.1:56379' -replace 'localhost:56379','127.0.0.1:56379'; Set-Content -NoNewline -Path $p -Value $s"

if not exist "node_modules" (
  echo [PetR&D] Installing npm dependencies...
  call npm install
  if errorlevel 1 exit /b 1
)

echo [PetR&D] Starting PostgreSQL and Redis...
call npm run dev:infra
if errorlevel 1 exit /b 1

echo [PetR&D] Applying database migrations...
call npm run db:migrate:deploy
if errorlevel 1 exit /b 1

echo [PetR&D] Generating Prisma client...
call npm run prisma:generate
if errorlevel 1 exit /b 1

echo [PetR&D] Opening app and worker terminals...
start "PetR&D App" cmd /k "cd /d %~dp0 && npm run dev -- -p %PET_RND_PORT%"
start "PetR&D Worker" cmd /k "cd /d %~dp0 && npm run worker"

echo [PetR&D] Started. App: http://localhost:%PET_RND_PORT%
echo [PetR&D] Close the opened terminals to stop app and worker.
endlocal
