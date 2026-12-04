# Launch the local API and React frontend in separate visible Windows terminals.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$server = Join-Path $root 'Server'
Get-Command dotnet, npm.cmd, powershell.exe -ErrorAction Stop | Out-Null
if (-not (dotnet --list-sdks | Where-Object { $_ -match '^8\.' })) {
    throw 'Install the .NET 8 SDK before starting Code Generator.'
}
# Do not silently attach to an unrelated process or start a second local application.
foreach ($port in @(5000, 5173)) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $port is already in use. Close the existing local process before starting."
    }
}
Push-Location $root
try {
    if (-not (Test-Path 'node_modules/.bin/vite.cmd')) {
        npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed.' }
    }
}
finally { Pop-Location }

# EncodedCommand preserves spaces and quotes in a repository path.
function Start-LocalTerminal([string]$workingDirectory, [string]$command) {
    $encoded = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($command))
    Start-Process -FilePath 'powershell.exe' -WorkingDirectory $workingDirectory `
        -ArgumentList @('-NoLogo', '-NoProfile', '-NoExit', '-EncodedCommand', $encoded)
}
Start-LocalTerminal $server @'
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$env:Workspaces__EnableFilesystem = 'true'
$env:Workspaces__EnableLocalSetup = 'true'
$env:Workspaces__EnableFreshApply = 'true'
dotnet run --project CodeGenerator.Api.csproj --no-launch-profile --urls http://localhost:5000
'@
Start-LocalTerminal $root 'npm.cmd run dev -- --open'
Write-Host 'Code Generator: http://localhost:5173'
Write-Host 'Close both terminals to stop the application.'
