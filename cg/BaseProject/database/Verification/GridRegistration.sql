-- Scope  : Integration
-- Module : GridRegistration
-- Fresh-install registration contract. No data mutation or test fixture in production setup.
IF OBJECT_ID(N'dbo.USP_Grid_Execute',N'P') IS NULL
    THROW 51990,'Missing common Grid dispatcher',1;
DECLARE @Expected TABLE (GridId int PRIMARY KEY, TableId int, ExecutionMode varchar(16), ExecutionRouteKey varchar(40));
INSERT @Expected VALUES
    (1003,8320,'Specialized','LiveSpecialized'),
    (1004,8330,'Specialized','LiveSpecialized'),
    (1005,8320,'Specialized','EmployeePhones'),
    (1006,8330,'Specialized','OwnerAddresses'),
    (1007,8350,'Specialized','AppChoiceGroup'),
    (1008,8350,'Specialized','LiveSpecialized'),
    (1009,8360,'Specialized','LiveSpecialized'),
    (1010,8370,'Standard',NULL),
    (1011,8380,'Standard',NULL),
    (1012,8390,'Standard',NULL),
    (1013,8400,'Standard',NULL),
    (1014,8410,'Standard',NULL),
    (1015,8420,'Standard',NULL),
    (1016,8370,'Specialized','LiveSpecialized'),
    (1017,8410,'Specialized','LiveSpecialized'),
    (1018,8420,'Specialized','LiveSpecialized'),
    (1019,8430,'Specialized','OwnerDocuments'),
    (1020,8440,'Specialized','OwnerNotes'),
    (1021,8450,'Specialized','ApplicationLogs'),
    (1022,8450,'Specialized','ApplicationLogs'),
    (1024,8470,'Specialized','LiveSpecialized'),
    (1025,8480,'Specialized','LiveSpecialized'),
    (1026,8490,'Specialized','LiveSpecialized'),
    (1027,8500,'Specialized','LiveSpecialized'),
    (1028,8510,'Specialized','LiveSpecialized'),
    (1029,8510,'Specialized','LiveSpecialized'),
    (1030,8550,'Specialized','Attachment'),
    (1031,8430,'Specialized','Attachment'),
    (1032,8580,'Specialized','Attachment'),
    (1033,8620,'Specialized','Notification'),
    (1034,8620,'Specialized','Notification'),
    (1035,8620,'Specialized','Notification'),
    (1036,8620,'Specialized','Notification'),
    (1037,8630,'Specialized','Notification'),
    (1038,8630,'Specialized','Notification'),
    (1039,8640,'Specialized','Notification'),
    (1040,8650,'Specialized','Notification'),
    (1041,8640,'Specialized','Notification');
IF EXISTS (SELECT GridId,TableId,ExecutionMode,ExecutionRouteKey FROM @Expected
    EXCEPT SELECT GridId,TableId,ExecutionMode,ExecutionRouteKey FROM dbo.AppGrids)
    THROW 51990,'Existing Grid registration contract mismatch',1;
IF EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId IN(1001,1002,1023))
    THROW 51990,'Reserved or retired GridId registered',1;
IF EXISTS(SELECT 1 FROM dbo.AppGrids g JOIN dbo.AppTables t ON t.TableId=g.TableId
    WHERE g.ExecutionMode='Standard' AND (t.IsStandardGridSource=0 OR t.PrimaryKeyColumnId<>g.RowIdColumnId))
    THROW 51990,'Unapproved Standard Grid registration',1;
-- Execute metadata-only validation for the six converted roots; no user or business rows required.
DECLARE @id int=1010,@request nvarchar(max),@response nvarchar(max);
WHILE @id<=1015
BEGIN
    SET @request=N'{"GridId":'+CONVERT(nvarchar(10),@id)+N'}';
    EXEC dbo.USP_Grid_Execute @Operation=N'Chooser',@RequestJson=@request,@ResponseJson=@response OUTPUT;
    IF ISNULL(TRY_CONVERT(int,JSON_VALUE(@response,'$.GridId')),0)<>@id
        THROW 51990,'Standard chooser verification failed',1;
    SET @id+=1;
END;
PRINT 'Grid registration and Standard chooser checks passed.';
GO
