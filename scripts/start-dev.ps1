# start-dev.ps1 - create venv if needed, install requirements if changed,
# stop old dev services listening on 8000/8080, then start FastAPI backend + static website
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
$websiteLog = Join-Path $env:TEMP 'moments-website.log'
$websiteErrLog = Join-Path $env:TEMP 'moments-website.err.log'

function Get-PortListenerPids {
  param([int]$Port)
  $found = @()
  try {
    $conns = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue
    if ($conns) {
      $found = @($conns | ForEach-Object { [int]$_.OwningProcess } | Where-Object { $_ -gt 0 } | Select-Object -Unique)
    }
  } catch { }
  if (-not $found -or $found.Count -eq 0) {
    try {
      $lines = & netstat -ano -p tcp 2>$null
      foreach ($line in $lines) {
        if ($line -match "^\s*TCP\s+\S+:$Port\s+\S+\s+LISTENING\s+(\d+)\s*$") {
          $found += [int]$Matches[1]
        }
      }
      $found = @($found | Where-Object { $_ -gt 0 } | Select-Object -Unique)
    } catch { }
  }
  return @($found)
}

function Test-IsOurDevService {
  param([int]$Port, $Proc)
  if (-not $Proc) { return $false }
  $cmd = ([string]$Proc.CommandLine).ToLowerInvariant()
  if (-not $cmd) { return $false }
  if ($Port -eq 8000) {
    return ($cmd -match 'uvicorn' -and $cmd -match 'main:app')
  }
  if ($Port -eq 8080) {
    return ($cmd -match 'http\.server' -and $cmd -match '8080')
  }
  return $false
}

function Stop-ProcessTree {
  param([int]$ProcessId)
  if ($ProcessId -le 0) { return }
  if (-not (Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)) { return }
  try {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = Join-Path $env:SystemRoot 'System32\taskkill.exe'
    $psi.Arguments = "/PID $ProcessId /T /F"
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $p = [System.Diagnostics.Process]::Start($psi)
    [void]$p.WaitForExit(5000)
  } catch { }
  try { Stop-Process -Id $ProcessId -Force -ErrorAction SilentlyContinue } catch { }
}

function Wait-PortFree {
  param([int]$Port, [int]$TimeoutMs = 5000)
  $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
  while ((Get-Date) -lt $deadline) {
    if ((@(Get-PortListenerPids -Port $Port)).Count -eq 0) { return $true }
    Start-Sleep -Milliseconds 200
  }
  return ((@(Get-PortListenerPids -Port $Port)).Count -eq 0)
}

function Stop-OldDevServices {
  param([int[]]$Ports = @(8000, 8080))
  foreach ($port in $Ports) {
    $listenerPids = @(Get-PortListenerPids -Port $port)
    if ($listenerPids.Count -eq 0) { continue }
    foreach ($listenerPid in $listenerPids) {
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $listenerPid" -ErrorAction SilentlyContinue
      $name = if ($proc) { $proc.Name } else { 'unknown' }
      $cmd = if ($proc -and $proc.CommandLine) { $proc.CommandLine.Trim() } else { '' }
      if (-not (Test-IsOurDevService -Port $port -Proc $proc)) {
        throw "Port $port is in use by $name (PID $listenerPid): $cmd`nStop it manually before retrying."
      }
      Write-Host "Stopping old dev service on port $port (PID $listenerPid`: $name $cmd)"
      if ($proc -and $proc.ParentProcessId) {
        $parentPid = [int]$proc.ParentProcessId
        if ($parentPid -gt 0 -and $parentPid -ne $listenerPid) {
          $parentProc = Get-CimInstance Win32_Process -Filter "ProcessId = $parentPid" -ErrorAction SilentlyContinue
          if ($parentProc -and (Test-IsOurDevService -Port $port -Proc $parentProc)) {
            Stop-ProcessTree -ProcessId $parentPid
          }
        }
      }
      Stop-ProcessTree -ProcessId $listenerPid
    }
    if (-not (Wait-PortFree -Port $port -TimeoutMs 5000)) {
      throw "Port $port is still in use after stopping old services."
    }
  }
}

$backend = $null
$website = $null

try {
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
    Write-Host 'Installing backend requirements...'
    & $venvPython -m pip install --disable-pip-version-check -q -r $requirementsFile
    if ($LASTEXITCODE -ne 0) { throw 'pip install failed.' }
    Set-Content -Path $hashFile -Value $requirementsHash -NoNewline -Encoding ASCII
  }

  Stop-OldDevServices -Ports @(8000, 8080)

  Write-Host 'Starting backend...'
  $backend = Start-Process -FilePath $venvPython `
    -ArgumentList @('-m', 'uvicorn', 'main:app', '--host', '127.0.0.1', '--port', '8000') `
    -WorkingDirectory $backendDir -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $backendLog -RedirectStandardError $backendErrLog

  $health = $null
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 500
    if ($backend.HasExited) {
      $tail = if (Test-Path $backendErrLog) { (Get-Content -Raw $backendErrLog -ErrorAction SilentlyContinue) } else { '' }
      throw "Backend exited before becoming ready.`n$tail"
    }
    try {
      $health = Invoke-RestMethod -Uri 'http://127.0.0.1:8000/api/health' -TimeoutSec 2
      if ($health -and $health.status -eq 'ok') { break }
    } catch { }
  }
  if (-not $health -or $health.status -ne 'ok') {
    $tail = if (Test-Path $backendErrLog) { (Get-Content -Raw $backendErrLog -ErrorAction SilentlyContinue) } else { '' }
    throw "Backend did not become healthy on http://127.0.0.1:8000.`n$tail"
  }

  Write-Host 'Starting website...'
  $website = Start-Process -FilePath $venvPython `
    -ArgumentList @('-m', 'http.server', '8080', '--bind', '127.0.0.1', '--directory', "`"$websiteDir`"") `
    -WorkingDirectory $root -PassThru -WindowStyle Hidden `
    -RedirectStandardOutput $websiteLog -RedirectStandardError $websiteErrLog

  $siteReady = $false
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 300
    if ($website.HasExited) { break }
    try {
      $res = Invoke-WebRequest -Uri 'http://127.0.0.1:8080/gallery.html' -UseBasicParsing -TimeoutSec 2
      if ($res.StatusCode -eq 200) { $siteReady = $true; break }
    } catch { }
  }
  if (-not $siteReady) {
    $tail = if (Test-Path $websiteErrLog) { (Get-Content -Raw $websiteErrLog -ErrorAction SilentlyContinue) } else { '' }
    throw "Website did not start on http://localhost:8080.`n$tail"
  }

  Write-Host ''
  Write-Host 'Backend running at http://127.0.0.1:8000 (health: /api/health, docs: /docs)'
  Write-Host 'Website running at http://localhost:8080 (open http://localhost:8080/gallery.html)'
  Write-Host "Backend log: $backendLog"
  Write-Host 'Press Ctrl+C to stop both services.'

  while ($true) {
    Start-Sleep -Seconds 1
    if ($backend.HasExited) { throw "Backend stopped unexpectedly (exit code $($backend.ExitCode)). See $backendErrLog." }
    if ($website.HasExited) { throw "Website server stopped unexpectedly (exit code $($website.ExitCode)). See $websiteErrLog." }
  }
} finally {
  if ($website) {
    # Kill the whole tree: the venv launcher spawns a child python process.
    Stop-ProcessTree -ProcessId $website.Id
  }
  if ($backend) {
    Stop-ProcessTree -ProcessId $backend.Id
  }
}