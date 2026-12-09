-- Scope  : Integration
-- Module : JsonValues
-- Verify the SQL Server 2019 JSON value contract.
DECLARE @Cases TABLE (Value NVARCHAR(MAX), Expected BIT);
INSERT @Cases VALUES
    (N'"text"', 1), (N'true', 1), (N'false', 1), (N'null', 1),
    (N'123', 1), (N'-1.2e3', 1), (N'[]', 1), (N'{}', 1),
    (N'"a,b"', 1), (N'  true  ', 1), (N'1,2', 0),
    (N'', 0), (N' ', 0), (N'not json', 0), (N'1,', 0), (NULL, 0);
IF EXISTS (SELECT 1 FROM @Cases WHERE dbo.fn_IsSingleJsonValue(Value) <> Expected)
    THROW 51990, 'SQL Server 2019 JSON value validation failed.', 1;
PRINT 'PASS: single JSON value validation.';
GO
