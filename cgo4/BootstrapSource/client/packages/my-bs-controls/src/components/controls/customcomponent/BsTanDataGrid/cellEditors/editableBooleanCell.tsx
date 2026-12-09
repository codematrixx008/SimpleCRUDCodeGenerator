import { BS_INTERNAL_AUTO_COMPLETE } from '../../../basecontrol/BsCommon/BsAutoComplete';
import * as React from "react";
import { CellRenderer } from "../types";
type EditingCell = {
    rowId: number | string;
    columnKey: string;
};
type CreateEditableCellOptions<T extends {
    id: number | string;
}> = {
    editingCell: EditingCell | null;
    setEditingCell: React.Dispatch<React.SetStateAction<EditingCell | null>>;
    // ✅ for hardcoded / generated data
    editedRows: Record<string | number, Partial<T>>;
    setEditedRows: React.Dispatch<React.SetStateAction<Record<string | number, Partial<T>>>>;
    // optional backend update
    onUpdate?: (row: T, field: keyof T, value: any) => Promise<void>;
};
export function createEditableCell<T extends {
    id: number | string;
}>(options: CreateEditableCellOptions<T>): CellRenderer<T> {
    return ({ row, columnKey, value }) => {
        const isEditing = options.editingCell?.rowId === row.id &&
            options.editingCell?.columnKey === columnKey;
        // 🔥 SOURCE OF TRUTH
        const displayValue = options.editedRows[row.id]?.[columnKey as keyof T] ?? value;
        /* =========================================================
           ✅ CHECKBOX SUPPORT (Bit / boolean fields)
           ========================================================= */
        if (typeof displayValue === "boolean") {
            return (<input type="checkbox" checked={Boolean(displayValue)} onChange={async (e) => {
                    const next = e.target.checked;
                    // update local override
                    options.setEditedRows((prev) => ({
                        ...prev,
                        [row.id]: {
                            ...prev[row.id],
                            [columnKey]: next
                        }
                    }));
                    // optional backend update
                    if (options.onUpdate) {
                        await options.onUpdate(row, columnKey as keyof T, next);
                    }
                }}/>);
        }
        /* =========================================================
           ✅ TEXT / DATE / NUMBER INLINE EDITING (existing logic)
           ========================================================= */
        const [localValue, setLocalValue] = React.useState(displayValue);
        // keep input in sync
        React.useEffect(() => {
            setLocalValue(displayValue);
        }, [
            displayValue
        ]);
        if (!isEditing) {
            return (<div onDoubleClick={() => options.setEditingCell({
                    rowId: row.id,
                    columnKey
                })}>
          {displayValue as any}
        </div>);
        }
        const commit = async () => {
            // 1️⃣ update local override
            options.setEditedRows((prev) => ({
                ...prev,
                [row.id]: {
                    ...prev[row.id],
                    [columnKey]: localValue
                }
            }));
            // 2️⃣ optional backend update
            if (options.onUpdate) {
                await options.onUpdate(row, columnKey as keyof T, localValue);
            }
            options.setEditingCell(null);
        };
        return (<input autoComplete={BS_INTERNAL_AUTO_COMPLETE} autoFocus value={localValue ?? ""}
            onChange={(e) => setLocalValue(e.target.value)}
            onMouseDown={(e) => e.stopPropagation()}
            onBlur={commit} onKeyDown={(e) => {
                if (e.key === "Enter")
                    commit();
                if (e.key === "Escape") {
                    setLocalValue(displayValue);
                    options.setEditingCell(null);
                }
            }} style={{
            width: "100%"
        }}/>);
    };
}
