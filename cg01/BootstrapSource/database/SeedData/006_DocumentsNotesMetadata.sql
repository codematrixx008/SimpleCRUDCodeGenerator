-- Scope  : Integration
-- Module : DocumentsNotesMetadata
SET XACT_ABORT ON;
BEGIN TRAN;
DECLARE @AppTables TABLE (TableId int,TableName sysname,PrimaryKeyColumnId int,TableLabel nvarchar(100),SoftDeleteColumnName sysname);
INSERT @AppTables VALUES
(8430,N'Documents',84301,N'Documents',N'IsDeleted'),(8440,N'Notes',84401,N'Notes',N'IsDeleted');
IF EXISTS (SELECT t.TableId,t.TableName,t.PrimaryKeyColumnId,t.TableLabel,t.SoftDeleteColumnName FROM dbo.AppTables t JOIN @AppTables s ON t.TableId=s.TableId
    EXCEPT SELECT TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName FROM @AppTables)
    THROW 51831, 'Conflicting AppTables ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppTables(TableId,TableName,PrimaryKeyColumnId,TableLabel,SoftDeleteColumnName)
SELECT s.TableId,s.TableName,s.PrimaryKeyColumnId,s.TableLabel,s.SoftDeleteColumnName FROM @AppTables s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppTables t WHERE t.TableId=s.TableId);

DECLARE @AppColumns TABLE (ColumnId int,TableId int,ColumnName sysname,DataType nvarchar(32));
INSERT @AppColumns VALUES
(84301,8430,N'DocumentId',N'integer'),(84302,8430,N'Title',N'text'),(84303,8430,N'DocumentTypeChoiceId',N'integer'),(84304,8430,N'CreatedUtc',N'datetime'),(84305,8430,N'ModifiedUtc',N'datetime'),
(84401,8440,N'NoteId',N'integer'),(84402,8440,N'Subject',N'text'),(84403,8440,N'CreatedUtc',N'datetime'),(84404,8440,N'ModifiedUtc',N'datetime');
IF EXISTS (SELECT t.ColumnId,t.TableId,t.ColumnName,t.DataType FROM dbo.AppColumns t JOIN @AppColumns s ON t.ColumnId=s.ColumnId
    EXCEPT SELECT ColumnId,TableId,ColumnName,DataType FROM @AppColumns)
    THROW 51831, 'Conflicting AppColumns ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppColumns(ColumnId,TableId,ColumnName,DataType)
SELECT s.ColumnId,s.TableId,s.ColumnName,s.DataType FROM @AppColumns s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppColumns t WHERE t.ColumnId=s.ColumnId);

DECLARE @AppGrids TABLE (GridId int,TableId int,RowIdColumnId int,OpenTabId int,SchemaVersion int);
INSERT @AppGrids VALUES
(1019,8430,84301,NULL,1),(1020,8440,84401,NULL,1);
IF EXISTS (SELECT t.GridId,t.TableId,t.RowIdColumnId,t.OpenTabId,t.SchemaVersion FROM dbo.AppGrids t JOIN @AppGrids s ON t.GridId=s.GridId
    EXCEPT SELECT GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion FROM @AppGrids)
    THROW 51831, 'Conflicting AppGrids ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppGrids(GridId,TableId,RowIdColumnId,OpenTabId,SchemaVersion,ExecutionMode,ExecutionRouteKey)
SELECT s.GridId,s.TableId,s.RowIdColumnId,s.OpenTabId,s.SchemaVersion,'Specialized',CASE s.GridId WHEN 1019 THEN 'OwnerDocuments' ELSE 'OwnerNotes' END FROM @AppGrids s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGrids t WHERE t.GridId=s.GridId);

