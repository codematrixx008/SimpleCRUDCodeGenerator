export type UITopButtonAction = {
    key: string;
    parentKey: string;
    childId?: string | number | null;
    topButtonKey: string;
    label?: string;
    payload?: any;
};
export type UITopButtonItem = {
    key: string;
    label: string;
    disabled?: boolean;
    intent?: "primary" | "danger" | "ghost";
    hidden?: boolean;
    tooltip?: string;
    icon?: string;
    order?: number;
};
export type UITopButtonPatch = {
    label?: string;
    disabled?: boolean;
    intent?: "primary" | "danger" | "ghost";
    hidden?: boolean;
    tooltip?: string;
    icon?: string;
    order?: number;
};
