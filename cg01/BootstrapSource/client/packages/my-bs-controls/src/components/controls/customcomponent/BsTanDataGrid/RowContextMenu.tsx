// BsInfiniteDataGrid/RowContextMenu.tsx
import * as React from "react";
import type { RowContextMenuItem } from "./types";
export interface RowContextMenuProps<T> {
    x: number;
    y: number;
    items: RowContextMenuItem<T>[];
    onItemClick: (item: RowContextMenuItem<T>) => void;
}
export function RowContextMenu<T>({ x, y, items, onItemClick, }: RowContextMenuProps<T>) {
    const [pos, setPos] = React.useState({
        top: y, left: x
    });
    React.useEffect(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const width = 220;
        const height = 260;
        let left = x;
        let top = y;
        if (left + width > vw)
            left = vw - width - 8;
        if (top + height > vh)
            top = vh - height - 8;
        if (left < 4)
            left = 4;
        if (top < 4)
            top = 4;
        setPos({
            left, top
        });
    }, [
        x, y
    ]);
    if (!items || items.length === 0)
        return null;
    const renderItems = (list: RowContextMenuItem<T>[]) => list.map((item) => {
        if (item.divider) {
            return (<div key={item.id} style={{
                    borderTop: "1px solid #e5e7eb",
                    margin: "4px 0"
                }}/>);
        }
        const hasChildren = item.children?.length;
        const disabled = item.disabled === true;
        return (<div key={item.id} onClick={(e) => {
                e.stopPropagation();
                if (!disabled && !hasChildren)
                    onItemClick(item);
            }} style={{
                padding: "6px 12px",
                cursor: disabled ? "not-allowed" : "pointer",
                fontSize: 13,
                color: item.danger ? "#b91c1c" : "#111",
                opacity: disabled ? 0.5 : 1,
                display: "flex",
                justifyContent: "space-between"
            }}>
          <span>{item.label}</span>
          {hasChildren && <span style={{
            fontSize: 11
        }}>▶</span>}
        </div>);
    });
    return (<div style={{
        position: "fixed", zIndex: 9999, ...pos
    }} onClick={(e) => e.stopPropagation()}>
      <div style={{
            minWidth: 200,
            maxWidth: 260,
            maxHeight: 260,
            overflowY: "auto",
            background: "var(--u-surface, #fff)",
            border: "1px solid #ccc",
            borderRadius: 6,
            padding: 4,
            boxShadow: "0 8px 20px rgba(0,0,0,0.15)"
        }}>
        {renderItems(items)}
      </div>
    </div>);
}
