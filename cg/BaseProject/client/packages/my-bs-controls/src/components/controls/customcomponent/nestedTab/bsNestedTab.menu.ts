import { UITopButtonItem } from "./topButtonsBar/topButtonBar.types";
export type MenuRow = {
    ID: number;
    Icon: string; // optional string like "FaPlus"
    MenuName: string; // use as label
    StrCode: string;
    Order: number;
};
/** Parse "1-1,2-1,3-0" => Map<ID, enabled> */
export function parseMenuCsv(csv: string | null | undefined): Map<number, boolean> {
    const map = new Map<number, boolean>();
    if (!csv)
        return map;
    for (const t of csv.split(",").map(s => s.trim()).filter(Boolean)) {
        const [idStr, flagStr] = t.split("-").map(s => s.trim());
        const id = Number(idStr);
        const enabled = flagStr === undefined ? true : flagStr === "1";
        if (Number.isFinite(id))
            map.set(id, enabled);
    }
    return map;
}
/** Build ordered buttons using MENU_DEFINITIONS.Order; unknown IDs are ignored. */
export function buildButtonsFromMenuMap(allMenus: MenuRow[], availability: Map<number, boolean>): UITopButtonItem[] {
    const include = allMenus.filter(m => availability.has(m.ID));
    include.sort((a, b) => a.Order - b.Order || a.ID - b.ID);
    return include.map<UITopButtonItem>((m) => {
        const isEnabled = availability.get(m.ID) === true;
        return {
            key: String(m.ID),
            label: m.MenuName,
            disabled: !isEnabled,
            icon: m.Icon,
            order: m.Order,
            tooltip: m.StrCode
        };
    });
}
