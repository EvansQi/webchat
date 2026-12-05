#requires -Version 5.1
<#
.SYNOPSIS
  启动本机 WebChat（LibreChat 修改版）。

.DESCRIPTION
  - 确保 MongoDB Windows 服务在运行
  - 3080 上已有 LibreChat 时直接打开浏览器
  - 没有后端时以隐藏窗口启动，日志写入 logs\backend.out.log / backend.err.log
  - 本脚本不会停止任何进程；需要重启请运行 restart-webchat.ps1

.PARAMETER Port
  监听端口，默认 3080。

.PARAMETER CheckOnly
  只打印当前状态，不做任何启动操作。

.PARAMETER NoBrowser
  启动后不自动打开浏览器。
#>
[CmdletBinding()]
param(
  [int]$Port = 3080,
  [switch]$CheckOnly,
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $repo 'logs'

function Write-Status([string]$message) {
  Write-Host ("[WebChat] {0}" -f $message)
}

function Get-Listener([int]$listenPort) {
  return Get-NetTCPConnection -LocalPort $listenPort -State Listen -ErrorAction SilentlyContinue |
    Select-Object -First 1
}

function Test-LibreChatProcess($connection) {
  if (-not $connection) { return $false }
  $proc = Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $connection.OwningProcess) -ErrorAction SilentlyContinue
  return [bool]($proc -and $proc.CommandLine -like '*api/server/index.js*')
}

function Get-IndexAsset([string]$html) {
  if ($html -match 'assets/index\.[A-Za-z0-9_-]+\.js') { return $Matches[0] }
  return $null
}

function Wait-ForHttp([int]$listenPort, [int]$timeoutSeconds) {
  $deadline = (Get-Date).AddSeconds($timeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    try {
      $response = Invoke-WebRequest -Uri ("http://localhost:{0}/" -f $listenPort) -UseBasicParsing -TimeoutSec 2
      if ($response.StatusCode -eq 200) { return $true }
    } catch {
      Start-Sleep -Milliseconds 500
    }
  }
  return $false
}

# --- MongoDB ---------------------------------------------------------------
$mongoService = Get-Service -Name MongoDB -ErrorAction SilentlyContinue
if ($mongoService) {
  if ($mongoService.Status -ne 'Running') {
    if ($CheckOnly) {
      Write-Status 'MongoDB service is stopped (would start it).'
    } else {
      try {
        Start-Service MongoDB
        Write-Status 'Started MongoDB service.'
      } catch {
        Write-Status ("Could not start MongoDB service: {0}" -f $_.Exception.Message)
      }
    }
  }
} else {
  Write-Status 'MongoDB service not found; expecting an externally managed MongoDB.'
}

# --- Current state ---------------------------------------------------------
$listener = Get-Listener -listenPort $Port
$isLibreChat = Test-LibreChatProcess $listener
$servedAsset = $null
$builtAsset = $null
$stale = $false

if ($isLibreChat) {
  try {
    $response = Invoke-WebRequest -Uri ("http://localhost:{0}/" -f $Port) -UseBasicParsing -TimeoutSec 5
    $servedAsset = Get-IndexAsset $response.Content
  } catch { }

  $indexPath = Join-Path $repo 'client\dist\index.html'
  if (Test-Path $indexPath) {
    $builtAsset = Get-IndexAsset (Get-Content $indexPath -Raw)
  }
  if ($builtAsset -and $servedAsset -and $servedAsset -ne $builtAsset) {
    $stale = $true
  }
}

if ($CheckOnly) {
  $ownerText = 'free'
  if ($listener) { $ownerText = ("pid {0}, LibreChat={1}" -f $listener.OwningProcess, $isLibreChat) }
  Write-Status ("Port {0}: {1}" -f $Port, $ownerText)
  Write-Status ("served={0} built={1} stale={2}" -f $servedAsset, $builtAsset, $stale)
  exit 0
}

if ($isLibreChat) {
  Write-Status ("Already running (pid {0})." -f $listener.OwningProcess)
  if ($stale) {
    Write-Status 'Frontend build changed; run scripts\restart-webchat.ps1 to serve the new build.'
  }
  if (-not $NoBrowser) { Start-Process ("http://localhost:{0}" -f $Port) }
  exit 0
}

if ($listener) {
  Write-Status ("Port {0} is used by pid {1}, which is not the LibreChat backend. Aborting." -f $Port, $listener.OwningProcess)
  exit 1
}

# --- Start -----------------------------------------------------------------
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
Write-Status 'Starting backend...'

# The shell PORT overrides the value in .env, so the shortcut's port is authoritative.
$env:PORT = [string]$Port
$stdoutLog = Join-Path $logDir 'backend.out.log'
$stderrLog = Join-Path $logDir 'backend.err.log'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
foreach ($logFile in @($stdoutLog, $stderrLog)) {
  if (Test-Path -LiteralPath $logFile) {
    $archive = '{0}.{1}.log' -f $logFile, $stamp
    Move-Item -LiteralPath $logFile -Destination $archive -Force
  }
}
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npm) { $npm = Get-Command npm -ErrorAction SilentlyContinue }
if (-not $npm) {
  Write-Status 'npm not found in PATH; cannot start the backend.'
  exit 1
}
Start-Process -FilePath $npm.Source -ArgumentList 'run', 'backend' -WorkingDirectory $repo `
  -WindowStyle Hidden -RedirectStandardOutput $stdoutLog -RedirectStandardError $stderrLog | Out-Null

if (Wait-ForHttp -listenPort $Port -timeoutSeconds 60) {
  Write-Status ("WebChat is up at http://localhost:{0}" -f $Port)
  if (-not $NoBrowser) { Start-Process ("http://localhost:{0}" -f $Port) }
  exit 0
}

Write-Status ("Backend did not respond in time. See {0} and {1}" -f $stdoutLog, $stderrLog)
exit 1
