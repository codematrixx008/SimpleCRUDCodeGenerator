-- Scope  : Base
-- Module : ToolbarActions
-- Final table definition. Source: 18 plus later schema changes.
CREATE TABLE dbo.ToolbarActions
(
    ToolbarActionId  INT            IDENTITY(1,1) NOT NULL,
    ChildTabId       INT            NOT NULL,
    SectionId        NVARCHAR(100)  NOT NULL,
    ActionId         INT            NOT NULL,
    ActionOrder      INT            NOT NULL,
    IsVisible        BIT            NOT NULL CONSTRAINT DF_ToolbarActions_IsVisible DEFAULT (1),
    CONSTRAINT PK_ToolbarActions PRIMARY KEY (ToolbarActionId),
    CONSTRAINT UQ_ToolbarActions_Action UNIQUE (ChildTabId,SectionId,ActionId),
    CONSTRAINT UQ_ToolbarActions_Order UNIQUE (ChildTabId,SectionId,ActionOrder)
);
GO
