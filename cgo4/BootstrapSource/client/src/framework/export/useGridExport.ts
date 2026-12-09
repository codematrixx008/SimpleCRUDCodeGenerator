import type { BsNotify } from 'my-bs-controls';
import { useLayoutEffect, useState, type RefObject } from 'react';
import { ActionId, useBsMessages } from 'my-bs-controls';
import type { BsEnterpriseGridApi, BsEnterpriseGridRow, BsGridDownloadFormat, BsGridExportContext } from 'my-bs-controls/enterprise-grid';
import { useAppSelector } from '../state/hooks';
import { getAccountSessionRevision } from '../userContext/accountSession';
import { effectiveExportFormats, exportScopeKey } from './exportPolicy';

const formatIds = { csv: ActionId.ExportCsv, xlsx: ActionId.ExportXlsx, pdf: ActionId.ExportPdf } as const;
interface OpenExport {
  pageKey: string;
  grid: BsGridExportContext;
  format?: BsGridDownloadFormat;
}

export function useGridExport(pageKey: string, gridId: number | undefined,
  gridRef: RefObject<BsEnterpriseGridApi<BsEnterpriseGridRow> | null>, notify: BsNotify,
  toolbarActionIds?: readonly number[], contextIds?: Readonly<Record<string, string | number>>,
  active = true, registeredActionIds = toolbarActionIds) {
  const text = useBsMessages();
  const account = useAppSelector(state => state.dataContext.scopeKey);
  const revision = getAccountSessionRevision();
  const current = active ? gridRef.current?.getGridExportContext?.() : undefined;
  const scope = exportScopeKey(pageKey, account, revision, gridId ?? current?.gridId, contextIds ?? current?.contextIds);
  const [opened, setOpened] = useState<OpenExport>();
  useLayoutEffect(() => setOpened(undefined), [scope]);
  const formats = current ? effectiveExportFormats(current, toolbarActionIds, formatIds) : [];
  const optionsAllowed = toolbarActionIds === undefined || toolbarActionIds.includes(ActionId.ExportOptions);
  const registered = registeredActionIds?.some(id => id === ActionId.ExportXlsx || id === ActionId.ExportPdf || id === ActionId.ExportOptions);

  function open(format?: BsGridDownloadFormat) {
    const grid = gridRef.current?.getGridExportContext?.();
    if (!active || !grid || (gridId !== undefined && grid.gridId !== gridId) ||
        (contextIds && exportScopeKey('', '', 0, gridId, contextIds) !== exportScopeKey('', '', 0, gridId, grid.contextIds))) {
      notify.warning(text('GridExportNotReady', 'The Grid is not ready for export.'));
      return;
    }
    const available = effectiveExportFormats(grid, toolbarActionIds, formatIds);
    if (!available.length || (format ? !available.includes(format) : !optionsAllowed)) return;
    setOpened({ pageKey: exportScopeKey(pageKey, account, revision, gridId ?? grid.gridId, contextIds ?? grid.contextIds),
      grid: { ...grid, formats: available }, format });
  }

  // A live DB visibility change also invalidates an already open dialog.
  const stillAllowed = opened && opened.grid.formats?.every(format => formats.includes(format)) &&
    (opened.format !== undefined || optionsAllowed);
  useLayoutEffect(() => { if (opened && !stillAllowed) setOpened(undefined); }, [opened, stillAllowed]);
  return {
    popup: opened?.pageKey === scope && stillAllowed ? opened : undefined,
    open: registered || current ? open : undefined,
    formats: current ? formats : registered ? [] : undefined,
    close: () => setOpened(undefined),
  };
}
