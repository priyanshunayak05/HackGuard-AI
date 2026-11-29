# HackGuard AI — Hybrid Deployment Launcher (Local Backend + Docker + Cloudflare Tunnel)
Write-Host "Starting HackGuard AI Backend..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot\backend'; node --env-file=.env main.js"

Start-Sleep -Seconds 2

$cloudflared = (Get-Command cloudflared -ErrorAction SilentlyContinue)?.Source
if (-not $cloudflared) {
    $fallback = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
    if (Test-Path $fallback) { $cloudflared = $fallback }
}

if (-not $cloudflared) {
    Write-Host "cloudflared not found in PATH. Restart your terminal or install Cloudflare.cloudflared." -ForegroundColor Red
    exit 1
}

Write-Host "Starting Cloudflare Tunnel for http://localhost:5000 ..." -ForegroundColor Green
Write-Host "Copy the https://*.trycloudflare.com URL below and set VITE_API_BASE_URL=<URL>/api in Cloudflare Pages!" -ForegroundColor Yellow
& $cloudflared tunnel --url http://localhost:5000
