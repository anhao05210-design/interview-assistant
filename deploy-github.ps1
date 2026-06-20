# 一键推送到 GitHub 并启用 Pages
# 用法: 在 PowerShell 中运行 .\deploy-github.ps1

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "=== 面试智答 · 部署到 GitHub ===" -ForegroundColor Cyan

if (-not (Test-Path .git)) {
    Write-Host "未找到 git 仓库，请先运行 git init" -ForegroundColor Red
    exit 1
}

$remote = git remote get-url origin 2>$null
if (-not $remote) {
    git remote add origin "https://github.com/anhao05210-design/interview-assistant.git"
    Write-Host "已添加远程: origin -> interview-assistant"
}

Write-Host "`n[1/2] 推送到 GitHub..." -ForegroundColor Yellow
Write-Host "若尚未创建仓库，请先在浏览器打开:" -ForegroundColor Gray
Write-Host "  https://github.com/new  仓库名: interview-assistant  选 Public`n" -ForegroundColor Gray

try {
    git -c http.proxy= -c https.proxy= push -u origin main
} catch {
    git push -u origin main
}

Write-Host "`n[2/2] GitHub Pages 链接（推送成功后约 1-3 分钟生效）:" -ForegroundColor Green
Write-Host "  https://anhao05210-design.github.io/interview-assistant/" -ForegroundColor White
Write-Host "`n首次部署请在 GitHub 仓库 Settings -> Pages -> Source 选择 GitHub Actions" -ForegroundColor Gray
