# Copies shared/ core into the extension and website copies (run after editing shared/)
$root = Split-Path $PSScriptRoot -Parent
$extLib = Join-Path $root 'extension\src\lib'
$webJs = Join-Path $root 'website\js'
New-Item -ItemType Directory -Force -Path $extLib, $webJs | Out-Null

Copy-Item -Force (Join-Path $root 'shared\model.js') (Join-Path $extLib 'model.js')
Write-Host "synced shared\model.js -> $extLib\model.js"

foreach ($f in @('model.js', 'exporters.js')) {
  Copy-Item -Force (Join-Path $root "shared\$f") (Join-Path $webJs $f)
  Write-Host "synced shared\$f -> $webJs\$f"
}
