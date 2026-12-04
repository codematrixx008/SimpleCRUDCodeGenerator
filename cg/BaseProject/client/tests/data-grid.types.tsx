import { createRef } from 'react';
import { BsDataGrid, BsTanDataGrid, type BsDataGridProps } from 'my-bs-controls';
import {
  BsDataGrid as BsEnterpriseGrid,
  type BsEnterpriseGridApi,
  type BsEnterpriseGridDataSource,
} from 'my-bs-controls/enterprise-grid';

type EmployeeRow = { id: number; name: string };
const columns = [{ id: 'name', field: 'name', headerName: 'Name' }];
const rows: EmployeeRow[] = [{ id: 1, name: 'Fixture' }];
const dataSource: BsEnterpriseGridDataSource<EmployeeRow> = {
  loadPage: async () => ({ rows, totalCount: rows.length }),
};

export const localList = (
  <BsDataGrid mode="list" columns={columns} rows={rows} config={{ mode: 'client-pagination' }}
    gridRef={createRef<BsEnterpriseGridApi<EmployeeRow>>()}
    onRowClick={row => row.name.toUpperCase()} />
);
export const remoteList = (
  <BsEnterpriseGrid mode="list" columns={columns} dataSource={dataSource} config={{ mode: 'server-infinite' }} />
);
export const gridById: BsDataGridProps = {
  mode: 'gridId',
  gridId: 1010,
  config: { mode: 'server-pagination' },
  contextIds: { employee: 1 },
};
export const legacyLocal = <BsTanDataGrid dataSource={rows} columns={[]} />;

// @ts-expect-error A source discriminator is required.
export const missingMode = <BsDataGrid columns={columns} rows={rows} />;
// @ts-expect-error GridId mode requires a GridId.
export const missingGridId = <BsDataGrid mode="gridId" />;
// @ts-expect-error Columns must come from metadata in GridId mode.
export const gridIdWithColumns = <BsDataGrid mode="gridId" gridId={1010} columns={columns} />;
// @ts-expect-error The GridId adapter owns its remote source.
export const gridIdWithSource = <BsDataGrid mode="gridId" gridId={1010} dataSource={dataSource} />;
// @ts-expect-error Caller-owned lists require columns.
export const missingColumns = <BsDataGrid mode="list" rows={rows} />;
// @ts-expect-error A caller-owned list cannot also specify a GridId.
export const listWithGridId = <BsDataGrid mode="list" columns={columns} gridId={1010} />;
// @ts-expect-error Pagination modes are specified inside config.
export const conflictingMode = <BsDataGrid mode="server-pagination" columns={columns} />;
