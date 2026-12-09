import { BsGridIdAdapter, type BsGridIdAdapterProps } from './byId/BsGridIdAdapter';
import { BsListGridAdapter, type BsListGridAdapterProps } from './adapters/BsListGridAdapter';
import type { BsEnterpriseGridRow } from './core/types';

export type BsDataGridMode = 'gridId' | 'list';

type GridIdModeProps = BsGridIdAdapterProps & {
  mode: 'gridId';
  columns?: never;
  dataSource?: never;
};

type ListModeProps<T extends BsEnterpriseGridRow> = BsListGridAdapterProps<T> & {
  mode: 'list';
  gridId?: never;
};

export type BsDataGridProps<T extends BsEnterpriseGridRow = BsEnterpriseGridRow> =
  | GridIdModeProps
  | ListModeProps<T>;

/** Choose how the grid gets its columns and rows. The adapters own their own lifecycle. */
export function BsDataGrid<T extends BsEnterpriseGridRow>(props: BsDataGridProps<T>) {
  if (props.mode === 'gridId') {
    const { mode, ...grid } = props;
    return <BsGridIdAdapter {...grid} />;
  }
  const { mode, ...grid } = props;
  return <BsListGridAdapter {...grid} />;
}
