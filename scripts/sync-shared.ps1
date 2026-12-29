# Copies shared/ core into the extension and website copies (run after editing shared/)
$root = Split-Path $PSScriptRoot -Parent
$files = @('model.js', 'exporters.js')
$targets = @(
  (Join-Path $root 'extension\src\lib'),
  (Join-Path $root 'website\js')
)
foreach ($t in $targets) {
  New-Item -ItemType Directory -Force -Path $t | Out-Null
  foreach ($f in $files) {
    Copy-Item -Force (Join-Path $root "shared\$f") (Join-Path $t $f)
    Write-Host "synced shared\$f -> $t\$f"
  }
}
