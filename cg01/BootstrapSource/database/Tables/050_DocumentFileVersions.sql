-- Scope  : Base
-- Module : DocumentFileVersions
-- Final table definition. Source: 51 plus later schema changes.
CREATE TABLE dbo.DocumentFileVersions
(
    Id               INT           IDENTITY NOT NULL PRIMARY KEY,
    DocumentId       INT           NOT NULL REFERENCES dbo.Documents(DocumentId),
    FileAssetId      INT           NOT NULL REFERENCES dbo.FileAsset(Id),
    VersionNo        INT           NOT NULL CHECK(VersionNo>0),
    CreatedUtc       DATETIME2(3)  NULL,
    CreatedByUserId  INT           NULL REFERENCES dbo.Users(UserId),
    IsBackfilled     BIT           NOT NULL DEFAULT(0),
    CONSTRAINT UQ_DocumentVersion UNIQUE(DocumentId,VersionNo)
);
GO
