-- Scope  : Integration
-- Module : USP_Grid_ExecuteCore
-- Final definition from source 51.
CREATE OR ALTER PROCEDURE dbo.USP_Grid_ExecuteCore
    @ExpectedGridId int,
    @Operation nvarchar(20),
    @RequestJson nvarchar(max),
    @UserId int = NULL,
    @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    -- 01. Validate request envelope and trusted entry point.
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    SET @ResponseJson = NULL;
    IF @Operation IS NULL OR @Operation NOT IN (N'Query',N'Chooser',N'Distinct',N'Export',N'ExportRows') THROW 51200,'Unsupported Grid operation',1;
    IF @RequestJson IS NULL OR LEN(@RequestJson)>262144 OR ISJSON(@RequestJson)<>1 THROW 51201,'Invalid or oversized JSON request',1;
    IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE LOWER([key])=N'gridid')<>1
        OR NOT EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key] COLLATE Latin1_General_100_BIN2=N'GridId'
            AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
        THROW 51202,'Invalid GridId envelope',1;
    DECLARE @GridId int = TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    IF @GridId IS NULL OR @ExpectedGridId IS NULL OR @GridId<>@ExpectedGridId
        THROW 51202,'Unregistered GridId',1;
    DECLARE @Mode varchar(16),@RootTableId int,@RootKeyName sysname,
            @TableName sysname,@SoftDelete sysname,@ObjectId int;
    DECLARE @RowId int,@Version int,@OpenTabId int;
    SELECT @Mode=ExecutionMode,@RowId=RowIdColumnId,@Version=SchemaVersion,@OpenTabId=OpenTabId
    FROM dbo.AppGrids WHERE GridId=@GridId;
    IF @Mode IS NULL THROW 51202,'Unregistered GridId',1;
    IF @UserId IS NOT NULL AND NOT EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=@UserId AND IsActive=1)
        THROW 51203,'Unknown/inactive demo UserId',1;
    IF @RowId IS NULL OR @Version IS NULL OR @Version<1 THROW 51204,'Invalid Grid metadata',1;

    IF @Mode='Standard'
    BEGIN
        IF @GridId>1041 AND @Operation IN (N'Export',N'ExportRows')
            THROW 51200,'Export registration is not enabled for this GridId',1;
        IF NOT (@GridId BETWEEN 1010 AND 1015 OR @GridId BETWEEN 1042 AND 1999)
            THROW 51202,'Unapproved Standard GridId',1;
        SELECT @RootTableId=g.TableId,@RootKeyName=c.ColumnName,@TableName=t.TableName,
               @SoftDelete=t.SoftDeleteColumnName,@ObjectId=OBJECT_ID(N'dbo.'+QUOTENAME(t.TableName),N'U')
        FROM dbo.AppGrids g
        JOIN dbo.AppTables t ON t.TableId=g.TableId AND t.IsStandardGridSource=1
        JOIN dbo.AppColumns c ON c.ColumnId=g.RowIdColumnId AND c.TableId=g.TableId
        WHERE g.GridId=@GridId AND g.RowIdColumnId=t.PrimaryKeyColumnId
          AND c.DataType=N'integer';
        IF @ObjectId IS NULL OR @RootKeyName IS NULL
            THROW 51207,'Unapproved Standard root or RowId',1;
        -- Only trusted deployment metadata can opt a physical domain table into Standard execution.
        -- Protected infrastructure and owner-scoped roots may never use this route.
        IF @TableName IN (N'Users',N'Roles',N'UserRoles',N'ApplicationLogs',N'Phones',N'Addresses',
                          N'Documents',N'Notes',N'AppChoices',N'AppChoicesGroups',N'FileAsset',N'UserSessions')
           OR @TableName LIKE N'App%' OR @TableName LIKE N'User%' OR @TableName LIKE N'Notification%'
           OR @TableName LIKE N'Document%' OR @TableName LIKE N'Profile%'
            THROW 51207,'Protected Standard root',1;
        IF NOT EXISTS(SELECT 1 FROM sys.columns c
            JOIN sys.index_columns ic ON ic.object_id=c.object_id AND ic.column_id=c.column_id AND ic.key_ordinal=1
            JOIN sys.indexes i ON i.object_id=ic.object_id AND i.index_id=ic.index_id
            WHERE c.object_id=@ObjectId AND c.name=@RootKeyName AND c.is_nullable=0
              AND TYPE_NAME(c.system_type_id)=N'int' AND i.is_unique=1 AND i.is_disabled=0
              AND i.has_filter=0 AND i.is_hypothetical=0
              AND (SELECT COUNT(*) FROM sys.index_columns k WHERE k.object_id=i.object_id AND k.index_id=i.index_id AND k.key_ordinal>0)=1)
            THROW 51206,'Standard RowId must be a non-null unique INT',1;
        IF @SoftDelete IS NOT NULL AND NOT EXISTS(SELECT 1 FROM sys.columns c
            WHERE c.object_id=@ObjectId AND c.name=@SoftDelete AND TYPE_NAME(c.system_type_id)=N'bit' AND c.is_nullable=0)
            THROW 51207,'Invalid Standard soft-delete column',1;
        IF (SELECT COUNT(*) FROM dbo.AppGridSources WHERE GridId=@GridId)<>1
            THROW 51205,'Standard Grid requires exactly one root source',1;
        IF EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode'
            OR ([key]=N'ContextIds' AND [type]<>5))
           OR EXISTS(SELECT 1 FROM OPENJSON(JSON_QUERY(@RequestJson,'$.ContextIds')))
            THROW 51713,'Invalid standalone list context',1;
    END
    ELSE IF @Mode='Specialized'
    BEGIN
        SET @RootTableId=CASE @GridId
          WHEN 1003 THEN 8320 WHEN 1004 THEN 8330 WHEN 1005 THEN 8320 WHEN 1006 THEN 8330 WHEN 1007 THEN 8350 WHEN 1008 THEN 8350 WHEN 1009 THEN 8360 WHEN 1016 THEN 8370 WHEN 1017 THEN 8410 WHEN 1018 THEN 8420 WHEN 1019 THEN 8430 WHEN 1020 THEN 8440 WHEN 1021 THEN 8450 WHEN 1022 THEN 8450 WHEN 1024 THEN 8470 WHEN 1025 THEN 8480 WHEN 1026 THEN 8490 WHEN 1027 THEN 8500 WHEN 1028 THEN 8510 WHEN 1029 THEN 8510 WHEN 1030 THEN 8550 WHEN 1031 THEN 8430 WHEN 1032 THEN 8580 WHEN 1033 THEN 8620 WHEN 1034 THEN 8620 WHEN 1035 THEN 8620 WHEN 1036 THEN 8620 WHEN 1037 THEN 8630 WHEN 1038 THEN 8630 WHEN 1039 THEN 8640 WHEN 1040 THEN 8650 WHEN 1041 THEN 8640 END;
        SET @RootKeyName=CASE
          WHEN @GridId IN (1003,1005) THEN N'phoneId'
          WHEN @GridId IN (1004,1006) THEN N'addressId'
          WHEN @GridId =1016 THEN N'EmployeeId' WHEN @GridId IN (1019,1031) THEN N'DocumentId' WHEN @GridId=1020 THEN N'NoteId' WHEN @GridId IN (1021,1022) THEN N'ApplicationLogId' WHEN @GridId=1024 THEN N'UserId' WHEN @GridId IN (1028,1029) THEN N'UserRoleId' WHEN @GridId IN (1033,1034,1035,1036,1037,1038) THEN N'NotificationId' WHEN @GridId IN (1039,1041) THEN N'UserId' WHEN @GridId=1040 THEN N'HistoryId' ELSE N'Id' END;
        IF @RootTableId IS NULL THROW 51202,'Unregistered specialized GridId',1;
    END
    ELSE THROW 51202,'Unknown Grid execution mode',1;
    IF NOT EXISTS(SELECT 1 FROM dbo.AppGridSources WHERE GridId=@GridId AND TableId=@RootTableId AND ParentSourceId IS NULL AND RelationId IS NULL)
        THROW 51205,'Missing registered root source',1;

    -- 02. Resolve the approved ColumnIds and physical SQL sources.
    CREATE TABLE #Allowed (
     ColumnId int NOT NULL PRIMARY KEY, TableId int NOT NULL, TableName sysname NOT NULL,
     ColumnName sysname NOT NULL, DataType nvarchar(32) NOT NULL,
     ColumnHeader nvarchar(150) NOT NULL, ColumnOrder int NOT NULL,
     IsHidden bit NOT NULL, IsLink bit NOT NULL, DisplayType nvarchar(32) NOT NULL,
     RendererKey nvarchar(60) NULL, ColumnWidth int NULL, MinWidth int NULL,
     Align nvarchar(10) NULL, HeaderAlignment nvarchar(10) NULL,
     Searchable bit NOT NULL, OptionsJson nvarchar(max) NULL, Pinned nvarchar(10) NULL,
     ValueKind nvarchar(24) NULL, FormatJson nvarchar(max) NULL
    );
    INSERT #Allowed
    SELECT gc.ColumnId,tc.TableId,t.TableName,tc.ColumnName,tc.DataType,
           gc.ColumnHeader,gc.ColumnOrder,gc.IsHidden,gc.IsLink,gc.DisplayType,
           gc.RendererKey,gc.ColumnWidth,gc.MinWidth,gc.Align,gc.HeaderAlignment,
           gc.Searchable,gc.OptionsJson,gc.Pinned,gc.ValueKind,gc.FormatJson
    FROM dbo.AppGridColumns gc
    JOIN dbo.AppColumns tc ON tc.ColumnId=gc.ColumnId
    JOIN dbo.[AppTables] t ON t.TableId=tc.TableId
    WHERE gc.GridId=@GridId;
    IF NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@RowId AND TableId=@RootTableId AND ColumnName=@RootKeyName)
     THROW 51206,'Grid RowId metadata is inconsistent',1;
    IF EXISTS(SELECT 1 FROM #Allowed a WHERE
      (a.TableId<>@RootTableId)
      OR NOT EXISTS(SELECT 1 FROM sys.objects t JOIN sys.schemas s ON s.schema_id=t.schema_id
        JOIN sys.columns c ON c.object_id=t.object_id
        WHERE t.type IN ('U','V') AND s.name=N'dbo' AND t.name=a.TableName AND c.name=a.ColumnName))
     THROW 51207,'Unregistered or missing physical projection source',1;
    IF @Mode='Standard' AND ((SELECT COUNT(*) FROM #Allowed)<2 OR EXISTS(
        SELECT 1 FROM #Allowed a JOIN sys.columns c ON c.object_id=@ObjectId AND c.name=a.ColumnName
        WHERE NOT ((a.DataType=N'integer' AND TYPE_NAME(c.system_type_id) IN (N'int',N'smallint',N'tinyint'))
            OR (a.DataType=N'boolean' AND TYPE_NAME(c.system_type_id)=N'bit')
            OR (a.DataType=N'decimal' AND TYPE_NAME(c.system_type_id) IN (N'decimal',N'numeric',N'money',N'smallmoney'))
            OR (a.DataType=N'float' AND TYPE_NAME(c.system_type_id) IN (N'float',N'real'))
            OR (a.DataType=N'date' AND TYPE_NAME(c.system_type_id)=N'date')
            OR (a.DataType=N'datetime' AND TYPE_NAME(c.system_type_id) IN (N'datetime',N'datetime2',N'smalldatetime'))
            OR (a.DataType=N'text' AND TYPE_NAME(c.system_type_id) IN (N'varchar',N'nvarchar',N'char',N'nchar',N'bigint',N'time',N'datetime2',N'datetimeoffset',N'uniqueidentifier')))))
        THROW 51207,'Invalid Standard projection type',1;
    IF @GridId=1024 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'Users' OR ColumnName NOT IN (N'UserId',N'UserCode',N'DisplayName',N'Email',N'IsActive',N'ActivatedUtc',N'CreatedUtc'))
     THROW 51207,'Unapproved account column',1;
    IF @GridId IN (1021,1022,1030,1031,1032) AND @Operation IN (N'Export',N'ExportRows')
        THROW 51200,'Diagnostic or attachment exports are disabled',1;
    IF @Operation=N'ExportRows' AND @GridId NOT IN (1003,1004,1005,1006,1007,1008,1009,1010,1011,1012,1013,1014,1015,1019,1020)
        THROW 51200,'Streaming export is not enabled for this route',1;
    IF @GridId IN (1024,1025,1026,1027,1028,1029) AND @Operation IN (N'Export',N'ExportRows')
     THROW 51200,'Administration exports are not enabled',1;
    IF @GridId IN (1033,1034,1035,1036)
    BEGIN
      IF @UserId IS NULL OR @UserId<=0 THROW 51203,'Authenticated notification account required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationRecipientGridRows' OR ColumnName NOT IN
          (N'NotificationId',N'Severity',N'EventType',N'RelatedEntityName',N'CreatedUtc',N'State',N'ReadUtc',N'PostponedUntilUtc',N'StartsUtc',N'ExpiresUtc',N'Subject',N'Category',N'LockMode'))
        THROW 51207,'Unapproved notification projection',1;
    END;
    IF @GridId IN (1037,1038)
    BEGIN
      IF @UserId IS NULL OR @UserId<=0 THROW 51203,'Authenticated notification account required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF @GridId=1037 AND NOT EXISTS(SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles rr ON rr.Id=ur.RoleId
          WHERE ur.UserId=@UserId AND rr.Code='ADMIN' AND rr.IsActive=1)
        THROW 51203,'Administrator role required',1;
      IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationPublishedGridRows' OR ColumnName NOT IN
          (N'NotificationId',N'Subject',N'Severity',N'LockMode',N'Category',N'SenderUserId',N'CreatedUtc',N'StartsUtc',N'ExpiresUtc',N'Recipients',N'ReadCount',N'AcknowledgedCount',N'ClosedCount'))
        THROW 51207,'Unapproved published notification projection',1;
    END;
    IF @GridId IN (1039,1040)
    BEGIN
      IF @UserId IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles rr ON rr.Id=ur.RoleId
          WHERE ur.UserId=@UserId AND rr.Code='ADMIN' AND rr.IsActive=1) THROW 51203,'Administrator role required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF @GridId=1039 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationAdminRecipientRows' OR ColumnName NOT IN
          (N'UserId',N'NotificationId',N'UserCode',N'DisplayName',N'ReadUtc',N'ResolvedUtc',N'ClosedUtc',N'PostponedUntilUtc',N'PostponeCount',N'State'))
          THROW 51207,'Unapproved recipient projection',1;
      IF @GridId=1040 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationAdminActivityRows' OR ColumnName NOT IN
          (N'HistoryId',N'NotificationId',N'UserId',N'UserCode',N'ActionName',N'OccurredUtc',N'Note',N'ActorUserId'))
          THROW 51207,'Unapproved activity projection',1;
    END;
    IF @GridId=1041
    BEGIN
      IF @UserId IS NULL OR @UserId<=0 THROW 51203,'Authenticated notification sender required',1;
      IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
      IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'NotificationAdminRecipientRows' OR ColumnName NOT IN
          (N'UserId',N'NotificationId',N'UserCode',N'DisplayName',N'ReadUtc',N'ResolvedUtc',N'ClosedUtc',N'PostponedUntilUtc',N'PostponeCount',N'State'))
          THROW 51207,'Unapproved recipient projection',1;
    END;
    -- Fixed SP projection is intentional: source tables are not discovered by a C# join planner.
    -- An approved non-root ColumnId is supported only when its fixed read-only source exists.

    IF @GridId IN (1026,1027) AND @Operation<>N'Chooser'
    BEGIN
      IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]=5)<>1
       OR (SELECT COUNT(*) FROM OPENJSON(JSON_QUERY(@RequestJson,'$.ContextIds')))<>1
       OR NOT EXISTS(SELECT 1 FROM OPENJSON(JSON_QUERY(@RequestJson,'$.ContextIds')) WHERE [key] COLLATE Latin1_General_100_BIN2=N'userId' AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
       THROW 51740,'Exactly one numeric userId context is required',1;
      IF NOT EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.ContextIds.userId')))
       THROW 51741,'Selected user not found',1;
    END;
    IF @GridId=1026 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'UserSessionRecords' OR ColumnName NOT IN(N'Id',N'UserId',N'CreatedUtc',N'ExpiresUtc',N'AbsoluteExpiresUtc',N'RememberMe',N'RevokedUtc',N'Status',N'DeviceLabel',N'LastActivityUtc',N'IsCurrent'))
     THROW 51207,'Unapproved session projection',1;
    IF @GridId=1027 AND EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'UserAccountActivity' OR ColumnName NOT IN(N'Id',N'TargetUserId',N'ActorUserId',N'Action',N'Result',N'CreatedUtc',N'CorrelationId',N'RelatedRoleId',N'RelatedRoleCode',N'RelatedRoleName'))
     THROW 51207,'Unapproved activity projection',1;
    IF @GridId IN (1028,1029)
    BEGIN
     IF EXISTS(SELECT 1 FROM #Allowed WHERE TableName<>N'UserRoleAssignments' OR ColumnName NOT IN(N'UserRoleId',N'UserId',N'RoleId',N'UserCode',N'UserName',N'RoleCode',N'RoleName',N'UserActive',N'RoleActive',N'AssignedUtc',N'AssignedByUserId')) THROW 51207,'Unapproved membership projection',1;
     IF @Operation<>N'Chooser'
     BEGIN
      DECLARE @MembershipKey nvarchar(10)=CASE WHEN @GridId=1028 THEN N'userId' ELSE N'roleId' END;
      DECLARE @MembershipContext nvarchar(max)=JSON_QUERY(@RequestJson,'$.ContextIds');
      IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]=5)<>1 OR (SELECT COUNT(*) FROM OPENJSON(@MembershipContext))<>1
       OR NOT EXISTS(SELECT 1 FROM OPENJSON(@MembershipContext) WHERE [key] COLLATE Latin1_General_100_BIN2=@MembershipKey AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
       THROW 51740,'Exactly one numeric membership owner is required',1;
      DECLARE @MembershipOwner int=(SELECT TRY_CONVERT(int,value) FROM OPENJSON(@MembershipContext));
      IF (@GridId=1028 AND NOT EXISTS(SELECT 1 FROM dbo.Users WHERE UserId=@MembershipOwner)) OR (@GridId=1029 AND NOT EXISTS(SELECT 1 FROM dbo.Roles WHERE Id=@MembershipOwner)) THROW 51741,'Membership owner not found',1;
     END;
    END;
    -- Chooser is metadata-only; owner context is validated on row operations.
    IF @Operation=N'Chooser'
    BEGIN
     DECLARE @ChooserTables nvarchar(max);
     SELECT @ChooserTables=ISNULL((
      SELECT t.TableId,t.TableName,t.TableLabel,
       JSON_QUERY((SELECT a.ColumnId,a.ColumnHeader,a.DataType,
         CAST(IIF(a.ColumnId=@RowId,1,0) AS bit) AS IsRowId,
         CAST(IIF(a.ColumnId=@RowId,0,1) AS bit) AS Selectable,
         CAST(IIF(a.IsHidden=0,1,0) AS bit) AS DefaultVisible
        FROM #Allowed a WHERE a.TableId=t.TableId ORDER BY a.ColumnOrder,a.ColumnId FOR JSON PATH)) AS Columns
      FROM dbo.[AppTables] t WHERE EXISTS(SELECT 1 FROM #Allowed a WHERE a.TableId=t.TableId)
      ORDER BY IIF(t.TableId=@RootTableId,0,1),t.TableLabel FOR JSON PATH),N'[]');
     DECLARE @ChooserDefaults nvarchar(max);
     SELECT @ChooserDefaults=ISNULL(N'['+STRING_AGG(CONVERT(nvarchar(max),ColumnId),N',') WITHIN GROUP(ORDER BY ColumnOrder,ColumnId)+N']',N'[]')
      FROM #Allowed WHERE IsHidden=0 AND ColumnId<>@RowId;
     SELECT @ResponseJson=(SELECT @GridId AS GridId,@Version AS SchemaVersion,@RowId AS RowIdColumnId,
          JSON_QUERY(@ChooserDefaults) AS DefaultVisibleColumnIds,JSON_QUERY(@ChooserTables) AS Tables
          FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;

    -- ============================================
    -- 03. Resolve and validate grid owner contexts.
    --     Missing Contact context never enables an unscoped read.
    -- ============================================
    DECLARE @EmployeeId nvarchar(64)=NULL;
    DECLARE @GroupId int = NULL;
    DECLARE @Context nvarchar(max)=JSON_QUERY(@RequestJson,'$.ContextIds');
    DECLARE @EntityTypeId int = NULL;
    IF @GridId IN (1005,1006,1019,1020,1030,1031,1032)
    BEGIN
     DECLARE @OwnerKey nvarchar(20)=CASE @GridId WHEN 1005 THEN N'employee' ELSE N'entityId' END;
     DECLARE @OwnerId nvarchar(4000);
     SELECT @OwnerId=value FROM OPENJSON(@Context)
       WHERE [key] COLLATE Latin1_General_100_BIN2=@OwnerKey AND ([type]=1 OR (@GridId=1005 AND [type]=2));
     IF @Context IS NULL OR
        EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode'
            OR ([key]=N'ContextIds' AND [type]<>5)) OR
        (SELECT COUNT(*) FROM OPENJSON(@Context))<>CASE @GridId WHEN 1005 THEN 1 ELSE 2 END OR
        @OwnerId IS NULL OR DATALENGTH(@OwnerId) NOT BETWEEN 2 AND 128
        OR DATALENGTH(@OwnerId)<>DATALENGTH(LTRIM(RTRIM(@OwnerId)))
        OR (@GridId IN (1005,1032) AND (ISNULL(TRY_CONVERT(int,@OwnerId),0)<=0
          OR CONVERT(nvarchar(64),TRY_CONVERT(int,@OwnerId))<>@OwnerId))
       THROW 51740,'Invalid related section owner context',1;
     SET @EmployeeId=@OwnerId;
     IF @GridId IN (1006,1019,1020,1030,1031,1032)
     BEGIN
      SELECT @EntityTypeId=TRY_CONVERT(int,value) FROM OPENJSON(@Context)
        WHERE [key] COLLATE Latin1_General_100_BIN2=N'entityTypeId' AND [type]=2
          AND TRY_CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value;
      IF @EntityTypeId IS NULL OR @EntityTypeId<=0
        THROW 51740,'A numeric entity type is required for the Address section',1;
      IF NOT EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners
          WHERE EntityTypeId=@EntityTypeId AND EntityId=@EmployeeId AND DATALENGTH(EntityId)=DATALENGTH(@EmployeeId)
            AND (@GridId<>1006 OR AddressDirectory=1)
            AND (@GridId<>1032 OR EntityTypeCode=N'EMP'))
        THROW 51741,'Related section owner is unavailable',1;
     END;
     IF @GridId=1005 AND NOT EXISTS(SELECT 1 FROM dbo.Employee WHERE EmployeeId=TRY_CONVERT(int,@EmployeeId))
       THROW 51741,'Related section Employee owner is unavailable',1;
    END;
    IF @GridId NOT IN (1005,1006,1007,1017,1018,1019,1020,1021,1022,1026,1027,1028,1029,1030,1031,1032,1039,1040,1041) AND (
       EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode'
            OR ([key]=N'ContextIds' AND [type]<>5))
       OR EXISTS(SELECT 1 FROM OPENJSON(@Context)))
       THROW 51713,'Invalid standalone list context',1;
    IF @GridId=1007
    BEGIN
     IF @Context IS NULL OR
        EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]<>5) OR
        (SELECT COUNT(*) FROM OPENJSON(@Context))<>1 OR
        NOT EXISTS(SELECT 1 FROM OPENJSON(@Context)
                   WHERE [key] COLLATE Latin1_General_100_BIN2=N'group' AND [type]=2 AND TRY_CONVERT(int,value)>0
                     AND TRY_CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value) OR
        EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key]=N'ScopeMode')
       THROW 51711,'Exactly one numeric App Choice Group owner is required',1;

     SELECT @GroupId=TRY_CONVERT(int,value) FROM OPENJSON(@Context);
     IF NOT EXISTS(SELECT 1 FROM dbo.AppChoicesGroups WHERE Id=@GroupId AND IsDeleted=0)
       THROW 51712,'App Choice Group not found',1;
    END;
    IF @GridId IN (1017,1018)
    BEGIN
     DECLARE @ContextKey nvarchar(16)=CASE WHEN @GridId=1017 THEN N'country' ELSE N'state' END;
     IF @Context IS NULL OR (SELECT COUNT(*) FROM OPENJSON(@Context))<>1
        OR NOT EXISTS(SELECT 1 FROM OPENJSON(@Context)
          WHERE [key] COLLATE Latin1_General_100_BIN2=@ContextKey AND [type]=2
            AND TRY_CONVERT(int,value)>0)
       THROW 51740,'A numeric parent context is required',1;
     SELECT @GroupId=TRY_CONVERT(int,value) FROM OPENJSON(@Context);
    END;
    IF @GridId IN (1026,1027) SET @GroupId=TRY_CONVERT(int,JSON_VALUE(@Context,'$.userId'));
    IF @GridId IN (1028,1029) SET @GroupId=@MembershipOwner;
    -- Only trusted repository @UserId determines personal notification scope.
    IF @GridId IN (1033,1034,1035,1036) SET @GroupId=@UserId;
    IF @GridId IN (1038,1041) SET @GroupId=@UserId;
    IF @GridId IN (1039,1040,1041)
    BEGIN
      DECLARE @NotificationOwner nvarchar(4000);
      SELECT @NotificationOwner=value FROM OPENJSON(@Context) WHERE [key] COLLATE Latin1_General_100_BIN2=N'notificationId' AND [type] IN (1,2);
      IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE [key]=N'ContextIds' AND [type]=5)<>1
        OR (SELECT COUNT(*) FROM OPENJSON(@Context))<>1 OR @NotificationOwner IS NULL
        OR ISNULL(TRY_CONVERT(bigint,@NotificationOwner),0)<=0 OR CONVERT(nvarchar(64),TRY_CONVERT(bigint,@NotificationOwner))<>@NotificationOwner
        THROW 51740,'Exactly one notification context is required',1;
      SET @EmployeeId=@NotificationOwner;
      IF NOT EXISTS(SELECT 1 FROM dbo.AppNotifications WHERE NotificationId=TRY_CONVERT(bigint,@EmployeeId)
          AND (@GridId<>1041 OR SenderUserId=@UserId)) THROW 51741,'Notification not found',1;
    END;
    -- Viewer scope comes from a protected, account-bound context, validated by the API.
    CREATE TABLE #LogScope(Application nvarchar(128),FromUtc datetime2(3),ToUtc datetime2(3),MaxId bigint,
      Module nvarchar(128),Source nvarchar(128),Search nvarchar(200),UserId int,Level varchar(20),EventKind varchar(32),Status int,SelectedId bigint);
    IF @GridId IN (1021,1022)
    BEGIN
      IF @Operation NOT IN (N'Query',N'Distinct') THROW 51200,'Unsupported diagnostic operation',1;
      INSERT #LogScope SELECT JSON_VALUE(@Context,'$.application'),TRY_CONVERT(datetime2(3),JSON_VALUE(@Context,'$.fromUtc')),
        TRY_CONVERT(datetime2(3),JSON_VALUE(@Context,'$.toUtc')),TRY_CONVERT(bigint,JSON_VALUE(@Context,'$.maxId')),
        JSON_VALUE(@Context,'$.module'),JSON_VALUE(@Context,'$.source'),JSON_VALUE(@Context,'$.search'),
        TRY_CONVERT(int,JSON_VALUE(@Context,'$.userId')),JSON_VALUE(@Context,'$.level'),JSON_VALUE(@Context,'$.eventKind'),
        TRY_CONVERT(int,JSON_VALUE(@Context,'$.status')),TRY_CONVERT(bigint,JSON_VALUE(@Context,'$.selectedId'));
      IF NOT EXISTS(SELECT 1 FROM #LogScope WHERE Application IS NOT NULL AND MaxId>=0 AND
          ((@GridId=1021 AND FromUtc<ToUtc AND DATEDIFF_BIG(second,FromUtc,ToUtc)<=2678400) OR (@GridId=1022 AND SelectedId>0)))
        THROW 51201,'Invalid diagnostic query context',1;
      IF @GridId=1022 AND NOT EXISTS(SELECT 1 FROM dbo.ApplicationLogs l JOIN #LogScope s ON l.ApplicationLogId=s.SelectedId AND l.Application=s.Application)
        THROW 51741,'The selected log event is no longer available',1;
      IF TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.PageSize'))>100 THROW 51208,'Invalid diagnostic page size',1;
    END;
    DECLARE @Page int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.PageNumber'));
    DECLARE @Size int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.PageSize'));
    IF @Operation=N'Query' AND (@Page IS NULL OR @Page<1 OR @Size IS NULL OR @Size NOT BETWEEN 1 AND 250)
     THROW 51208,'Invalid pagination',1;
    IF @Page IS NULL SET @Page=1;
    IF @Size IS NULL SET @Size=25;
    IF @Operation=N'Export' AND JSON_VALUE(@RequestJson,'$.Format')<>N'csv' THROW 51209,'CSV only',1;
    DECLARE @DistinctId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.ColumnId'));
    IF @Operation=N'Distinct' AND NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@DistinctId AND ColumnId<>@RowId)
     THROW 51210,'Unapproved distinct ColumnId',1;

    -- 04. Resolve ordered visible columns (explicit > user preference > default).
    CREATE TABLE #Effective (Ord int NOT NULL PRIMARY KEY,ColumnId int NOT NULL UNIQUE);
    DECLARE @Explicit nvarchar(max)=JSON_QUERY(@RequestJson,'$.ColumnIds');
    DECLARE @Selected nvarchar(max),@Stored nvarchar(max);
    SELECT @Stored=JSON_QUERY(PreferenceJson,'$.VisibleColumnIds') FROM dbo.AppGridUserPreferences
     WHERE GridId=@GridId AND UserId=@UserId;
    IF @Explicit IS NOT NULL SET @Selected=@Explicit;
    ELSE IF @Stored IS NOT NULL AND (SELECT COUNT(*) FROM OPENJSON(@Stored))>0
     AND (SELECT COUNT(*) FROM OPENJSON(@Stored))=(SELECT COUNT(DISTINCT TRY_CONVERT(int,value)) FROM OPENJSON(@Stored))
     AND NOT EXISTS(
      SELECT 1 FROM OPENJSON(@Stored) p WHERE TRY_CONVERT(int,p.value) IS NULL OR
       NOT EXISTS(SELECT 1 FROM #Allowed a WHERE a.ColumnId=TRY_CONVERT(int,p.value) AND a.ColumnId<>@RowId))
      SET @Selected=@Stored;
    ELSE SET @Selected=NULL;
    IF @Selected IS NULL
     INSERT #Effective(Ord,ColumnId)
      SELECT ROW_NUMBER() OVER(ORDER BY ColumnOrder,ColumnId),ColumnId
      FROM #Allowed WHERE IsHidden=0 AND ColumnId<>@RowId;
    ELSE
    BEGIN
     IF EXISTS(SELECT 1 FROM OPENJSON(@Selected) WHERE type<>2 OR TRY_CONVERT(int,value) IS NULL
       OR NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=TRY_CONVERT(int,value) AND ColumnId<>@RowId))
      THROW 51211,'Unapproved selected ColumnId',1;
     IF (SELECT COUNT(1) FROM OPENJSON(@Selected))<>(SELECT COUNT(DISTINCT TRY_CONVERT(int,value)) FROM OPENJSON(@Selected))
      THROW 51212,'Duplicate selected ColumnId',1;
     INSERT #Effective(Ord,ColumnId) SELECT TRY_CONVERT(int,[key])+1,TRY_CONVERT(int,value) FROM OPENJSON(@Selected);
    END;
    IF NOT EXISTS(SELECT 1 FROM #Effective) THROW 51213,'Select at least one column',1;

    -- 05. Build schema from approved metadata and effective visibility.
    DECLARE @SchemaCols nvarchar(max),@Schema nvarchar(max),@Include bit=IIF(JSON_VALUE(@RequestJson,'$.IncludeSchema')=N'true',1,0);
    SELECT @SchemaCols=ISNULL((
     SELECT @GridId AS GridId,a.ColumnId,a.ColumnHeader,a.DataType,
      COALESCE(e.Ord,0) AS ColumnOrder,
      CAST(IIF(a.ColumnId=@RowId,1,0) AS bit) AS IsHidden,
      a.Searchable,a.IsLink AS isLink,
      IIF(a.ColumnId=@RowId OR a.IsLink=0,NULL,@OpenTabId) AS openTab,
      a.DisplayType AS displayType,a.RendererKey AS rendererKey,
      a.ColumnWidth AS width,a.MinWidth AS minWidth,a.Align AS align,
      a.HeaderAlignment AS headerAlignment,a.Pinned AS pinned,
      JSON_QUERY(a.OptionsJson) AS options,
      a.ValueKind AS valueKind, JSON_QUERY(a.FormatJson) AS format
     FROM #Allowed a LEFT JOIN #Effective e ON e.ColumnId=a.ColumnId
     WHERE a.ColumnId=@RowId OR e.ColumnId IS NOT NULL
     ORDER BY IIF(a.ColumnId=@RowId,0,1),e.Ord
     FOR JSON PATH),N'[]');
    SELECT @Schema=(SELECT @RowId AS RowIdColumnId,JSON_QUERY(@SchemaCols) AS Columns FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);

    -- All approved columns are projected, not merely visible: hidden filter/sort references work.
    -- ============================================
    -- 06. Fixed physical sources (never supplied by the client).
    -- ============================================
    DECLARE @Projection nvarchar(max),@From nvarchar(max);
    IF @Mode='Standard'
    BEGIN
        SET @From=N' FROM dbo.'+QUOTENAME(@TableName)+N' AS r ';
        IF @SoftDelete IS NOT NULL SET @From+=N' WHERE r.'+QUOTENAME(@SoftDelete)+N'=0 ';
    END
    ELSE
    SET @From=CASE @GridId
      WHEN 1030 THEN N' FROM dbo.DocumentVersionRecords AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId '
      WHEN 1031 THEN N' FROM dbo.Documents AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId AND r.IsDeleted=1 '
      WHEN 1032 THEN N' FROM dbo.ProfileVersionRecords AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId '
      WHEN 1003 THEN N' FROM dbo.Phones AS r WHERE r.isDeleted=0 '
      WHEN 1004 THEN N' FROM dbo.Addresses AS r WHERE r.isDeleted=0 AND EXISTS(SELECT 1 FROM dbo.RelatedEntityOwners o WHERE o.EntityTypeId=r.entityTypeId AND o.EntityId=r.entityId AND o.AddressDirectory=1) '
      WHEN 1005 THEN N' FROM dbo.Phones AS r WHERE r.employeeId=TRY_CONVERT(int,@EmployeeId) AND r.isDeleted=0 '
      WHEN 1006 THEN N' FROM dbo.Addresses AS r WHERE r.entityTypeId=@EntityTypeId AND r.entityId=@EmployeeId AND r.isDeleted=0 '
      WHEN 1007 THEN N' FROM dbo.AppChoices AS r WHERE r.IsDeleted=0 AND r.GroupId=@GroupId '
      WHEN 1008 THEN N' FROM dbo.AppChoices AS r WHERE r.IsDeleted=0 '
      WHEN 1009 THEN N' FROM dbo.AppChoicesGroups AS r WHERE r.IsDeleted=0 '
      WHEN 1024 THEN N' FROM dbo.Users AS r '
      WHEN 1025 THEN N' FROM dbo.Roles AS r '
      WHEN 1026 THEN N' FROM dbo.UserSessionRecords AS r WHERE r.UserId=@GroupId '
      WHEN 1027 THEN N' FROM dbo.UserAccountActivity AS r WHERE r.TargetUserId=@GroupId '
      WHEN 1028 THEN N' FROM dbo.UserRoleAssignments AS r WHERE r.UserId=@GroupId '
      WHEN 1029 THEN N' FROM dbo.UserRoleAssignments AS r WHERE r.RoleId=@GroupId '
      WHEN 1016 THEN N' FROM dbo.Employee AS r WHERE r.IsActive=1 '
      WHEN 1017 THEN N' FROM dbo.State AS r WHERE r.CountryId=@GroupId AND r.IsActive=1 '
      WHEN 1018 THEN N' FROM dbo.City AS r WHERE r.StateId=@GroupId AND r.IsActive=1 '
      WHEN 1019 THEN N' FROM dbo.Documents AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId AND r.IsDeleted=0 '
      WHEN 1020 THEN N' FROM dbo.Notes AS r WHERE r.EntityTypeId=@EntityTypeId AND r.EntityId=@EmployeeId AND r.IsDeleted=0 '
      WHEN 1033 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE r.State NOT IN (''Resolved'',''Closed'',''Expired'',''Postponed'') '
      WHEN 1034 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE r.State=''ActionRequired'' '
      WHEN 1035 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE r.State=''Postponed'' '
      WHEN 1036 THEN N' FROM dbo.NotificationUserState(@GroupId,SYSUTCDATETIME()) r WHERE (r.ReadUtc IS NOT NULL AND r.State NOT IN (''ActionRequired'',''Postponed'')) OR r.State IN (''Resolved'',''Closed'',''Expired'') '
      WHEN 1037 THEN N' FROM dbo.NotificationPublishedGridRows r '
      WHEN 1038 THEN N' FROM dbo.NotificationPublishedGridRows r WHERE r.SenderUserId=@GroupId '
      WHEN 1039 THEN N' FROM dbo.NotificationAdminRecipientRows r WHERE r.NotificationId=TRY_CONVERT(bigint,@EmployeeId) '
      WHEN 1040 THEN N' FROM dbo.NotificationAdminActivityRows r WHERE r.NotificationId=TRY_CONVERT(bigint,@EmployeeId) '
      WHEN 1041 THEN N' FROM dbo.NotificationAdminRecipientRows r JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId WHERE r.NotificationId=TRY_CONVERT(bigint,@EmployeeId) AND n.SenderUserId=@GroupId '
      WHEN 1021 THEN N' FROM #LogScope s CROSS APPLY dbo.fn_ApplicationLogViewerRows(s.Application,s.FromUtc,s.ToUtc,s.MaxId,s.Module,s.Source,s.Search,s.UserId,s.Level,s.EventKind,s.Status) r '
      WHEN 1022 THEN N' FROM dbo.ApplicationLogs r CROSS JOIN #LogScope s JOIN dbo.ApplicationLogs selected ON selected.ApplicationLogId=s.SelectedId AND selected.Application=s.Application WHERE r.Application=selected.Application AND r.RequestId=selected.RequestId AND NULLIF(selected.RequestId,N'''') IS NOT NULL AND r.ApplicationLogId<=s.MaxId '
    END;
    SELECT @Projection=STRING_AGG(CONVERT(nvarchar(max),
      CASE WHEN @GridId IN (1021,1022) AND ColumnName=N'Message' THEN N'LEFT(r.[Message],240)' ELSE N'r.'+QUOTENAME(ColumnName) END+N' AS '+QUOTENAME(CONVERT(varchar(20),ColumnId))),N',')
      WITHIN GROUP(ORDER BY ColumnId) FROM #Allowed;
    IF @Projection IS NULL OR @From IS NULL THROW 51214,'Missing projection',1;
    DECLARE @Cte nvarchar(max)=N';WITH projected AS (SELECT '+@Projection+@From+N') ';
    DECLARE @Where nvarchar(max)=N'1=1',@Order nvarchar(max)=N'',@Search nvarchar(500)=JSON_VALUE(@RequestJson,'$.Search');
    IF LEN(COALESCE(@Search,N''))>500 THROW 51215,'Search too long',1;
    SET @Search=COALESCE(@Search,N'');
    IF LEN(@Search)>0
    BEGIN
     DECLARE @TextSearch nvarchar(max);
     SELECT @TextSearch=STRING_AGG(CONVERT(nvarchar(max),
       N'CHARINDEX(LOWER(@Search),LOWER(CONVERT(nvarchar(4000),q.'+QUOTENAME(CONVERT(varchar(20),ColumnId))+N'))) > 0'),N' OR ')
      FROM #Allowed WHERE Searchable=1 AND DataType=N'text';
     SET @Where+=N' AND ('+COALESCE(@TextSearch,N'1=0')+N')';
    END;

    -- 07. Compile the safe filter tree; values remain in #RuleParams.
    -- The values are never concatenated into dynamic SQL.
    CREATE TABLE #RuleParams (
     RuleId int NOT NULL PRIMARY KEY,ColumnId int NOT NULL,Operator nvarchar(40) NOT NULL,
     Val nvarchar(max) NULL,Val2 nvarchar(max) NULL,CalendarZone sysname NOT NULL
    );
    CREATE TABLE #Nodes (
     NodeId int IDENTITY(1,1) PRIMARY KEY,ParentId int NULL, ChildOrder int NOT NULL DEFAULT 0,
     IsGroup bit NOT NULL, Comb nvarchar(3) NULL, Raw nvarchar(max) NOT NULL,
     Depth int NOT NULL,Parsed bit NOT NULL DEFAULT 0,Expr nvarchar(max) NULL
    );
    -- Advanced AND/OR for column header filters and the optional module criteria channel.
    DECLARE @Advanced nvarchar(max)=JSON_QUERY(@RequestJson,'$.Filters.Advanced');
    DECLARE @Criteria nvarchar(max)=JSON_QUERY(@RequestJson,'$.Criteria.Advanced');
    IF @Advanced IS NOT NULL INSERT #Nodes(ParentId,IsGroup,Comb,Raw,Depth)
     VALUES(NULL,1,JSON_VALUE(@Advanced,'$.Combinator'),@Advanced,0);
    IF @Criteria IS NOT NULL INSERT #Nodes(ParentId,IsGroup,Comb,Raw,Depth)
     VALUES(NULL,1,JSON_VALUE(@Criteria,'$.Combinator'),@Criteria,0);

    DECLARE @NodeId int,@Raw nvarchar(max),@Depth int;
    WHILE EXISTS(SELECT 1 FROM #Nodes WHERE IsGroup=1 AND Parsed=0)
    BEGIN
     SELECT TOP(1) @NodeId=NodeId,@Raw=Raw,@Depth=Depth FROM #Nodes WHERE IsGroup=1 AND Parsed=0 ORDER BY NodeId;
     IF @Depth>=8 THROW 51216,'Advanced filter nesting too deep',1;
     IF JSON_QUERY(@Raw,'$.Rules') IS NULL OR JSON_VALUE(@Raw,'$.Combinator') NOT IN(N'and',N'or')
      THROW 51217,'Invalid advanced filter group',1;
     INSERT #Nodes(ParentId,ChildOrder,IsGroup,Comb,Raw,Depth)
      SELECT @NodeId,TRY_CONVERT(int,[key]),IIF(JSON_QUERY(value,'$.Rules') IS NULL,0,1),
         JSON_VALUE(value,'$.Combinator'),value,@Depth+1
      FROM OPENJSON(@Raw,'$.Rules');
     UPDATE #Nodes SET Parsed=1 WHERE NodeId=@NodeId;
     IF (SELECT COUNT(1) FROM #Nodes)>200 THROW 51218,'Too many advanced filter rules',1;
    END;

    -- Rule compilation: fold leaves into groups from deepest to root.
    DECLARE @Rules nvarchar(max)=JSON_QUERY(@RequestJson,'$.Filters.Columns');
    IF @Rules IS NOT NULL AND (SELECT COUNT(*) FROM OPENJSON(@Rules))>100 THROW 51219,'Too many column filters',1;
    CREATE TABLE #Selections(ColumnId int NOT NULL PRIMARY KEY,ValuesJson nvarchar(max) NOT NULL);
    DECLARE @FilterColumnId int,@FilterRaw nvarchar(max),@Selection nvarchar(max),@RuleRaw nvarchar(max);
    DECLARE filterCursor CURSOR LOCAL FAST_FORWARD FOR
     SELECT TRY_CONVERT(int,[key]),value FROM OPENJSON(COALESCE(@Rules,N'{}'));
    OPEN filterCursor; FETCH NEXT FROM filterCursor INTO @FilterColumnId,@FilterRaw;
    WHILE @@FETCH_STATUS=0
    BEGIN
     IF @FilterColumnId IS NULL OR NOT EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@FilterColumnId)
      THROW 51220,'Unapproved column filter',1;
     IF @Operation<>N'Distinct' OR @FilterColumnId<>@DistinctId
     BEGIN
      SET @Selection=JSON_QUERY(@FilterRaw,'$.SelectedValues');
      IF @Selection IS NOT NULL
      BEGIN
       IF EXISTS(SELECT 1 FROM OPENJSON(@Selection) WHERE type NOT IN (0,1,2,3))
        THROW 51221,'Invalid selected values',1;
       IF (SELECT COUNT(*) FROM OPENJSON(@Selection))>500 THROW 51222,'Too many selected values',1;
       INSERT #Selections(ColumnId,ValuesJson) VALUES(@FilterColumnId,@Selection);
      END;
      SET @RuleRaw=JSON_QUERY(@FilterRaw,'$.Rule');
      IF @RuleRaw IS NOT NULL
      BEGIN
       IF TRY_CONVERT(int,JSON_VALUE(@RuleRaw,'$.ColumnId'))<>@FilterColumnId THROW 51238,'Filter key and Rule ColumnId must match',1;
       INSERT #Nodes(ParentId,IsGroup,Raw,Depth) VALUES(NULL,0,@RuleRaw,0);
      END;
     END;
     FETCH NEXT FROM filterCursor INTO @FilterColumnId,@FilterRaw;
    END;
    CLOSE filterCursor;
    DEALLOCATE filterCursor;
    -- Add value-set tests. An empty SelectedValues array is intentionally false.
    SELECT @Where+=N' AND EXISTS(SELECT 1 FROM OPENJSON((SELECT ValuesJson FROM #Selections WHERE ColumnId='
      +CONVERT(varchar(20),s.ColumnId)+N')) j WHERE COALESCE('
      +CASE WHEN a.DataType=N'datetime' THEN N'CONVERT(nvarchar(23),q.'+QUOTENAME(CONVERT(varchar(20),s.ColumnId))+N',126)+N''Z'''
            ELSE N'CONVERT(nvarchar(4000),q.'+QUOTENAME(CONVERT(varchar(20),s.ColumnId))+N')' END
      +N',N'''')=COALESCE(j.value,N''''))'
     FROM #Selections s JOIN #Allowed a ON a.ColumnId=s.ColumnId ORDER BY s.ColumnId;

    DECLARE @RuleType nvarchar(32),@Op nvarchar(40),@Val nvarchar(max),@Val2 nvarchar(max),
            @Id int,@ColumnId int,@Condition nvarchar(max),@CalendarZone sysname,
            @RequestZone nvarchar(128)=JSON_VALUE(@RequestJson,'$.TimeZone');
    DECLARE ruleCursor CURSOR LOCAL FAST_FORWARD FOR
      SELECT NodeId,Raw FROM #Nodes WHERE IsGroup=0 ORDER BY NodeId;
    OPEN ruleCursor;
    FETCH NEXT FROM ruleCursor INTO @Id,@Raw;
    WHILE @@FETCH_STATUS=0
    BEGIN
     SET @ColumnId=TRY_CONVERT(int,JSON_VALUE(@Raw,'$.ColumnId'));
     SET @Op=JSON_VALUE(@Raw,'$.Operator');
     SET @Val=JSON_VALUE(@Raw,'$.Value');
     SET @Val2=JSON_VALUE(@Raw,'$.Value2');
     SET @RuleType=NULL;
     SELECT @RuleType=DataType,
       @CalendarZone=CASE COALESCE(JSON_VALUE(FormatJson,'$.timeZone'), @RequestZone)
         WHEN N'Asia/Kolkata' THEN N'India Standard Time'
         WHEN N'Europe/London' THEN N'GMT Standard Time'
         ELSE N'UTC' END
     FROM #Allowed WHERE ColumnId=@ColumnId;
     IF @RuleType IS NULL OR @Op IS NULL OR @Op NOT IN
     (
      N'contains',N'notContains',N'startsWith',N'endsWith',
      N'equals',N'notEquals',N'gt',N'gte',N'lt',N'lte',
      N'between',N'notBetween',N'isEmpty',N'isNotEmpty',
      N'isTrue',N'isFalse',N'today',N'yesterday',N'tomorrow',
      N'thisWeek',N'lastWeek',N'thisMonth',N'lastMonth',N'thisYear',N'lastYear'
     )
      THROW 51223,'Invalid rule ColumnId/operator',1;
     IF @Op IN (N'contains',N'notContains',N'startsWith',N'endsWith') AND @RuleType<>N'text'
       THROW 51224,'Text-only filter operator',1;
     IF @Op IN(N'isTrue',N'isFalse') AND @RuleType<>N'boolean' THROW 51225,'Boolean-only filter operator',1;
     IF @Op IN(N'today',N'yesterday',N'tomorrow',N'thisWeek',N'lastWeek',N'thisMonth',N'lastMonth',N'thisYear',N'lastYear')
       AND @RuleType NOT IN(N'date',N'datetime') THROW 51226,'Date-only filter operator',1;
     IF @Op IN(N'between',N'notBetween') AND (@Val IS NULL OR @Val2 IS NULL) THROW 51227,'Missing range values',1;
     IF @Op IN(N'equals',N'notEquals',N'gt',N'gte',N'lt',N'lte',N'between',N'notBetween',N'contains',N'notContains',N'startsWith',N'endsWith') AND @Val IS NULL
       THROW 51228,'Missing filter value',1;
     IF @RuleType=N'boolean' AND @Val IS NOT NULL AND LOWER(@Val) NOT IN(N'0',N'1',N'true',N'false') THROW 51229,'Invalid bit filter value',1;
     -- Validate typed values at compile time without ever including them in SQL text.
     IF @RuleType=N'datetime'
     BEGIN
       SET @Val=CONVERT(nvarchar(23),CONVERT(datetime2(3),SWITCHOFFSET(TRY_CONVERT(datetimeoffset(3),@Val),'+00:00')),126);
       SET @Val2=CONVERT(nvarchar(23),CONVERT(datetime2(3),SWITCHOFFSET(TRY_CONVERT(datetimeoffset(3),@Val2),'+00:00')),126);
     END;
     IF @RuleType NOT IN(N'text',N'boolean') AND @Op IN(N'equals',N'notEquals',N'gt',N'gte',N'lt',N'lte',N'between',N'notBetween')
     BEGIN
      IF (@RuleType=N'integer' AND (TRY_CONVERT(bigint,@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(bigint,@Val2) IS NULL)))
       OR (@RuleType IN(N'decimal',N'float') AND (TRY_CONVERT(decimal(38,10),@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(decimal(38,10),@Val2) IS NULL)))
       OR (@RuleType IN(N'date',N'datetime') AND (TRY_CONVERT(datetime2,@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(datetime2,@Val2) IS NULL)))
       OR (@RuleType=N'time' AND (TRY_CONVERT(time,@Val) IS NULL OR (@Op IN(N'between',N'notBetween') AND TRY_CONVERT(time,@Val2) IS NULL)))
        THROW 51231,'Invalid typed filter value',1;
     END;
     INSERT #RuleParams(RuleId,ColumnId,Operator,Val,Val2,CalendarZone)
       VALUES(@Id,@ColumnId,@Op,@Val,@Val2,@CalendarZone);
     -- The function ONLY emits a SQL fragment. User values are read from
     -- #RuleParams inside the parameterized statement, not interpolated.
     SET @Condition=dbo.fn_GridRuleConditionSql(@ColumnId,@Id,@RuleType,@Op);
     UPDATE #Nodes SET Expr=N'('+@Condition+N')' WHERE NodeId=@Id;
     FETCH NEXT FROM ruleCursor INTO @Id,@Raw;
    END;
    CLOSE ruleCursor;
    DEALLOCATE ruleCursor;

    -- Bottom-up group fold ensures arbitrary nested AND/OR within bounded depth.
    WHILE EXISTS(SELECT 1 FROM #Nodes WHERE IsGroup=1 AND Expr IS NULL)
    BEGIN
     SET @NodeId=NULL;
     SELECT TOP(1) @NodeId=NodeId FROM #Nodes n WHERE n.IsGroup=1 AND n.Expr IS NULL
       AND NOT EXISTS(SELECT 1 FROM #Nodes child WHERE child.ParentId=n.NodeId AND child.Expr IS NULL)
      ORDER BY n.Depth DESC,n.NodeId DESC;
     IF @NodeId IS NULL THROW 51232,'Invalid nested filter tree',1;
     DECLARE @Combined nvarchar(max),@Comb nvarchar(3),@GroupSeparator nvarchar(5);
     SELECT @Comb=Comb FROM #Nodes WHERE NodeId=@NodeId;
     SET @GroupSeparator=CASE WHEN @Comb=N'or' THEN N' OR ' ELSE N' AND ' END;
     SELECT @Combined=STRING_AGG(CONVERT(nvarchar(max),Expr),@GroupSeparator) WITHIN GROUP(ORDER BY ChildOrder,NodeId)
      FROM #Nodes WHERE ParentId=@NodeId;
     UPDATE #Nodes SET Expr=N'('+COALESCE(@Combined,N'1=1')+N')' WHERE NodeId=@NodeId;
     SET @NodeId=NULL;
    END;
    SELECT @Where+=N' AND '+Expr FROM #Nodes WHERE ParentId IS NULL ORDER BY NodeId;

    -- 08. Compile stable, allowlisted multi-column sorting.
    -- No raw ORDER BY text from the client is ever accepted.
    DECLARE @SortJson nvarchar(max)=JSON_QUERY(@RequestJson,'$.Sort');
    IF @SortJson IS NOT NULL
    BEGIN
     IF (SELECT COUNT(*) FROM OPENJSON(@SortJson))>32 THROW 51233,'Too many sort rules',1;
     IF EXISTS(SELECT 1 FROM OPENJSON(@SortJson) s WHERE
       TRY_CONVERT(int,JSON_VALUE(s.value,'$.ColumnId')) IS NULL OR
       NOT EXISTS(SELECT 1 FROM #Allowed a WHERE a.ColumnId=TRY_CONVERT(int,JSON_VALUE(s.value,'$.ColumnId')))
       OR JSON_VALUE(s.value,'$.Direction') NOT IN(N'asc',N'desc'))
      THROW 51234,'Invalid sort ColumnId/direction',1;
     IF (SELECT COUNT(1) FROM OPENJSON(@SortJson)) <> (SELECT COUNT(DISTINCT TRY_CONVERT(int,JSON_VALUE(value,'$.ColumnId'))) FROM OPENJSON(@SortJson))
      THROW 51237,'Duplicate sort ColumnId',1;
     SELECT @Order=STRING_AGG(CONVERT(nvarchar(max),N'q.'+QUOTENAME(CONVERT(varchar(20),TRY_CONVERT(int,JSON_VALUE(s.value,'$.ColumnId'))))+N' '+UPPER(JSON_VALUE(s.value,'$.Direction'))),N',')
       WITHIN GROUP(ORDER BY TRY_CONVERT(int,s.[key])) FROM OPENJSON(@SortJson) s;
    END;
    IF @GridId IN (1019,1020) AND NULLIF(@Order,N'') IS NULL
      SET @Order=CASE @GridId WHEN 1019 THEN N'q.[84304] DESC' ELSE N'q.[84403] DESC' END;
    IF @GridId IN (1037,1038) AND NULLIF(@Order,N'') IS NULL SET @Order=N'q.[86301] DESC';
    IF @GridId IN (1033,1034,1035,1036) AND NULLIF(@Order,N'') IS NULL
      SET @Order=N'q.[86201] DESC';
    IF @GridId IN (1021,1022) AND NULLIF(@Order,N'') IS NULL
      SET @Order=CASE WHEN @GridId=1021 THEN N'q.[84502] DESC,q.[84501] DESC' ELSE N'q.[84502] ASC,q.[84501] ASC' END;
    -- Use the stable RowId tie-breaker exactly once. An explicit RowId sort must not
    -- produce duplicate ORDER BY keys (SQL Server rejects duplicated columns).
    IF NOT (@GridId IN (1021,1022,1033,1034,1035,1036,1037,1038) AND NOT EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@SortJson,N'[]')))) AND NOT EXISTS(SELECT 1 FROM OPENJSON(COALESCE(@SortJson,N'[]'))
      WHERE TRY_CONVERT(int,JSON_VALUE(value,'$.ColumnId'))=@RowId)
     SET @Order=COALESCE(NULLIF(@Order,N'')+N',',N'')+N'q.'+QUOTENAME(CONVERT(varchar(20),@RowId))+N' ASC';

    DECLARE @QueryCount bigint=0,@RowsJson nvarchar(max)=N'[]',@Dynamic nvarchar(max),@Skip bigint=(CONVERT(bigint,@Page)-1)*@Size;
    DECLARE @ReturnFields nvarchar(max);
    SELECT @ReturnFields=STRING_AGG(CONVERT(nvarchar(max),
      CASE WHEN a.DataType=N'datetime' THEN
        N'CONVERT(nvarchar(23),q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N',126)+N''Z'' AS '
          +QUOTENAME(CONVERT(varchar(20),entries.ColumnId))
      WHEN (a.TableName=N'Employee' AND a.ColumnName=N'RecordedAt')
        OR (@Mode='Standard' AND TYPE_NAME(physicalColumn.system_type_id)=N'datetimeoffset') THEN
        N'CONVERT(varchar(23),CONVERT(datetime2(3),q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N'),126)'
          +N'+DATENAME(tzoffset,q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N') AS '+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))
      WHEN a.DataType=N'decimal' OR (@Mode='Standard' AND TYPE_NAME(physicalColumn.system_type_id)=N'bigint') OR a.ColumnName IN (N'LargeReferenceNo',N'ApplicationLogId',N'GroupId',N'NotificationId',N'HistoryId') THEN
        N'CONVERT(varchar(48),q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))+N') AS '+QUOTENAME(CONVERT(varchar(20),entries.ColumnId))
      ELSE N'q.'+QUOTENAME(CONVERT(varchar(20),entries.ColumnId)) END),N',') WITHIN GROUP(ORDER BY Ord)
     FROM (SELECT -1 AS Ord,@RowId AS ColumnId UNION ALL SELECT Ord,ColumnId FROM #Effective) entries
     JOIN #Allowed a ON a.ColumnId=entries.ColumnId
     LEFT JOIN sys.columns physicalColumn ON physicalColumn.object_id=@ObjectId
       AND physicalColumn.name=a.ColumnName;

    -- 09. Execute exactly one requested operation and preserve its JSON shape.
    IF @Operation=N'Query'
    BEGIN
     SET @Dynamic=@Cte+N'SELECT @Cnt=COUNT_BIG(1) FROM projected q WHERE '+@Where+N';'
         +@Cte+N'SELECT @Rows=COALESCE((SELECT '+@ReturnFields+N' FROM projected q WHERE '+@Where
         +N' ORDER BY '+@Order+N' OFFSET @Skip ROWS FETCH NEXT @Take ROWS ONLY FOR JSON PATH, INCLUDE_NULL_VALUES),N''[]'');';
     EXEC sp_executesql @Dynamic,N'@Cnt bigint OUTPUT,@Rows nvarchar(max) OUTPUT,@Search nvarchar(500),@Skip bigint,@Take int,@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int',
      @Cnt=@QueryCount OUTPUT,@Rows=@RowsJson OUTPUT,@Search=@Search,@Skip=@Skip,@Take=@Size,@EmployeeId=@EmployeeId,@GroupId=@GroupId,@EntityTypeId=@EntityTypeId;
     DECLARE @Pages bigint=IIF(@QueryCount=0,0,1+((@QueryCount-1)/@Size)),@DataJson nvarchar(max);
     SELECT @DataJson=(SELECT @Page AS PageNumber,@Size AS PageSize,@QueryCount AS TotalCount,@Pages AS TotalPages,
       JSON_QUERY(@RowsJson) AS Rows FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     SELECT @ResponseJson=(SELECT @GridId AS GridId,@Version AS SchemaVersion,
       -- JSON_QUERY must be the OUTER expression: CASE(JSON_QUERY(...)) is escaped by FOR JSON.
       JSON_QUERY(CASE WHEN @Include=1 THEN @Schema ELSE NULL END) AS [Schema],
       JSON_QUERY(@DataJson) AS [Data] FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;

    IF @Operation=N'Distinct'
    BEGIN
     DECLARE @DistinctColumn nvarchar(100)=N'q.'+QUOTENAME(CONVERT(varchar(20),@DistinctId));
     DECLARE @DistinctText nvarchar(max)=N'COALESCE('+
       CASE WHEN EXISTS(SELECT 1 FROM #Allowed WHERE ColumnId=@DistinctId AND DataType=N'datetime')
         THEN N'CONVERT(nvarchar(23),'+@DistinctColumn+N',126)+N''Z'''
         ELSE N'CONVERT(nvarchar(4000),'+@DistinctColumn+N')' END+N',N'''')',
       @ValuesJson nvarchar(max)=N'[]',@DistinctCount int=0;
     SET @Dynamic=@Cte+N'SELECT @Cnt=COUNT(1) FROM (SELECT DISTINCT '+@DistinctText+N' AS v FROM projected q WHERE '+@Where+N') d;'
         +@Cte+N'SELECT @Vals=ISNULL(N''[''+STRING_AGG(CONVERT(nvarchar(max),NCHAR(34)+STRING_ESCAPE(v,''json'')+NCHAR(34)),N'','') WITHIN GROUP(ORDER BY v)+N'']'',N''[]'')'
         +N' FROM (SELECT TOP(500) '+@DistinctText+N' AS v FROM projected q WHERE '+@Where
         +N' GROUP BY '+@DistinctText+N' ORDER BY v) d;';
     EXEC sp_executesql @Dynamic,N'@Cnt int OUTPUT,@Vals nvarchar(max) OUTPUT,@Search nvarchar(500),@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int',
        @Cnt=@DistinctCount OUTPUT,@Vals=@ValuesJson OUTPUT,@Search=@Search,@EmployeeId=@EmployeeId,@GroupId=@GroupId,@EntityTypeId=@EntityTypeId;
     SELECT @ResponseJson=(SELECT JSON_QUERY(@ValuesJson) AS [values],@DistinctCount AS [totalDistinct],
       CAST(IIF(@DistinctCount>500,1,0) AS bit) AS [truncated] FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;

    DECLARE @SelectedRows nvarchar(max);
    IF @Operation IN (N'Export',N'ExportRows')
    BEGIN
     SET @SelectedRows=JSON_QUERY(@RequestJson,'$.SelectedRowIds');
     IF @SelectedRows IS NOT NULL
     BEGIN
      IF EXISTS(SELECT 1 FROM OPENJSON(@SelectedRows) WHERE type NOT IN(1,2)) THROW 51235,'Invalid SelectedRowIds',1;
      SET @Where+=N' AND EXISTS(SELECT 1 FROM OPENJSON(@SelectedIds) j WHERE j.value=CONVERT(nvarchar(64),q.'
        +QUOTENAME(CONVERT(varchar(20),@RowId))+N'))';
     END;
    END;

    IF @Operation=N'ExportRows'
    BEGIN
     IF @ExportMaxRows NOT BETWEEN 1 AND 50000 THROW 51236,'Invalid export row limit',1;
     IF @ExportFromUtc IS NOT NULL OR @ExportUntilUtc IS NOT NULL
     BEGIN
      IF @ExportFromUtc IS NULL OR @ExportUntilUtc IS NULL OR @ExportFromUtc>=@ExportUntilUtc
        OR NOT EXISTS (SELECT 1 FROM #Allowed WHERE ColumnId=@ExportDateColumnId AND DataType=N'datetime')
       THROW 51231,'Invalid export date range',1;
      DECLARE @ExportDateField nvarchar(40)=N'q.'+QUOTENAME(CONVERT(varchar(20),@ExportDateColumnId));
      SET @Where+=N' AND '+@ExportDateField+N'>=@FromUtc AND '+@ExportDateField+N'<@UntilUtc';
     END;

     SELECT a.ColumnId,a.ColumnName,a.ColumnHeader,a.DataType
     FROM #Effective e JOIN #Allowed a ON a.ColumnId=e.ColumnId ORDER BY e.Ord;

     DECLARE @ExportFields nvarchar(max),@ReadLimit int=@ExportMaxRows+1;
     SELECT @ExportFields=STRING_AGG(CONVERT(nvarchar(max),N'q.'+QUOTENAME(CONVERT(varchar(20),ColumnId))),N',')
         WITHIN GROUP(ORDER BY Ord) FROM #Effective;
     SET @Dynamic=@Cte+N'SELECT TOP (@Limit) '+@ExportFields+N' FROM projected q WHERE '+@Where+N' ORDER BY '+@Order+N';';
     EXEC sp_executesql @Dynamic,
         N'@Limit int,@SelectedIds nvarchar(max),@Search nvarchar(500),@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int,@FromUtc datetime2(3),@UntilUtc datetime2(3)',
         @Limit=@ReadLimit,@SelectedIds=@SelectedRows,@Search=@Search,@EmployeeId=@EmployeeId,
         @GroupId=@GroupId,@EntityTypeId=@EntityTypeId,@FromUtc=@ExportFromUtc,@UntilUtc=@ExportUntilUtc;
     RETURN;
    END;

    IF @Operation=N'Export'
    BEGIN
     DECLARE @CsvHeader nvarchar(max),@CsvExpr nvarchar(max),@Content nvarchar(max)=N'',@ExportCount bigint=0;
     DECLARE @CsvLineSeparator nvarchar(2)=NCHAR(13)+NCHAR(10);
     SELECT @CsvHeader=STRING_AGG(CONVERT(nvarchar(max),N'"'+REPLACE(CASE WHEN JSON_VALUE(@RequestJson,N'$.UseDisplayHeaders')=N'true'
       THEN COALESCE(NULLIF(JSON_VALUE(@RequestJson,N'$.LocalizedHeaders."' + CONVERT(nvarchar(20),a.ColumnId) + N'"'),N''),a.ColumnHeader)
       ELSE a.ColumnName END,N'"',N'""')+N'"'),N',') WITHIN GROUP(ORDER BY e.Ord)
      FROM #Effective e JOIN #Allowed a ON a.ColumnId=e.ColumnId;
     SELECT @CsvExpr=STRING_AGG(CONVERT(nvarchar(max),dbo.fn_GridCsvCellSql(e.ColumnId,a.DataType)),N'+N'',''+')
      WITHIN GROUP(ORDER BY e.Ord) FROM #Effective e JOIN #Allowed a ON a.ColumnId=e.ColumnId;
     SET @Dynamic=@Cte+N'SELECT @Cnt=COUNT_BIG(1) FROM projected q WHERE '+@Where+N';'
     +N'IF @Cnt<=50000 BEGIN '+@Cte
     +N'SELECT @Output=COALESCE(STRING_AGG(CONVERT(nvarchar(max),CsvLine) COLLATE DATABASE_DEFAULT,@CsvLineSeparator COLLATE DATABASE_DEFAULT) WITHIN GROUP(ORDER BY rn),N'''')'
     +N' FROM (SELECT ROW_NUMBER() OVER(ORDER BY '+@Order+N') AS rn,'+@CsvExpr+N' AS CsvLine FROM projected q WHERE '+@Where+N') rows; END;';
     EXEC sp_executesql @Dynamic,N'@Cnt bigint OUTPUT,@Output nvarchar(max) OUTPUT,@SelectedIds nvarchar(max),@Search nvarchar(500),@CsvLineSeparator nvarchar(2),@EmployeeId nvarchar(64),@GroupId int,@EntityTypeId int',
      @Cnt=@ExportCount OUTPUT,@Output=@Content OUTPUT,@SelectedIds=@SelectedRows,@Search=@Search,@CsvLineSeparator=@CsvLineSeparator,@EmployeeId=@EmployeeId,@GroupId=@GroupId,@EntityTypeId=@EntityTypeId;
     IF @ExportCount>50000 THROW 51236,'Export row limit exceeded',1;
     DECLARE @Csv nvarchar(max)=NCHAR(65279)+@CsvHeader+IIF(@ExportCount>0,NCHAR(13)+NCHAR(10)+@Content,N'');
     SELECT @ResponseJson=(SELECT @Csv AS [content],N'text/csv;charset=utf-8' AS [mimeType],N'grid-'+CONVERT(nvarchar(10),@GridId)+N'.csv' AS [fileName]
      FOR JSON PATH,WITHOUT_ARRAY_WRAPPER);
     RETURN;
    END;
END;
GO
