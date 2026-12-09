-- Scope  : Base
-- Module : AppLayoutMappings
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppLayoutMappings
(
    LayoutID        INT          NOT NULL CONSTRAINT PK_AppLayoutMappings PRIMARY KEY,
    LayoutType      VARCHAR(30)  NOT NULL,
    ParentLayoutID  INT          NULL CONSTRAINT FK_AppLayoutMappings_Parent REFERENCES dbo.AppLayoutMappings(LayoutID),
    PageID          INT          NULL CONSTRAINT FK_AppLayoutMappings_AppPages REFERENCES dbo.AppPages(PageID),
    TabID           INT          NULL CONSTRAINT FK_AppLayoutMappings_AppTabs REFERENCES dbo.AppTabs(TabID),
    SectionID       INT          NULL CONSTRAINT FK_AppLayoutMappings_AppSections REFERENCES dbo.AppSections(SectionID),
    ColumnID        INT          NULL CONSTRAINT FK_AppLayoutMappings_AppColumns REFERENCES dbo.AppColumns(ColumnId),
    PositionIndex   INT          NULL,
    RowNo           INT          NULL,
    ColumnNo        INT          NULL,
    RowSpan         INT          NULL,
    ColSpan         INT          NULL,
    CONSTRAINT CK_AppLayoutMappings_Identity CHECK (
        (LayoutType = 'Page' AND PageID IS NOT NULL AND TabID IS NULL
        AND SectionID IS NULL AND ColumnID IS NULL AND ParentLayoutID IS NULL)
        OR (LayoutType = 'Tab' AND PageID IS NULL AND TabID IS NOT NULL
        AND SectionID IS NULL AND ColumnID IS NULL AND ParentLayoutID IS NOT NULL)
        OR (LayoutType = 'Row' AND PageID IS NULL AND TabID IS NULL
        AND SectionID IS NULL AND ColumnID IS NULL AND ParentLayoutID IS NOT NULL)
        OR (LayoutType = 'Section' AND PageID IS NULL AND TabID IS NULL
        AND SectionID IS NOT NULL AND ColumnID IS NULL AND ParentLayoutID IS NOT NULL)
        OR (LayoutType = 'Control' AND PageID IS NULL AND TabID IS NULL
        AND SectionID IS NULL AND ColumnID IS NOT NULL AND ParentLayoutID IS NOT NULL)
        ),
    CONSTRAINT CK_AppLayoutMappings_Position CHECK (
        (ParentLayoutID IS NULL OR ParentLayoutID <> LayoutID)
        AND (PositionIndex IS NULL OR PositionIndex >= 0)
        AND (RowNo IS NULL OR RowNo >= 1)
        AND (ColumnNo IS NULL OR ColumnNo BETWEEN 1 AND 12)
        AND (RowSpan IS NULL OR RowSpan >= 1)
        AND (ColSpan IS NULL OR ColSpan BETWEEN 1 AND 12)
        AND (ColumnNo IS NULL OR ColSpan IS NULL OR ColumnNo + ColSpan <= 13)
        )
);
GO

-- Indexes
CREATE INDEX IX_AppLayoutMappings_Parent_Order
            ON dbo.AppLayoutMappings(ParentLayoutID, PositionIndex, LayoutID);
GO
