-- Read-only verification on an isolated HRMS test database; no schema or data writes.
-- Requires the existing Dec01 metadata view and procedure. Never execute Combined Setup on production.
SET NOCOUNT ON;
IF OBJECT_ID(N'dbo.usp_AppColumnMetadata_Get', N'P') IS NULL
    THROW 51000, 'Dec01 metadata procedure is missing.', 1;
DECLARE @Result TABLE (MetadataJson nvarchar(max));
INSERT INTO @Result EXEC dbo.usp_AppColumnMetadata_Get @TableId = 8380;
DECLARE @Json nvarchar(max) = (SELECT MetadataJson FROM @Result);
IF ISJSON(@Json) <> 1 OR ISNULL(TRY_CONVERT(int,JSON_VALUE(@Json,'$.version')),0) <> 1
    THROW 51000, 'Unexpected metadata response.', 1;
DECLARE @Expected TABLE (ColumnId int PRIMARY KEY, ColumnName sysname, SqlType sysname, SqlMaxLengthBytes int, SqlIsNullable bit, SqlIsIdentity bit);
INSERT INTO @Expected VALUES (83801,N'Id',N'int',4,0,1),(83802,N'Name',N'nvarchar',300,0,0),
 (83803,N'Code',N'nvarchar',60,0,0),(83804,N'CityName',N'nvarchar',300,1,0),
 (83805,N'IsActive',N'bit',1,0,0),(83806,N'CreatedUtc',N'datetime2',7,0,0),(83807,N'Category',N'nvarchar',60,1,0);
-- datetime2(3) uses 7 bytes in sys.columns; rowversion is intentionally technical and not registered as an editable control.
DECLARE @Actual TABLE (TableId int, ColumnId int, ColumnName sysname, SqlType sysname, SqlMaxLengthBytes int, SqlIsNullable bit, SqlIsIdentity bit, PrimaryKeyColumnId int, TableName sysname, HasExtension bit);
INSERT INTO @Actual
SELECT TableId,ColumnId,ColumnName,SqlType,SqlMaxLengthBytes,SqlIsNullable,SqlIsIdentity,PrimaryKeyColumnId,TableName,CASE WHEN Extension IS NULL THEN 0 ELSE 1 END
FROM OPENJSON(@Json,'$.rows') WITH (
 TableId int '$.core.TableId', ColumnId int '$.core.ColumnId',ColumnName sysname '$.core.ColumnName',
 SqlType sysname '$.physical.SqlType',SqlMaxLengthBytes int '$.physical.SqlMaxLengthBytes',SqlIsNullable bit '$.physical.SqlIsNullable',SqlIsIdentity bit '$.physical.SqlIsIdentity',
 PrimaryKeyColumnId int '$.physical.PrimaryKeyColumnId',TableName sysname '$.physical.TableName',Extension nvarchar(max) '$.extension' AS JSON);
IF (SELECT COUNT(*) FROM @Actual) <> 7 OR EXISTS (SELECT 1 FROM @Actual WHERE ISNULL(TableId,0)<>8380 OR ISNULL(PrimaryKeyColumnId,0)<>83801 OR ISNULL(TableName,N'')<>N'Department')
    THROW 51000, 'Department core identity/count mismatch.', 1;
IF EXISTS(SELECT ColumnId,ColumnName,SqlType,SqlMaxLengthBytes,SqlIsNullable,SqlIsIdentity FROM @Expected EXCEPT SELECT ColumnId,ColumnName,SqlType,SqlMaxLengthBytes,SqlIsNullable,SqlIsIdentity FROM @Actual)
    THROW 51000, 'Department physical column contract mismatch.', 1;
IF (SELECT COUNT(*) FROM @Actual WHERE HasExtension=1 AND ColumnId IN(83804,83807)) <> 2 OR (SELECT COUNT(*) FROM @Actual WHERE HasExtension=1)<>2
    THROW 51000, 'Department extension membership differs from the Dec01 fixture.', 1;
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id=i.object_id AND ic.index_id=i.index_id
    JOIN sys.columns c ON c.object_id=ic.object_id AND c.column_id=ic.column_id
    WHERE i.object_id=OBJECT_ID(N'dbo.Department') AND i.is_primary_key=1 AND ic.key_ordinal=1 AND c.name=N'Id'
      AND NOT EXISTS(SELECT 1 FROM sys.index_columns x WHERE x.object_id=i.object_id AND x.index_id=i.index_id AND x.key_ordinal>1))
    THROW 51000, 'Department physical primary key differs.', 1;
IF NOT EXISTS (SELECT 1 FROM sys.columns WHERE object_id=OBJECT_ID(N'dbo.Department') AND name=N'RowVersion' AND system_type_id=189 AND is_nullable=0)
    THROW 51000, 'Department technical RowVersion column is missing or invalid.', 1;
SELECT * FROM @Actual ORDER BY ColumnId;
SELECT N'PASS: Dec01 Department physical metadata and extension membership' AS Verification;