DECLARE @AppGridSources TABLE (SourceId int,GridId int,TableId int,ParentSourceId int,RelationId int);
INSERT @AppGridSources VALUES
(1019,1019,8430,NULL,NULL),(1020,1020,8440,NULL,NULL);
IF EXISTS (SELECT t.SourceId,t.GridId,t.TableId,t.ParentSourceId,t.RelationId FROM dbo.AppGridSources t JOIN @AppGridSources s ON t.SourceId=s.SourceId
    EXCEPT SELECT SourceId,GridId,TableId,ParentSourceId,RelationId FROM @AppGridSources)
    THROW 51831, 'Conflicting AppGridSources ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppGridSources(SourceId,GridId,TableId,ParentSourceId,RelationId)
SELECT s.SourceId,s.GridId,s.TableId,s.ParentSourceId,s.RelationId FROM @AppGridSources s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridSources t WHERE t.SourceId=s.SourceId);

DECLARE @AppGridColumns TABLE (GridId int,ColumnId int,ColumnHeader nvarchar(150),ColumnOrder int,IsHidden bit,IsLink bit,DisplayType nvarchar(32),Searchable bit,ValueKind nvarchar(24));
INSERT @AppGridColumns VALUES
(1019,84301,N'ID',0,1,0,N'integer',0,NULL),(1019,84302,N'Title',1,0,0,N'text',1,NULL),(1019,84303,N'Type',2,0,0,N'integer',0,NULL),(1019,84304,N'Created',3,0,0,N'datetime',0,N'instant'),(1019,84305,N'Modified',4,1,0,N'datetime',0,N'instant'),
(1020,84401,N'ID',0,1,0,N'integer',0,NULL),(1020,84402,N'Subject',1,0,0,N'text',1,NULL),(1020,84403,N'Created',2,0,0,N'datetime',0,N'instant'),(1020,84404,N'Modified',3,1,0,N'datetime',0,N'instant');
IF EXISTS (SELECT t.GridId,t.ColumnId,t.ColumnHeader,t.ColumnOrder,t.IsHidden,t.IsLink,t.DisplayType,t.Searchable,t.ValueKind FROM dbo.AppGridColumns t JOIN @AppGridColumns s ON t.GridId=s.GridId AND t.ColumnId=s.ColumnId
    EXCEPT SELECT GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind FROM @AppGridColumns)
    THROW 51831, 'Conflicting AppGridColumns ID in Documents and Notes initial metadata seed.', 1;
INSERT dbo.AppGridColumns(GridId,ColumnId,ColumnHeader,ColumnOrder,IsHidden,IsLink,DisplayType,Searchable,ValueKind)
SELECT s.GridId,s.ColumnId,s.ColumnHeader,s.ColumnOrder,s.IsHidden,s.IsLink,s.DisplayType,s.Searchable,s.ValueKind FROM @AppGridColumns s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppGridColumns t WHERE t.GridId=s.GridId AND t.ColumnId=s.ColumnId);

IF EXISTS (SELECT 1 FROM dbo.AppChoicesGroups WHERE (Id=5 OR GroupKey=N'document-type') AND (Id<>5 OR GroupKey<>N'document-type'))
    THROW 51056, 'Document choice group identity mismatch.', 1;
SET IDENTITY_INSERT dbo.AppChoicesGroups ON;
IF NOT EXISTS (SELECT 1 FROM dbo.AppChoicesGroups WHERE Id=5)
    INSERT dbo.AppChoicesGroups(Id,GroupKey,GroupName) VALUES(5,N'document-type',N'Document Type');
SET IDENTITY_INSERT dbo.AppChoicesGroups OFF;
DECLARE @DocumentGroupId INT=5;
INSERT dbo.AppChoices(GroupId,ChoiceCode,ChoiceName)
SELECT @DocumentGroupId,c.Code,c.Label FROM (VALUES (N'general',N'General'),(N'agreement',N'Agreement'),(N'certificate',N'Certificate')) c(Code,Label)
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppChoices WHERE GroupId=@DocumentGroupId AND ChoiceCode=c.Code);
COMMIT;
GO
