import { confirmApp } from '../../../feedback/appConfirmation';
import { createBsListCellRenderers } from 'my-bs-controls';
import { useDataCapabilities } from '../../../data/useDataCapabilities';
import { useRef, useState, type RefObject } from 'react';
import type { GenericRecord } from '../../../data/appData.types';
import { uid } from '../../../utils/uid';
import { BsGridToolbar } from 'my-bs-controls/enterprise-grid';
import type { BsEnterpriseGridRow, BsEnterpriseGridDataSource, BsEnterpriseGridMode, BsEnterpriseGridApi, BsEnterpriseGridState } from 'my-bs-controls/enterprise-grid';
import { BsDataGrid } from 'my-bs-controls/enterprise-grid';
import { getModuleColumns, getModuleFields } from '../../../registry/moduleGridRegistry';
interface ExternalGridProps {
    gridRef?: RefObject<BsEnterpriseGridApi<BsEnterpriseGridRow>>;
    gridState?: BsEnterpriseGridState | null;
    dataSource?: BsEnterpriseGridDataSource<BsEnterpriseGridRow>;
    gridMode?: BsEnterpriseGridMode;
    refreshKey?: number;
    onGridStateChange?: (state: BsEnterpriseGridState) => void;
}
export function CollectionGrid({ name, pageSize = 10, records, onAdd, onEdit, onDelete, onExport, onInlineEdit, onImportRows, onDeleteMany, onOpenDetails, readOnly = false, section = false, gridRef: externalRef, gridState, onGridStateChange, dataSource, gridMode, refreshKey }: {
    name: string;
    pageSize?: number;
    records: GenericRecord[];
    onAdd: () => void;
    onEdit: (id: string) => void;
    onDelete: (id: string) => void;
    onDeleteMany?: (ids: string[]) => void;
    onOpenDetails?: (id: string) => void;
    readOnly?: boolean;
    onExport: () => void;
    onInlineEdit: (id: string, field: string, value: unknown) => void;
    onImportRows: (rows: GenericRecord[]) => void;
    section?: boolean;
} & ExternalGridProps) {
    const sectionGridRef = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null);
    const [sectionState, setSectionState] = useState<BsEnterpriseGridState | null>(null);
    const activeGridRef = section ? sectionGridRef : externalRef;
    const capabilities = useDataCapabilities();
    const editable = capabilities.writable && !readOnly;
    const fields = getModuleFields(name);
    const configColumns = getModuleColumns(name);
    const deleteSelected = async (ids: string[]) => {
        if (ids.length && await confirmApp(`Delete ${ids.length} selected ${name.toLowerCase()} record(s)?`)) {
            // Existing consumer callback handles the removal; each record ID is passed to the page.
            if (editable) {
                if (onDeleteMany)
                    onDeleteMany(ids);
                else
                    ids.forEach(onDelete);
                activeGridRef?.current?.clearSelection();
            }
        }
    };
    return <BsDataGrid<BsEnterpriseGridRow> mode="list" containerClassName="generic-records" fillViewport={!section} toolbar={section && <BsGridToolbar variant="section" title={name} gridRef={sectionGridRef} state={sectionState} allowEdit={editable} allowExport={capabilities.exportable} columns={configColumns} onAdd={onAdd} onEdit={onEdit} onDelete={deleteSelected} onExport={onExport}/>} gridRef={activeGridRef} rows={dataSource ? undefined : records as BsEnterpriseGridRow[]} dataSource={dataSource} columns={configColumns} gridState={section ? sectionState : gridState} onStateChange={section ? setSectionState : onGridStateChange} config={{ mode: gridMode, refreshKey, readOnly: !editable, pageSize, density: 'compact', showToolbar: false }} onEdit={editable ? row => onEdit(String(row.id)) : undefined} onDelete={editable ? ids => onDeleteMany ? onDeleteMany(ids) : ids.forEach(onDelete) : undefined} onRowDoubleClick={row => onOpenDetails ? onOpenDetails(String(row.id)) : editable ? onEdit(String(row.id)) : undefined} onCellValueChange={editable ? ({ row, column, value }) => onInlineEdit(String(row.id), column.field, value) : undefined} onImport={editable ? imported => onImportRows(imported.map(row => ({ id: uid('import'), ...Object.fromEntries(fields.map(field => [field, row[field] ?? row[configColumns.find(column => column.field === field)?.headerName ?? field] ?? ''])) }))) : undefined} renderers={createBsListCellRenderers<BsEnterpriseGridRow>({ onOpenRecord: onOpenDetails, recordClassName: () => 'cell-link plain-cell-link' })} rowActions={capabilities.exportable ? [{ id: 'export-original', label: 'Export original CSV', onClick: () => onExport() }] : []}/>;
}
