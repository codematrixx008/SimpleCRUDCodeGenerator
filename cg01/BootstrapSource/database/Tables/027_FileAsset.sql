-- Scope  : Base
-- Module : FileAsset
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.FileAsset
(
    Id                 INT               IDENTITY(1,1) NOT NULL CONSTRAINT PK_FileAsset PRIMARY KEY,
    StorageKey         NVARCHAR(500)     NOT NULL CONSTRAINT UQ_FileAsset_StorageKey UNIQUE,
    OriginalName       NVARCHAR(260)     NOT NULL,
    MimeType           NVARCHAR(150)     NOT NULL,
    ByteLength         BIGINT            NOT NULL,
    Sha256             VARBINARY(32)     NOT NULL,
    UploadedByUserId   INT               NULL CONSTRAINT FK_FileAsset_UploadedByUserId REFERENCES dbo.Users(UserId),
    CreatedUtc         DATETIME2(3)      NOT NULL CONSTRAINT DF_FileAsset_CreatedUtc DEFAULT SYSUTCDATETIME(),
    IsDeleted          BIT               NOT NULL CONSTRAINT DF_FileAsset_IsDeleted DEFAULT 0,
    AssetPurpose       VARCHAR(24)       NOT NULL
        CONSTRAINT DF_FileAsset_AssetPurpose DEFAULT ('EmployeeProfile'),
    CleanupClaimId     UNIQUEIDENTIFIER  NULL,
    CleanupClaimedUtc  DATETIME2(3)      NULL,
    ContentPurgedUtc   DATETIME2(3)      NULL,
    CleanupAttempts    INT               NOT NULL CONSTRAINT DF_FileAsset_CleanupAttempts DEFAULT(0),
    CONSTRAINT CK_FileAsset_AssetPurpose
        CHECK (AssetPurpose IN ('EmployeeProfile', 'Document'))
);
GO

-- Indexes
CREATE INDEX IX_FileAsset_Cleanup ON dbo.FileAsset(ContentPurgedUtc,CreatedUtc,Id) INCLUDE(CleanupAttempts,CleanupClaimedUtc,AssetPurpose,StorageKey);
GO
