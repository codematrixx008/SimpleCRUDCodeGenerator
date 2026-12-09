import './portable.css';
/** My BS Controls: portable React UI components. */
export * from "./components/controls/basecontrol";
export * from "./components/controls/basecontrol/BsCommon/BsAutoComplete";
export * from "./components/controls/basecontrol/BsCommon/BsKeyboard";
export { BsDataGrid } from './components/controls/customcomponent/BsEnterpriseDataGrid/BsDataGrid';
export type { BsDataGridMode, BsDataGridProps } from './components/controls/customcomponent/BsEnterpriseDataGrid/BsDataGrid';
export { BsTanDataGrid } from "./components/controls/customcomponent/BsTanDataGrid/BsTanDataGrid";
export { BsPagedDataGrid } from "./components/controls/customcomponent/BsTanDataGrid/BsPagedDataGrid";
export { BsLocalPagedDataGrid } from "./components/controls/customcomponent/BsTanDataGrid/BsLocalPagedDataGrid";
export { BsInfiniteDataGrid } from "./components/controls/customcomponent/BsTanDataGrid/BsInfiniteDataGrid";
export { BsGridQueryProvider } from "./components/controls/customcomponent/BsTanDataGrid/BsGridQueryProvider";
export type {
  BsTanDataGridProps,
  BsTanDataGridMode,
  BsColumnDef,
  SchemaColumnDef,
  DataSource,
  DataSourceLoadOptions,
  DataSourceResult,
  SortExpr,
  FilterExpr,
  FilterEntry,
  FiltersMap,
  RowKey,
  RowContextActionArgs,
  RowDoubleClickArgs,
  RowContextMenuItem,
} from "./components/controls/customcomponent/BsTanDataGrid/types";
export { mapSchemaToBsColumns } from "./components/controls/customcomponent/BsTanDataGrid/schemaMapping";
export { BsPageGrid } from "./components/controls/customcomponent/BsPageGrid/BsPageGrid";
export type { BsGridViewState, BsPageGridProps } from "./components/controls/customcomponent/BsPageGrid/BsPageGrid";
export { default as BsDialogBox } from "./components/controls/customcomponent/dialogueBox/CommonDialogBox/BsDialogBox";
export { default as BsNestedTab } from "./components/controls/customcomponent/nestedTab/BsNestedTab";
export { BsConfigProvider } from "./components/controls/shared/ConfigContext";
export { useBsFormatValue } from "./components/controls/shared/useBsFormatValue";
export { BsFieldWrapper } from "./components/controls/basecontrol/BsCommon/BsFieldWrapper";
export { formatTemporalValue, readTemporalKind } from "./components/controls/shared/temporalFormatting";
export type { TemporalKind, TemporalFormats, DateFormatPreference, TimeFormatPreference, ValueFormat, ValueKind, NumericAlignment } from "./components/controls/shared/temporalFormatting";

/** Source-driven dropdowns: option resolution does not render the form. */
export * from "./dropdown";

/** Independent numeric/ID-based nested navigation and overflow primitives. */
export * from "./navigation";

/** Shared sections and field scopes. */
export * from './components/controls/customcomponent/BsSections';
export * from './components/controls/basecontrol/BsFieldScope';

/** Portable Page Framework: module registration, page lifecycle, shell and details. */
export * from './page-framework';

/** Portable, typed validation rules. Domain-specific constraints stay in modules. */
export * from './validation';

export * from './components/controls/customcomponent/BsToast/BsToastMessage';
export * from './components/controls/customcomponent/BsToast/useBsMessageToast';
export * from './forms/dateOnly';
export * from './components/controls/basecontrol/BsFieldScope/useBsShowValidationMessages';

export * from './components/controls/customcomponent/BsChoiceManager/BsChoiceManagerDialog';
export * from './components/controls/customcomponent/BsFormSettings/BsFormSettingsButton';
export * from './components/controls/customcomponent/BsEntityEditor/BsEntityEditorDialog';

export * from './validation/react';

/** Declarative form metadata and pure projection into the existing Bs rules. */
export type { SchemaFormDef, SchemaFormControlType, SchemaFormFieldInput, BsSchemaOption } from './forms/SchemaFormDef';
export { schemaToFieldDefinitions } from './forms/schemaToFieldDefinitions';

export type * from './components/controls/customcomponent/BsRecordPreview/types';

export * from './components/controls/customcomponent/BsRecordPreview';
export * from './components/controls/customcomponent/BsAnchoredPopover';

export * from './components/controls/basecontrol/BsTabControl';

export { BsMessagesProvider, useBsMessages, type BsTranslate } from './localization/BsMessagesProvider';

export { useBsRetainedDraftStore } from './page-framework/runtime/BsPageRuntime';
