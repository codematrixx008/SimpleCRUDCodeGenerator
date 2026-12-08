-- Scope  : Base
-- Module : ApplicationLogNavigation
-- Batch 3: align the existing log List tab's navigation kind with the workspace host.
-- Normalize the Application Logs List navigation after seeding its metadata.
IF NOT EXISTS (SELECT 1 FROM dbo.AppTabs WHERE TabId=2001 AND GridId=1021)
    THROW 51045, 'Application Logs List metadata is required.', 1;
GO
UPDATE dbo.AppTabs SET TabType=N'List' WHERE TabId=2001 AND GridId=1021;
GO

-- Standard read-only Application Logs List toolbar. Search registration remains in module.ts.
INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
SELECT 2001,N'',a.ActionId,a.ActionOrder
FROM (VALUES (111,0),(14,1),(15,2),(101,3),(102,4),(106,5),(104,6)) a(ActionId,ActionOrder)
WHERE NOT EXISTS (SELECT 1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=2001 AND t.SectionId=N'' AND t.ActionId=a.ActionId);
GO
