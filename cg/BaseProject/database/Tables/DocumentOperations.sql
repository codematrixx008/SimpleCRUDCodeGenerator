-- Scope  : Base
-- Module : DocumentOperations
-- Final table definition. Source: 51 plus later schema changes.
CREATE TABLE dbo.DocumentOperations
(
    Id            INT               IDENTITY NOT NULL PRIMARY KEY,
    UserId        INT               NOT NULL REFERENCES dbo.Users(UserId),
    OperationId   UNIQUEIDENTIFIER  NOT NULL,
    DocumentId    INT               NOT NULL REFERENCES dbo.Documents(DocumentId),
    Action        NVARCHAR(30)      NOT NULL,
    VersionId     INT               NULL REFERENCES dbo.DocumentFileVersions(Id),
    ContentHash   BINARY(32)        NULL,
    EntityTypeId  INT               NULL,
    EntityId      NVARCHAR(64)      NULL,
    CreatedUtc    DATETIME2(3)      NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT UQ_DocumentOperation UNIQUE(UserId,OperationId)
);
GO
