-- Scope  : Base
-- Module : Documents
-- Final table definition. Source: 33 plus later schema changes.
CREATE TABLE dbo.Documents
(
    DocumentId            INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Documents PRIMARY KEY,
    EntityTypeId          INT            NOT NULL CONSTRAINT FK_Documents_EntityTypes
        REFERENCES dbo.EntityTypes(entityTypeId),
    EntityId              NVARCHAR(64)   COLLATE Latin1_General_100_BIN2 NOT NULL,
    FileAssetId           INT            NOT NULL CONSTRAINT FK_Documents_FileAsset
        REFERENCES dbo.FileAsset(Id),
    Title                 NVARCHAR(200)  NOT NULL,
    DocumentTypeChoiceId  INT            NULL CONSTRAINT FK_Documents_AppChoices
        REFERENCES dbo.AppChoices(Id),
    CreatedUtc            DATETIME2(3)   NOT NULL CONSTRAINT DF_Documents_CreatedUtc DEFAULT SYSUTCDATETIME(),
    CreatedByUserId       INT            NOT NULL CONSTRAINT FK_Documents_CreatedBy REFERENCES dbo.Users(UserId),
    ModifiedUtc           DATETIME2(3)   NULL,
    ModifiedByUserId      INT            NULL CONSTRAINT FK_Documents_ModifiedBy REFERENCES dbo.Users(UserId),
    IsDeleted             BIT            NOT NULL CONSTRAINT DF_Documents_IsDeleted DEFAULT 0,
    RowVersion            ROWVERSION     NOT NULL,
    DeletedUtc            DATETIME2(3)   NULL,
    DeletedByUserId       INT            NULL REFERENCES dbo.Users(UserId),
    RestoreUntilUtc       DATETIME2(3)   NULL,
    CONSTRAINT CK_Documents_EntityId CHECK (LEN(LTRIM(RTRIM(EntityId))) > 0),
    CONSTRAINT CK_Documents_Title CHECK (LEN(LTRIM(RTRIM(Title))) > 0)
);
GO

-- Indexes
CREATE INDEX IX_Documents_Owner_List ON dbo.Documents(EntityTypeId, EntityId, IsDeleted, CreatedUtc DESC, DocumentId DESC);
GO
