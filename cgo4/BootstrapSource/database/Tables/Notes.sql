-- Scope  : Base
-- Module : Notes
-- Final table definition. Source: 33 plus later schema changes.
CREATE TABLE dbo.Notes
(
    NoteId            INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Notes PRIMARY KEY,
    EntityTypeId      INT            NOT NULL CONSTRAINT FK_Notes_EntityTypes
        REFERENCES dbo.EntityTypes(entityTypeId),
    EntityId          NVARCHAR(64)   COLLATE Latin1_General_100_BIN2 NOT NULL,
    Subject           NVARCHAR(200)  NOT NULL,
    NoteHtml          NVARCHAR(MAX)  NOT NULL,
    CreatedUtc        DATETIME2(3)   NOT NULL CONSTRAINT DF_Notes_CreatedUtc DEFAULT SYSUTCDATETIME(),
    CreatedByUserId   INT            NOT NULL CONSTRAINT FK_Notes_CreatedBy REFERENCES dbo.Users(UserId),
    ModifiedUtc       DATETIME2(3)   NULL,
    ModifiedByUserId  INT            NULL CONSTRAINT FK_Notes_ModifiedBy REFERENCES dbo.Users(UserId),
    IsDeleted         BIT            NOT NULL CONSTRAINT DF_Notes_IsDeleted DEFAULT 0,
    RowVersion        ROWVERSION     NOT NULL,
    CONSTRAINT CK_Notes_EntityId CHECK (LEN(LTRIM(RTRIM(EntityId))) > 0),
    CONSTRAINT CK_Notes_Subject CHECK (LEN(LTRIM(RTRIM(Subject))) > 0)
);
GO

-- Indexes
CREATE INDEX IX_Notes_Owner_List ON dbo.Notes(EntityTypeId, EntityId, IsDeleted, CreatedUtc DESC, NoteId DESC);
GO
