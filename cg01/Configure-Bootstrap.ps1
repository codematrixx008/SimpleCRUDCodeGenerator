# Run once from the extracted complete testing package, before starting the API.
# Only the local Development configuration key is changed. No SQL or target writes.
$ErrorActionPreference = 'Stop'
$bootstrap = (Get-Item -LiteralPath (Join-Path $PSScriptRoot 'BootstrapSource')).FullName
$settings = Join-Path $PSScriptRoot 'SmartOffice-CodeGenerator\Server\appsettings.Development.json'
$inventoryPath = Join-Path $bootstrap 'base-project-manifest.json'
$manifestHash = (Get-FileHash -LiteralPath $inventoryPath -Algorithm SHA256).Hash.ToLowerInvariant()
if ($manifestHash -ne 'e394290acc480d7a38e7cc67148af46ed9ab2b7bee4ff726701c87ccb409ae93') { throw 'Bootstrap inventory bytes do not match the delivered AR03 pack. Extract a clean copy.' }
$inventory = Get-Content -LiteralPath $inventoryPath -Raw -Encoding UTF8 | ConvertFrom-Json
if ($inventory.fileCount -ne 1870 -or $inventory.files.Count -ne 1870) { throw 'Unexpected bootstrap file count.' }
foreach ($entry in $inventory.files) {
    $file = Join-Path $bootstrap $entry.relativePath
    $item = Get-Item -LiteralPath $file
    if ($item.PSIsContainer -or $item.Length -ne $entry.sizeBytes -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.sha256) {
        throw "Bootstrap file does not match inventory: $($entry.relativePath)"
    }
}
$config = Get-Content -LiteralPath $settings -Raw -Encoding UTF8 | ConvertFrom-Json
if ($null -eq $config.Workspaces) { throw 'Expected Workspaces configuration is missing.' }
$config.Workspaces | Add-Member -NotePropertyName BootstrapSourceRoot -NotePropertyValue $bootstrap -Force
$output = $config | ConvertTo-Json -Depth 100
[System.IO.File]::WriteAllText($settings, $output + [Environment]::NewLine, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Verified 1870 bootstrap files. Configured BootstrapSourceRoot: $bootstrap"
Write-Host 'Restart the Code Generator API in Development mode. Existing environment-variable or user-secret overrides must agree with this path.'
