# Operator-only acceptance. Creates a uniquely named disposable DB; never uses a production DB.
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$ServerInstance,
    [Parameter(Mandatory = $true)][string]$GeneratedProjectRoot,
    [switch]$ConfirmCreateDisposableDatabase
)
$ErrorActionPreference = 'Stop'
if (-not $ConfirmCreateDisposableDatabase) { throw 'Explicit -ConfirmCreateDisposableDatabase is required.' }
$setup = Join-Path $GeneratedProjectRoot 'database/Review/Fresh/Complete_Setup.sql'
if (-not (Test-Path -LiteralPath $setup -PathType Leaf)) { throw 'Generate and review the curated project SQL first.' }
$null = Get-Command sqlcmd -ErrorAction Stop
$db = 'SmartOffice_M04_Test_' + [Guid]::NewGuid().ToString('N')
function Invoke-TestSql([string[]]$Arguments) {
    & sqlcmd -S $ServerInstance -E -b -V 11 @Arguments
    if ($LASTEXITCODE -ne 0) { throw "SQLCMD failed; inspect disposable database $db." }
}
Invoke-TestSql -Arguments @('-d', 'master', '-Q', "CREATE DATABASE [$db]; ALTER DATABASE [$db] SET COMPATIBILITY_LEVEL = 150;")
Write-Host "Created $db. It is retained for review; drop manually when finished."
Invoke-TestSql -Arguments @('-d', $db, '-f', '65001', '-i', $setup)
$checks = @'
SET XACT_ABORT ON;
IF NOT EXISTS (SELECT 1 FROM dbo.AppPages WHERE PageID = 1700 AND PrimaryTableID = 8400) OR NOT EXISTS (SELECT 1 FROM dbo.AppPages WHERE PageID = 1100 AND PrimaryTableID = 8380)
    THROW 51030, 'Page metadata missing.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.AppGrids WHERE GridId = 1013 AND TableId = 8400) OR NOT EXISTS (SELECT 1 FROM dbo.AppGrids WHERE GridId = 1011 AND TableId = 8380)
    THROW 51030, 'Grid metadata missing.', 1;
IF NOT EXISTS (SELECT 1 FROM dbo.AppLayoutProperties p JOIN dbo.AppLayoutMappings l ON l.LayoutID = p.LayoutID)
    THROW 51030, 'Designer properties missing.', 1;
DECLARE @countryGrid nvarchar(max), @departmentGrid nvarchar(max);
EXEC dbo.usp_LiveApplicationGrid_Execute @Operation=N'Query', @RequestJson=N'{"GridId":1013,"PageNumber":1,"PageSize":10}', @ResponseJson=@countryGrid OUTPUT;
EXEC dbo.usp_LiveApplicationGrid_Execute @Operation=N'Query', @RequestJson=N'{"GridId":1011,"PageNumber":1,"PageSize":10}', @ResponseJson=@departmentGrid OUTPUT;
IF ISNULL(TRY_CONVERT(int,JSON_VALUE(@countryGrid,'$.GridId')),0) <> 1013 OR JSON_QUERY(@countryGrid,'$.Data.Rows') IS NULL
    THROW 51032, 'Country GridID response invalid.', 1;
IF ISNULL(TRY_CONVERT(int,JSON_VALUE(@departmentGrid,'$.GridId')),0) <> 1011 OR JSON_QUERY(@departmentGrid,'$.Data.Rows') IS NULL
    THROW 51032, 'Department GridID response invalid.', 1;
BEGIN TRANSACTION;
BEGIN TRY
    DECLARE @iso CHAR(2) = (SELECT TOP (1) a.Code + b.Code FROM (VALUES ('X'),('Q'),('Z')) a(Code) CROSS JOIN (VALUES ('X'),('Q'),('Z')) b(Code) WHERE NOT EXISTS (SELECT 1 FROM dbo.Country WHERE IsoCode = a.Code + b.Code));
    IF @iso IS NULL THROW 51031, 'No disposable ISO test code available.', 1;
    INSERT dbo.Country(IsoCode, Name, IsActive) VALUES (@iso, N'M04 test', 1);
    DECLARE @country INT = CONVERT(INT, SCOPE_IDENTITY());
    UPDATE dbo.Country SET Name = N'M04 changed' WHERE Id = @country;
    IF NOT EXISTS (SELECT 1 FROM dbo.Country WHERE Id = @country AND Name = N'M04 changed') THROW 51031, 'Country CRUD failed.', 1;
    DELETE dbo.Country WHERE Id = @country;
    IF EXISTS (SELECT 1 FROM dbo.Country WHERE Id = @country) THROW 51031, 'Country delete failed.', 1;
    DECLARE @code NVARCHAR(30) = LEFT(CONVERT(NVARCHAR(36), NEWID()),30);
    INSERT dbo.Department(Code, Name, IsActive) VALUES (@code, N'M04 test', 1);
    DECLARE @department INT = CONVERT(INT, SCOPE_IDENTITY());
    DECLARE @version BINARY(8) = (SELECT RowVersion FROM dbo.Department WHERE Id = @department);
    UPDATE dbo.Department SET Name = N'M04 changed' WHERE Id = @department AND RowVersion = @version;
    IF NOT EXISTS (SELECT 1 FROM dbo.Department WHERE Id = @department AND Name = N'M04 changed' AND RowVersion <> @version) THROW 51031, 'Department concurrency failed.', 1;
    DELETE dbo.Department WHERE Id = @department;
    IF EXISTS (SELECT 1 FROM dbo.Department WHERE Id = @department) THROW 51031, 'Department delete failed.', 1;
    ROLLBACK TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
PRINT 'PASS: selected metadata identities, layout properties, GridID query, physical CRUD and Department rowversion.';
'@
Invoke-TestSql -Arguments @('-d', $db, '-Q', $checks)
Write-Host 'Database checks passed. HTTP, Designer API readback and browser acceptance remain separate.'
