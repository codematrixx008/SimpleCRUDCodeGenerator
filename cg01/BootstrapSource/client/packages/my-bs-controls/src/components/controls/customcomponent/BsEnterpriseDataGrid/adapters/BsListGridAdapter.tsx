import { useCallback, type ReactNode, type RefObject } from 'react';
import { BsModuleListPage } from '../../../../../page-framework/entity/BsModuleListPage';
import { BsBaseDataGrid } from '../core/BsBaseDataGrid';
import { bsInitialGridState, type BsEnterpriseColumnInput, type BsEnterpriseGridRow, type BsEnterpriseGridState, type BsEnterpriseGridConfig, type BsEnterpriseGridApi, type BsBaseDataGridProps } from '../core/types';

export interface BsListGridAdapterProps<T extends BsEnterpriseGridRow> extends Omit<BsBaseDataGridProps<T>, 'config' | 'defaultState'> {
  gridRef?: RefObject<BsEnterpriseGridApi<T>>;
  gridState?: BsEnterpriseGridState | null;
  config?: BsEnterpriseGridConfig;
  containerClassName?: string;
  fillViewport?: boolean;
  toolbar?: ReactNode;
  columns: BsEnterpriseColumnInput<T>[];
}
/** EDG adapter only: the library owns shared List state/viewport; EDG owns query/selection. */
export function BsListGridAdapter<T extends BsEnterpriseGridRow>({ gridRef, gridState, config, containerClassName = 'directory-card', fillViewport = true, toolbar, ...grid }: BsListGridAdapterProps<T>) {
  const initialize = useCallback((saved?: BsEnterpriseGridState) => bsInitialGridState(grid.columns, config, saved), [grid.columns, config]);
  return <BsModuleListPage<BsEnterpriseGridState> className={containerClassName} fillViewport={fillViewport} toolbar={toolbar}
    binding={{ initialize, savedState: gridState, state: grid.state, onChange: grid.onStateChange }}
    renderGrid={({ height, state, defaultState, onStateChange }) => <BsBaseDataGrid<T> {...grid} ref={gridRef}
      state={state} defaultState={defaultState} onStateChange={onStateChange}
      config={height === undefined ? config : { ...config, height }} />} />;
}
