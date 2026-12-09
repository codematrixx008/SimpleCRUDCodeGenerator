import type { DesignerLayoutMapping } from '../models/designer/DesignerLayoutContract';

interface ContainerGeometry {
  row: number;
  col: number;
  width: number;
}

/** Flatten legacy row containers into equivalent absolute section placements.
 * Only unambiguous geometry is converted; the caller confirms before persistence. */
export function legacySectionPlacements(
  rows: DesignerLayoutMapping[],
  children: (id: number) => DesignerLayoutMapping[],
  visitRow: (row: DesignerLayoutMapping) => void,
  canvasWidth: number,
): DesignerLayoutMapping[] {
  const result: DesignerLayoutMapping[] = [];
  const visited = new Set<number>();

  function walk(items: DesignerLayoutMapping[], container: ContainerGeometry): number {
    let nextRow = container.row;
    for (const item of items) {
      const row = item.RowNo == null ? nextRow : container.row + item.RowNo - 1;
      const col = container.col + (item.ColumnNo ?? 1) - 1;
      const width = item.ColSpan ?? container.width;
      const height = item.RowSpan ?? 1;
      if (row < container.row || col < container.col || width < 1 || height < 1 ||
          col + width > container.col + container.width) {
        throw new Error('Invalid legacy container geometry. The saved design was not changed.');
      }
      if (visited.has(item.LayoutID)) throw new Error('Duplicate or cyclic legacy container.');
      visited.add(item.LayoutID);
      if (item.LayoutType === 'Section') {
        result.push({ ...item, RowNo: row, ColumnNo: col, RowSpan: height, ColSpan: width });
        nextRow = Math.max(nextRow, row + height);
      } else if (item.LayoutType === 'Row') {
        visitRow(item);
        const descendantsEnd = walk(children(item.LayoutID), { row, col, width });
        nextRow = Math.max(nextRow, row + height, descendantsEnd);
      } else {
        throw new Error('Unsupported layout in legacy child tab.');
      }
    }
    return nextRow;
  }

  walk(rows, { row: 1, col: 1, width: canvasWidth });
  for (const [index, a] of result.entries()) {
    for (const b of result.slice(index + 1)) {
      if (a.RowNo! < b.RowNo! + b.RowSpan! && b.RowNo! < a.RowNo! + a.RowSpan! &&
          a.ColumnNo! < b.ColumnNo! + b.ColSpan! && b.ColumnNo! < a.ColumnNo! + a.ColSpan!) {
        throw new Error('Overlapping legacy sections require manual mapping. The saved design was not changed.');
      }
    }
  }
  return result;
}
