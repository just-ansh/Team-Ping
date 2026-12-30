# start-dev.ps1 — create venv if needed, install requirements if changed, start FastAPI backend + static website
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$backendDir = Join-Path $root 'backend'
$websiteDir = Join-Path $root 'website'
$venvDir = Join-Path $backendDir '.venv'
$venvPython = Join-Path $venvDir 'Scripts\python.exe'
$requirementsFile = Join-Path $backendDir 'requirements.txt'
$hashFile = Join-Path $venvDir '.requirements.sha256'
$backendLog = Join-Path $env:TEMP 'moments-backend.log'
$backendErrLog = Join-Path $env:TEMP 'moments-backend.err.log'

if (-not (Get-Command python -ErrorAction SilentlyContinue)) { throw 'python not found; install Python 3.10+ first.' }

if (-not (Test-Path $venvPython)) {
  New-Item -ItemType Directory -Path (Split-Path $venvPython -Parent) -Force | Out-Null
  & python -m venv $venvDir
}
if (-not (Test-Path $venvPython)) { throw "venv python not found: $venvPython" }

$requirementsHash = (Get-FileHash -Path $requirementsFile -Algorithm SHA256).Hash
$needsInstall = $true
if (Test-Path $hashFile) {
  $needsInstall = ((Get-Content -Raw $hashFile).Trim() -ne $requirementsHash)
}
if ($needsInstall) {
  & $venvPython -m pip install -r $requirementsFile
  [IO.File]::WriteAllText($hashFile, $requirementsHash)
}

function Test-PortInUse {
  param([int]$Port)
  try {
    $client = [System.Net.Sockets.TcpClient]::new()
    $client.Connect('127.0.0.1', $Port)
    $client.Close()
    return $true
  } catch {
    return $false
  }
}

if (Test-PortInUse 8000 -or (Test-PortInUse 8080)) {
  throw 'One of the ports 8000/8080 is already in use.'
}

$backend = $null
try {
  $backend = Start-Process -FilePath $venvPython -ArgumentList @('-m','uvicorn','main:app','--host','127.0.0.1','--port','8000') -WorkingDirectory $backendDir -PassThru -WindowStyle Hidden -RedirectStandardOutput $backendLog -RedirectStandardError $backendErrLog

  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 500
    if ($backend.HasExited) { break }
    try {
      $resp = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 1 -ErrorAction Stop
      if ($resp.status -eq 'ok') { $ready = $true; break }
    } catch { }
  }

  if (-not $ready) {
    throw 'Backend failed to start; see ' + $backendLog
  }

  Write-Host 'Backend running at http://127.0.0.1:8000'
  Write-Host 'Website running at http://localhost:8080'
  & $venvPython -m http.server 8080 --bind 127.0.0.1 --directory $websiteDir
} finally {
  if ($backend) {
    # Kill the whole process tree: the venv launcher spawns a child python.
    & taskkill /PID $backend.Id /T /F 2>$null | Out-Null
  }
}
