-- Scope  : Base
-- Module : ApplicationLogs
-- Final table definition. Source: 36 plus later schema changes.
CREATE TABLE dbo.ApplicationLogs
(
    ApplicationLogId  BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_ApplicationLogs PRIMARY KEY,
    EventId           UNIQUEIDENTIFIER  NOT NULL,
    CreatedUtc        DATETIME2(3)      NOT NULL,
    Application       NVARCHAR(128)     NOT NULL,
    EventKind         VARCHAR(32)       NOT NULL,
    LogType           VARCHAR(20)       NOT NULL,
    Severity          VARCHAR(20)       NOT NULL,
    Source            NVARCHAR(256)     NOT NULL,
    RequestId         NVARCHAR(128)     NULL,
    UserId            INT               NULL,
    Module            NVARCHAR(128)     NULL,
    Message           NVARCHAR(4000)    NULL,
    Exception         NVARCHAR(MAX)     NULL,
    OtherInfo         NVARCHAR(MAX)     NULL,
    DurationMs        FLOAT             NULL,
    Outcome           VARCHAR(20)       NULL,
    HttpMethod        VARCHAR(16)       NULL,
    Route             NVARCHAR(256)     NULL,
    StatusCode        INT               NULL
);
GO

-- Indexes
CREATE INDEX IX_ApplicationLogs_CreatedUtc ON dbo.ApplicationLogs(CreatedUtc);
GO

CREATE INDEX IX_ApplicationLogs_RequestId ON dbo.ApplicationLogs(RequestId,CreatedUtc);
GO
