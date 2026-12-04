/** GroupKey is immutable and independent of the SQL Id and editable GroupName. */
export interface AppChoiceGroupEntity {
  id: number;
  groupKey: string;
  groupName: string;
  notes: string | null;
  isActive: boolean;
  isDeleted: boolean;
  createdDate?: string;
  modifiedDT?: string | null;
}

export interface AppChoiceGroupWrite {
  groupKey: string;
  groupName: string;
  notes: string | null;
  isActive: boolean;
}
