-- Scope  : Base
-- Module : AppColumns
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppColumns
(
    ColumnId         INT            NOT NULL PRIMARY KEY,
    TableId          INT            NOT NULL REFERENCES dbo.[AppTables](TableId),
    ColumnName       SYSNAME        NOT NULL,
    DataType         NVARCHAR(32)   NOT NULL,
    FieldName        NVARCHAR(128)  NULL,
    ColumnHeader     NVARCHAR(150)  NULL,
    LabelKey         NVARCHAR(128)  NULL,
    ControlType      VARCHAR(3)     NULL,
    ValueKind        VARCHAR(30)    NULL,
    IsRequired       BIT            NULL,
    [Length]         INT            NULL,
    [Precision]      INT            NULL,
    IsReadOnly       BIT            NULL,
    IsHidden         BIT            NULL,
    IncludedInForm   BIT            NULL,
    SourceKey        NVARCHAR(80)   NULL,
    ChoiceGroupId    INT            NULL REFERENCES dbo.AppChoicesGroups(Id),
    ChoiceValueMode  VARCHAR(10)    NULL,
    ActionKey        NVARCHAR(100)  NULL,
    CONSTRAINT UQ_AppColumns_Table_Column UNIQUE(TableId,ColumnName),
    CONSTRAINT CK_AppColumns_ControlType CHECK(ControlType IS NULL OR LEN(ControlType)=3),
    CONSTRAINT CK_AppColumns_LengthPrecision CHECK(([Length] IS NULL OR [Length]>=0) AND ([Precision] IS NULL OR [Precision]>=0)),
    CONSTRAINT CK_AppColumns_OptionSource CHECK(SourceKey IS NULL OR ChoiceGroupId IS NULL),
    CONSTRAINT CK_AppColumns_ChoiceMode CHECK((ChoiceGroupId IS NULL AND ChoiceValueMode IS NULL) OR
        (ChoiceGroupId IS NOT NULL AND ChoiceValueMode IS NOT NULL AND ChoiceValueMode IN('id','name','code') AND (ControlType IS NULL OR ControlType IN('DRP','CMB')))),
    CONSTRAINT UQ_AppColumns_TableId_ColumnId UNIQUE(TableId,ColumnId)
);
GO
