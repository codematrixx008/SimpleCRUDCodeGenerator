import { useAppData } from '../../../data/FrameworkDataProvider';
import { useAppServices } from '../../../runtime/FrameworkServicesProvider';
import { useBsPageContext, useBsPageHeader, bsSearchScope, useBsModuleSearch } from 'my-bs-controls';
import { useAppSelector } from '../../../state/hooks';
import { registeredModules } from '../../../registry/moduleRegistry';
import { matchesRecordSearch } from '../../../search/searchAdapters';
import { useMemo } from 'react';
import { createScopedCollectionDataSource } from '../../../data/context/createScopedCollectionDataSource';
import { scopedModuleRecords } from '../../../data/context/appContextRelations';
import { moduleSearchOwner } from '../../../search/moduleSearchRegistry';
import { CollectionGrid } from '../grids/CollectionGrid';
import { exportCsv } from '../../../utils/download';
/** A collection List is generic: module metadata resolves root scope, Search and independent grid filters. */
export function CollectionPage({ providerRows, onInlineEdit: commitInline, onImportRows: commitImport }: {
  providerRows?: readonly import('../../../data/appData.types').GenericRecord[];
  onInlineEdit?: (id: string, field: string, value: unknown) => void | boolean | Promise<void | boolean>;
  onImportRows?: (rows: import('../../../data/appData.types').GenericRecord[]) => void | Promise<void>;
} = {}) {
  const [store, setStore] = useAppData(),
    services = useAppServices(),
    page = useBsPageContext();
  const search = useBsModuleSearch();
  const dataContext = useAppSelector(state => state.dataContext);
  const collectionRevision = useAppSelector(state => state.dataChanges.collections);
  const module = registeredModules.find(item => item.key === page.moduleKey && item.id === page.parentId);
  if (!module) throw Error('The active module is not registered: ' + page.moduleKey);
  const commands = services.listCommandsFor(module);
  const listId = module?.children.find(item => item.kind === 'list')?.id;
  const owner = module ? moduleSearchOwner(module, page.contextIds, page.recordId) : '';
  const criteria = module && listId ? search.applied[bsSearchScope(module.id, listId, `${dataContext.source}:${dataContext.scopeKey}`, owner)]?.criteria : undefined;
  useBsPageHeader();
  const detailLeaf = module?.children.find(child => child.kind === 'details' && (child.requiresRecord || child.allowsCreate));
  const openDetails = detailLeaf ? (id: string) => { void services.openPage({ parentId: module!.id, childId: detailLeaf.id, recordId: id }); } : undefined;
  const serverScopedQuery = module?.collection && dataContext.source === 'server'
    ? { moduleId: Number(module.id), contextIds: page.contextIds ?? {},
        scopeKey: dataContext.scopeKey, baseUrl: dataContext.baseUrl, endpoint: module.contextRelations?.length ? 'context-grid' as const : 'grid' as const, revision: collectionRevision, criteria } : null;
  const serverQueryKey = serverScopedQuery ? JSON.stringify(serverScopedQuery) : '';
  const gridSource = useMemo(() => serverScopedQuery ? createScopedCollectionDataSource(serverScopedQuery) : undefined, [serverQueryKey]);
  const name = module.dataKey,
    // Server-mode root-linked Lists use server-scoped pages, never unrestricted cached arrays.
    records = serverScopedQuery ? [] : (providerRows ?? store.modules[name] ?? []),
    // System scope is independent of user search and BsBaseDataGrid column filters.
    // Missing Employee or invalid relations MUST NOT expose an unscoped List.
    scopedRecords = module?.contextKey
      ? scopedModuleRecords(records, module.contextKey, page.contextIds ?? {})
      : records;
  return (
    <CollectionGrid
      key={`${name}:${module?.id}:${JSON.stringify(page.contextIds ?? {})}:${dataContext.source}`}
      name={name}
      pageSize={module.configs?.list?.pageSize}
      records={scopedRecords.filter(row => matchesRecordSearch(row as Record<string, unknown>, criteria))}
      dataSource={gridSource}
      gridMode={dataContext.gridMode}
      readOnly={Boolean(gridSource)}
      refreshKey={collectionRevision}
      gridRef={services.gridRef}
      gridState={services.gridState}
      onGridStateChange={services.onGridStateChange}
      onAdd={commands.add}
      onEdit={(id) => openDetails ? openDetails(id) : commands.edit(id)}
      onOpenDetails={openDetails}
      onDelete={id => commands.delete([id])}
      onExport={() => gridSource
        ? services.gridRef.current?.exportData('csv')
        : exportCsv(`${name.toLowerCase().replaceAll(' ', '-')}.csv`, scopedRecords.filter(row => matchesRecordSearch(row as Record<string, unknown>, criteria)))}
      onInlineEdit={(id, field, value) =>
        commitInline ? commitInline(id, field, value) : setStore((old) => ({
          ...old,
          modules: {
            ...old.modules,
            [name]: old.modules[name].map((row) =>
              row.id === id ? { ...row, [field]: String(value) } : row,
            ),
          },
        }))
      }
      onImportRows={(rows) =>
        commitImport ? commitImport(rows) : setStore((old) => ({
          ...old,
          modules: { ...old.modules, [name]: [...(old.modules[name] ?? []), ...rows] },
        }))
      }
    />
  );
}
