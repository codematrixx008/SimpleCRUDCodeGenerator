import { SchemaColumnDef } from "../customcomponent/BsTanDataGrid/types";
const norm = (v: any) => String(v ?? "").trim().toLowerCase();
export const isDateOnlyCol = (c?: SchemaColumnDef) => norm(c?.DataType) === "date" || norm(c?.ComponentType) === "datepicker";
export const isDateTimeCol = (c?: SchemaColumnDef) => norm(c?.DataType) === "datetime" || norm(c?.ComponentType) === "datetimepicker";
export const isBitCol = (c?: SchemaColumnDef) => norm(c?.DataType) === "bit" || norm(c?.ComponentType) === "checkbox";
export const isIntCol = (c?: SchemaColumnDef) => norm(c?.DataType) === "int" || norm(c?.ComponentType) === "number";
export const isDecimalCol = (c?: SchemaColumnDef) => norm(c?.DataType) === "decimal" || norm(c?.ComponentType) === "currencytextbox";
export const isCurrencyCol = (c?: SchemaColumnDef) => norm(c?.ComponentType) === "currencytextbox";
