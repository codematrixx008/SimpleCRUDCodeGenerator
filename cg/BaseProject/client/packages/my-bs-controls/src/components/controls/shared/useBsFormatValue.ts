import * as React from "react";
import { SchemaColumnDef } from "../customcomponent/BsTanDataGrid/types";
import { FormatConfig } from "../type/types";
import { ConfigContext } from "./ConfigContext";
import { formatTemporalValue, resolveTemporalFormat, temporalDisplay, type TemporalKind, type ValueFormat } from './temporalFormatting';
import { formatCellValue } from "./valueFormatters";
const DEFAULT_FORMAT_CONFIG: FormatConfig = {
    dateTimeFormat: "dd/MM/yyyy HH:mm",
    dateFormat: "dd/MM/yyyy",
    currencySymbol: "₹",
    locale: "en-IN",
    currency: "INR"
};
export function useBsFormatValue() {
    const cfgCtx = React.useContext(ConfigContext);
    const formatConfig: FormatConfig = cfgCtx?.formatConfig ?? DEFAULT_FORMAT_CONFIG;
    /**
     * Format any raw value using the same schema-driven rules
     * you use in GridCellInner.
     */
    const formatValue = React.useCallback((raw: any,
        col?: SchemaColumnDef) => formatCellValue(col,
        raw, formatConfig), [
        formatConfig
    ]);
    const formatTemporal = React.useCallback(
        (kind: TemporalKind, raw: unknown, locale?: string, override?: ValueFormat,
            valueKind: 'instant' | 'localDateTime' = 'instant', includePrecision = false) =>
            (override || formatConfig.temporalFormats?.timeZone || includePrecision)
                ? temporalDisplay(kind, raw, resolveTemporalFormat(formatConfig.temporalFormats, override), valueKind, includePrecision)
                : formatTemporalValue(kind, raw, formatConfig.temporalFormats, locale),
        [formatConfig],
    );
    return {
        formatConfig,
        formatValue,
        formatTemporal
    };
}
