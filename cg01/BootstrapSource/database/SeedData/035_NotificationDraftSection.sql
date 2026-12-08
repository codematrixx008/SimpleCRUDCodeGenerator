-- Scope  : Base
-- Module : NotificationDraftSection
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible)
VALUES(240704,N'notification-compose-drafts',N'Saved drafts',N'Grid',4,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex)
VALUES(930120,'Section',910112,240704,4);
GO
