# Dot-source from PowerShell. Changes only this process's build environment.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string] $BuildDir
)

$buildRoot = (Resolve-Path -LiteralPath $BuildDir -ErrorAction Stop).ProviderPath
$checkout = Split-Path -Parent $PSScriptRoot
foreach ($component in @('deps\pnpm-lock.yaml', 'runtime\node.exe', 'mini\mini-index.json', 'playwright-core\index.mjs')) {
    if (-not (Test-Path -LiteralPath (Join-Path $buildRoot $component) -PathType Leaf)) {
        throw "Missing $component. Run tools/prepare.py with a fresh build directory first."
    }
}
$env:WB_SOURCE = $checkout
$env:WB_DEV_HOME = $buildRoot
$env:WB_DEPS = Join-Path $buildRoot 'deps'
$env:WB_NODE = Join-Path $buildRoot 'runtime\node.exe'
$env:WB_PWSH = (Get-Process -Id $PID).Path
$env:WB_MINI_HOME = Join-Path $buildRoot 'mini'
$env:WB_MINI_CACHE = Join-Path $buildRoot 'mini-cache'
$env:PLAYWRIGHT_MJS = Join-Path $buildRoot 'playwright-core\index.mjs'
$env:Path = (Split-Path -Parent $env:WB_NODE) + ';' + $env:Path
$env:PYTHONUTF8 = '1'
$env:PYTHONDONTWRITEBYTECODE = '1'
Write-Output "xSuperAgent build environment ready in $buildRoot"
