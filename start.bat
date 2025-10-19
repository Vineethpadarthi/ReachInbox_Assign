@echo off
REM ReachInbox Onebox Startup Script for Windows

echo 🚀 Starting ReachInbox Onebox...

REM Check if Docker is running
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Docker is not running. Please start Docker and try again.
    pause
    exit /b 1
)

REM Check if .env file exists
if not exist .env (
    echo ⚠️  .env file not found. Copying from env.example...
    copy env.example .env
    echo 📝 Please edit .env file with your configuration before running again.
    pause
    exit /b 1
)

REM Start infrastructure services
echo 🐳 Starting Elasticsearch and Qdrant...
docker-compose up -d

REM Wait for services to be ready
echo ⏳ Waiting for services to be ready...
timeout /t 10 /nobreak >nul

REM Check if Elasticsearch is ready
echo 🔍 Checking Elasticsearch health...
for /l %%i in (1,1,30) do (
    curl -s http://localhost:9200/_cluster/health >nul 2>&1
    if !errorlevel! equ 0 (
        echo ✅ Elasticsearch is ready!
        goto :qdrant_check
    )
    timeout /t 2 /nobreak >nul
)
echo ❌ Elasticsearch failed to start. Check docker-compose logs.
pause
exit /b 1

:qdrant_check
REM Check if Qdrant is ready
echo 🔍 Checking Qdrant health...
for /l %%i in (1,1,30) do (
    curl -s http://localhost:6333/health >nul 2>&1
    if !errorlevel! equ 0 (
        echo ✅ Qdrant is ready!
        goto :build_app
    )
    timeout /t 2 /nobreak >nul
)
echo ❌ Qdrant failed to start. Check docker-compose logs.
pause
exit /b 1

:build_app
REM Build the application
echo 🔨 Building TypeScript application...
npm run build

if %errorlevel% neq 0 (
    echo ❌ Build failed. Please check the errors above.
    pause
    exit /b 1
)

echo ✅ Build successful!

REM Start the application
echo 🎯 Starting ReachInbox Onebox server...
npm start

pause
