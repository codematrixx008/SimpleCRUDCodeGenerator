import React, { createContext, useMemo, useState } from "react";
import { FormatConfig } from "../type/types";
type ConfigContextValue = {
    formatConfig: FormatConfig;
    setFormatConfig: React.Dispatch<React.SetStateAction<FormatConfig>>;
};
export const ConfigContext = createContext<ConfigContextValue | null>(null);
type ConfigProviderProps = {
    children: React.ReactNode;
    /** Initial global formatting config (optional override) */
    initialFormatConfig?: Partial<FormatConfig>;
    /** Optional reactive display choices, owned by the host application. */
    temporalFormats?: FormatConfig['temporalFormats'];
    numericAlignment?: FormatConfig['numericAlignment'];
};
const DEFAULT_FORMAT_CONFIG: FormatConfig = {
    dateTimeFormat: "MM/dd/yyyy HH:mm",
    dateFormat: "MM/dd/yyyy",
    currencySymbol: "₹",
    locale: "en-IN",
    currency: "INR"
};
export const BsConfigProvider = ({ children, initialFormatConfig, temporalFormats, numericAlignment }: ConfigProviderProps) => {
    const [formatConfig, setFormatConfig] = useState<FormatConfig>(() => ({
        ...DEFAULT_FORMAT_CONFIG,
        ...initialFormatConfig
    }));
    const value = useMemo(() => ({
        formatConfig: {
            ...formatConfig,
            ...(temporalFormats && { temporalFormats }),
            ...(numericAlignment && { numericAlignment }),
        },
        setFormatConfig
    }), [
        formatConfig, temporalFormats, numericAlignment
    ]);
    return (<ConfigContext.Provider value={value}>
      {children}
    </ConfigContext.Provider>);
};
