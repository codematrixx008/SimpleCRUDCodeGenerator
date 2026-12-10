import type { ChildTabType, TopMenuButton, DesignPurpose, PresentationSettings, RootKind } from '../../types/model';

/** A negative ID is request-local. Only the server may assign a persistent ID. */
export interface DesignerLayoutIdentity {
  layoutId: number;
  entityId: number | null;
}

export type DesignerIdentityMap = Readonly<Record<string, DesignerLayoutIdentity>>;

export type DesignerLayoutType = RootKind | 'Tab' | 'Row' | 'Section' | 'Control' | 'CustomControl';

export interface DesignerLayoutMapping {
  ClientKey: string;
  LayoutID: number;
  LayoutType: DesignerLayoutType;
  ParentLayoutID: number | null;
  PageID: number | null;
  TabID: number | null;
  SectionID: number | null;
  ColumnID: number | null;
  PositionIndex: number | null;
  RowNo: number | null;
  ColumnNo: number | null;
  RowSpan: number | null;
  ColSpan: number | null;
}

export interface DesignerLayoutSettings {
  ComponentName?: string;
  Dependencies?: import('../../model/sectionDependencies').SectionDependency[];
  ContextBindings?: import('../../model/sectionContextBinding').SectionContextBinding[];
  OwningModulePageID?: number;
  AddEditDesignPageID?: number;
  RelatedGrid?: import('../../model/sectionGridBinding').SectionGridBinding;
  LayoutUnits?: number;
  DesignPurpose?: DesignPurpose;
  Presentation?: PresentationSettings;
  LastSaveRequestId?: string;
  LastSaveHash?: string;
  LastSaveStateHash?: string;
  LastSaveClientKey?: string;
  TabControl?: boolean;
  TableID?: number;
  Locked?: boolean;
  SectionColumns?: number;
  AutoHeight?: boolean;
  Label?: string;
  ChildTabType?: ChildTabType;
  ShowMenuBar?: boolean;
  GridReferenceOnly?: boolean;
  MenuButtons?: TopMenuButton[];
  PageList?: {
    tableId?: number;
    manual?: boolean;
    order?: string[];
    hidden?: string[];
  };
  CustomControl?: {
    name: string;
    table: string;
    field: string;
    dataType: string;
  };
}

export interface DesignerLayoutProperty {
  LayoutID: number;
  Settings: DesignerLayoutSettings;
}

/** Core projection; the save contract will add definitions, scope and revisions. */
export interface DesignerLayoutProjection {
  AppLayoutMappings: DesignerLayoutMapping[];
  AppLayoutProperties: DesignerLayoutProperty[];
}
