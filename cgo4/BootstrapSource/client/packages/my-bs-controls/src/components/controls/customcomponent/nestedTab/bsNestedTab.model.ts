export type NestedTabKey = string | number;
// Tree structure consumed by BsNestedTab
export type NestedTabNode = {
    key: NestedTabKey;
    name: string;
    text: string;
    disabled?: boolean;
    componentId?: string;
    kind?: 'list' | 'details' | 'custom';
    closable?: boolean;
    children?: NestedTabNode[];
};
// Master rows you already have
export type FlatTabRow = {
    Id: number;
    TabName: string;
    TabText: string;
    ComponentID: number | null;
};
// Row shape coming from your payload
export type RawTabListRow = {
    ParentTabID: number;
    ChildTabIDList: string; // "2,3"
};

export type ModuleTabsData = {
    ModuleId: number;
    TabList: RawTabListRow[];
    SelectedTabID: number;
    RecordID: number | null;
};
// Index we return from the hook
export type ParentChildIndex = {
    parentChild: Record<number, number[]>; // parent -> child[]
    parentByChild: Map<number, number>; // child -> parent
    getParentId: (childId?: number | null) => number | null;
};
/** child tab id -> component id (from master rows) */
export function mapChildToComponentId(rows: FlatTabRow[]): Map<number, number> {
    const m = new Map<number, number>();
    rows.forEach((r) => {
        if (r.ComponentID != null)
            m.set(r.Id, r.ComponentID);
    });
    return m;
}
/** Build parent->child[] and child->parent index from payload TabList rows */
export function buildParentChildIndex(tabList: RawTabListRow[]): ParentChildIndex {
    const parentChild: Record<number, number[]> = {};
    const parentByChild = new Map<number, number>();
    for (const row of tabList) {
        const pid = row.ParentTabID;
        const childIds = row.ChildTabIDList.split(",")
            .map((s) => Number(s.trim()))
            .filter((n) => !Number.isNaN(n));
        parentChild[pid] = childIds;
        childIds.forEach((cid) => parentByChild.set(cid, pid));
    }
    const getParentId = (childId?: number | null): number | null => {
        if (!childId)
            return null;
        return parentByChild.get(childId) ?? null;
    };
    return {
        parentChild, parentByChild, getParentId
    };
}
/** Build BsNestedTab-friendly model from master rows + parentChild index */
export function toNestedModel1(tabs: FlatTabRow[],
    parentChild: Record<number, number[]>, disabled: number[] = []): NestedTabNode[] {
    const byId = new Map<number, FlatTabRow>(tabs.map((t) => [
        t.Id, t
    ]));
    const isDis = (id: number) => disabled.includes(id);
    return Object.keys(parentChild)
        .map(Number)
        .map((pid) => {
        const p = byId.get(pid);
        if (!p)
            return null;
        const children: NestedTabNode[] = (parentChild[pid] ?? [])
            .map((cid) => {
            const c = byId.get(cid);
            if (!c)
                return null;
            return {
                key: c.Id,
                name: c.TabName,
                text: c.TabText,
                disabled: isDis(c.Id)
            };
        })
            .filter(Boolean) as NestedTabNode[];
        return {
            key: p.Id,
            name: p.TabName,
            text: p.TabText,
            disabled: isDis(p.Id),
            children
        } as NestedTabNode;
    })
        .filter(Boolean) as NestedTabNode[];
}
/** Build BsNestedTab-friendly model with correct backend ordering */
export function toNestedModel(tabs: FlatTabRow[], _parentChild: Record<number, number[]>, orderedTabList: {
    ParentTabID: number;
    ChildTabIDList: string;
}[], disabled: number[] = []): NestedTabNode[] {
    const byId = new Map<number, FlatTabRow>(tabs.map((t) => [
        t.Id, t
    ]));
    const isDis = (id: number) => disabled.includes(id);
    // ✔ Respect the exact backend parent ordering
    const parentOrder = orderedTabList.map((t) => t.ParentTabID);
    return parentOrder
        .map((pid) => {
        const parent = byId.get(pid);
        if (!parent)
            return null;
        // ✔ Respect backend child ordering
        const tabRow = orderedTabList.find((t) => t.ParentTabID === pid);
        const childIds = (tabRow?.ChildTabIDList ?? "")
            .split(",")
            .map((x) => Number(x.trim()))
            .filter((n) => !isNaN(n));
        const children = childIds
            .map((cid) => {
            const child = byId.get(cid);
            if (!child)
                return null;
            return {
                key: child.Id,
                name: child.TabName,
                text: child.TabText,
                disabled: isDis(child.Id)
            };
        })
            .filter(Boolean) as NestedTabNode[];
        return {
            key: parent.Id,
            name: parent.TabName,
            text: parent.TabText,
            disabled: isDis(parent.Id),
            children
        };
    })
        .filter(Boolean) as NestedTabNode[];
}
