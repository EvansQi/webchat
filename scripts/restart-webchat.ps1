#requires -Version 5.1
<#
.SYNOPSIS
  重启本机 WebChat 后端。

.DESCRIPTION
  只停止监听指定端口、且命令行确认为 LibreChat 的 node 进程
  （api/server/index.js），然后调用 start-webchat.ps1 重新启动。
  不会触碰其他端口或其他 Node 进程。
#>
[CmdletBinding()]
param([int]$Port = 3080)

$ErrorActionPreference = 'Stop'

$connection = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue |
  Select-Object -First 1
if ($connection) {
  $proc = Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $connection.OwningProcess) -ErrorAction SilentlyContinue
  if ($proc -and $proc.CommandLine -like '*api/server/index.js*') {
    Write-Host ("[WebChat] Stopping backend pid {0}..." -f $proc.ProcessId)
    Stop-Process -Id $proc.ProcessId -Force
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Milliseconds 500
      if (-not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) { break }
    }
  } else {
    Write-Host ("[WebChat] Port {0} is not held by the LibreChat backend; refusing to stop it." -f $Port)
    exit 1
  }
}

& (Join-Path $PSScriptRoot 'start-webchat.ps1') -Port $Port
