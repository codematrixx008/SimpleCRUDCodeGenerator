import { BS_INTERNAL_AUTO_COMPLETE } from '../../basecontrol/BsCommon/BsAutoComplete';
import React from "react";
import type { Column, FilterEntry, DbDataType } from "./types";
import BsCompactSelect from "./BsCompactSelect";
import { formatCondition } from "./BsGridUtils";
type FilterDropdownProps = {
    column: Column;
    value?: FilterEntry;
    onChange: (entry: FilterEntry) => void; // updates draft only
    onApply: () => void; // apply current draft to grid
    onClear: () => void; // clear both draft + applied
};
export const FilterDropdown: React.FC<FilterDropdownProps> = ({ column, value, onChange, onApply, onClear, }) => {
    const rawType = String(((column as any).DbDateType as DbDataType) ??
        ((column as any).DataType as DbDataType) ??
        "Varchar").toLowerCase();
    const componentType = String((column as any).ComponentType ?? "").toLowerCase();
    const type: DbDataType = rawType === "date"
        ? "Date"
        : rawType === "datetime" || rawType === "datetime2"
            ? "datetime"
            : rawType === "bit" || rawType === "bool" || rawType === "boolean"
                ? "Bit"
                : rawType === "int" || rawType === "bigint" || rawType === "decimal" || rawType === "numeric" || componentType === "currencytextbox" || componentType === "number"
                    ? "Int"
                    : "Varchar";
    const set = (k: keyof FilterEntry, v: any) => onChange({
        ...(value ?? {
            filterType: ""
        }), // default
        [k]: v
    });
    const defaultOptions = type === "Varchar"
        ? [
            "contain",
            "doesnotcontain",
            "startwith",
            "endwith",
            "isempty",
            "isnotempty"
        ] : type === "Int"
        ? [
            "equal",
            "notequal",
            "greaterthan",
            "greaterthanequal",
            "lessthan",
            "lessthanequal",
            "between",
            "isempty",
            "isnotempty"
        ] : type === "Date" || type === "datetime"
        ? [
            "isafter",
            "isonorafter",
            "isbefore",
            "isonorbefore",
            "between",
            "isempty",
            "isnotempty"
        ] : type === "Bit"
        ? [
            "is", "isnot"
        ] : [
        "contain"
    ];
    const options = Array.isArray((column as any).filterOperators) && (column as any).filterOperators.length
        ? (column as any).filterOperators as string[]
        : defaultOptions;
    const cond = value?.condition ?? "";
    const setValuePrimitive = (v: string) => set("value", v);
    const setValueObject = (patch: Record<string, any>) => set("value", {
        ...((value?.value as any) ?? {}), ...patch
    });
    return (<div style={{
            background: "var(--u-surface, #fff)",
            padding: "6px",
            width: "230",
            borderRadius: "4px",
            boxShadow: "0 1px 4px rgba(0,0,0,0.12)",
            fontSize: "11px",
            border: "1px solid var(--u-border, #dcdcdc)",
            zIndex: 9999
        }}>
      {/* Condition */}
      <label style={{
            display: "block",
            fontWeight: 500,
            marginBottom: "2px"
        }}>
        Condition
      </label>

      <BsCompactSelect value={cond}
    // onChange={(newCond) => {
    //   set("condition", newCond);
    //   if (["isempty", "isnotempty"].includes(newCond))
    //     set("value", "");
    // }}
    onChange={(newCond) => {
            onChange({
                ...(value ?? {
                    filterType: ""
                }),
                condition: newCond,
                value: [
                    "isempty", "isnotempty"
                ].includes(newCond)
                    ? ""
                    : value?.value ?? ""
            });
        }} options={options.map((o) => ({
            value: o,
            label: formatCondition(o)
        }))} placeholder="Select Filter" width={150}/>

      {/* Value field */}
      {![
            "isempty", "isnotempty"
        ].includes(cond) && (<>
          <label style={{
                display: "block",
                fontWeight: 500,
                marginBottom: "2px",
                marginTop: "4px"
            }}>
            Value
          </label>

          {type === "Int" && cond === "between" ? (<div style={{
                display: "flex", gap: "3px", width: "100%"
            }}>
              <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" placeholder="Min" value={
                  (value?.value as any)?.min ?? ""}
                  onChange={(e) => setValueObject({
                min: e.target.value
            })} style={{
                    flex: 1,
                    padding: "3px",
                    borderRadius: "3px",
                    border: "1px solid #bbb",
                    fontSize: "11px"
                }}/>
              <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" placeholder="Max" value={
                  (value?.value as any)?.max ?? ""}
                  onChange={(e) => setValueObject({
                max: e.target.value
            })} style={{
                    flex: 1,
                    padding: "3px",
                    borderRadius: "3px",
                    border: "1px solid #bbb",
                    fontSize: "11px"
                }}/>
            </div>) : (type === "Date" || type === "datetime") && cond === "between" ? (<div style={{
                display: "flex", gap: "3px"
            }}>
              <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="date" value={(value?.value as any)?.startDate ?? ""} onChange={(e) => setValueObject({
                startDate: e.target.value
            })} style={{
                    flex: 1,
                    padding: "3px",
                    borderRadius: "3px",
                    border: "1px solid #bbb",
                    fontSize: "11px"
                }}/>
              <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="date" value={(value?.value as any)?.endDate ?? ""} onChange={(e) => setValueObject({
                endDate: e.target.value
            })} style={{
                    flex: 1,
                    padding: "3px",
                    borderRadius: "3px",
                    border: "1px solid #bbb",
                    fontSize: "11px"
                }}/>
            </div>) : type === "Bit" ? (<select autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={
                String(value?.value ?? "")} onChange={
                (e) => setValuePrimitive(e.target.value)}
                style={{
                    width: "100%",
                    padding: "3px",
                    borderRadius: "3px",
                    border: "1px solid #bbb",
                    fontSize: "11px"
                }}>
              <option value="">(choose)</option>
              <option value="true">True</option>
              <option value="false">False</option>
            </select>) : (<input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type={type === "Int"
                    ? "number"
                    : type === "Date" || type === "datetime"
                        ? "date"
                        : "text"} placeholder="Value" value={typeof value?.value === "string" ||
                    typeof value?.value === "number"
                    ? String(value.value)
                    : ""} onChange={(e) => setValuePrimitive(e.target.value)} style={{
                    width: "100%",
                    padding: "3px",
                    borderRadius: "3px",
                    border: "1px solid #bbb",
                    fontSize: "11px",
                    marginBottom: "4px"
                }}/>)}
        </>)}

      {/* Buttons */}
      <div style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: "4px",
            marginTop: "6px"
        }}>
        <button type="button" onClick={onClear} style={{
            padding: "2px 6px",
            background: "var(--u-surface-subtle, #f3f4f6)",
            border: "1px solid #ccc",
            borderRadius: "3px",
            fontSize: "11px",
            cursor: "pointer"
        }}>
          Clear
        </button>

        <button type="button" onClick={onApply} style={{
            padding: "2px 8px",
            background: "var(--u-action-bg, #4f46e5)",
            color: "white",
            border: "none",
            borderRadius: "3px",
            fontSize: "11px",
            cursor: "pointer"
        }}>
          Apply
        </button>
      </div>
    </div>);
};
/*

No it didn't worked also it broke multiple things
1. extra space got right to header checkbox, that shift some how the space to right
2. sorting get triggered when clicking the heder cell right column resizer.
3. filter popup is not visible on click of icon

*/
