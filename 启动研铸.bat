@echo off
chcp 65001 >nul
cd /d "%~dp0"
title ResearchForge 研铸 — 本地深度研究素材工作台

echo ============================================================
echo   ResearchForge（研铸）正在启动...
echo ============================================================

if not exist "node_modules" (
  echo [1/3] 首次运行，正在安装依赖...
  call npm install
  if errorlevel 1 (
    echo 依赖安装失败，请确认已安装 Node.js 24+。
    pause
    exit /b 1
  )
)

if not exist "dist\client\index.html" (
  echo [2/3] 正在构建前端工作台...
  call npm run build
  if errorlevel 1 (
    echo 前端构建失败。
    pause
    exit /b 1
  )
)

echo [3/3] 启动本地服务并打开浏览器 (http://127.0.0.1:3456)...
start "" cmd /c "timeout /t 2 /nobreak >nul && start http://127.0.0.1:3456"
call npm start
pause
