// BsGrid.tsx
import { consoleWarn } from "../../../../utils/console";
import { BsInfiniteDataGrid } from "./BsInfiniteDataGrid";
import { BsLocalPagedDataGrid } from "./BsLocalPagedDataGrid";
import { BsPagedDataGrid } from "./BsPagedDataGrid";
import { BsTanDataGridProps } from "./types";
/**
 * Unified entry component:
 *  - mode="local"    => BsPagedDataGrid
 *  - mode="paged"    => BsPagedDataGrid
 *  - mode="infinite" => BsInfiniteDataGrid (virtual + infinite scroll)
 */
export function BsTanDataGrid<T>(props: BsTanDataGridProps<T>) {
    const { mode = "paged", dataSource, ...rest } = props;
    // 1) If dataSource is an array => local paged grid
    if (Array.isArray(dataSource)) {
        return (<BsLocalPagedDataGrid<T> data={dataSource} {...rest}/>);
    }
    // 2) dataSource is a DataSource<T> => pick engine by mode
    if (!dataSource || typeof dataSource.load !== "function") {
        consoleWarn("[BsTanDataGrid] dataSource must be a DataSource<T> (with load()) or an array of rows.");
        return null;
    }
    if (mode === "infinite") {
        return (<BsInfiniteDataGrid<T> dataSource={dataSource} {...rest}/>);
    }
    // default: paged (server)
    return (<BsPagedDataGrid<T> dataSource={dataSource} {...rest}/>);
}
