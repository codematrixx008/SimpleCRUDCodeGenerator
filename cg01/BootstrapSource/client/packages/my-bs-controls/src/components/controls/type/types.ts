import type { NumericAlignment, TemporalFormats } from '../shared/temporalFormatting';
export type Option = {
    id: string;
    name: string;
};
export type Draft = Partial<Option> & {
    name: string;
};
export type LoadFn = () => Promise<Option[]>;
export type SaveFn = (draft: Draft) => Promise<Option>;
export type UpdateFn = (id: string, draft: Draft) => Promise<Option>;
export type Size = "sm" | "md" | "lg";
export type Placement = "top" | "bottom" | "left" | "right";
export type Align = "start" | "center" | "end";
export type SetStateValueOrUpdater<S> = S | ((prev: S) => S);
export type CommonProps = {
    className?: string;
    style?: React.CSSProperties;
    "data-testid"?: string;
};
export type FormatConfig = {
    dateTimeFormat: string;
    dateFormat: string;
    temporalFormats?: TemporalFormats;
    numericAlignment?: NumericAlignment;
    currencySymbol?: string;
    locale?: string;
    currency?: "INR" | "USD" | "EUR" | string;
};
export type CrudFeedbackArgs = {
    showBusyOverlay?: boolean;
    slowThresholdMs?: number;
    messages?: {
        saving?: string;
        updating?: string;
        deleting?: string;
        slow?: string;
    };
};
