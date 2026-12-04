/** Group and choice identity are numeric; value mode remains independently configured. */
export interface AppChoiceEntity {
  id: number;
  groupId: number;
  groupKey: string;
  choiceCode: string;
  labels?: Record<string, string> | null;
  choiceName: string;
  notes: string | null;
  isActive: boolean;
  isDeleted: boolean;
  createdDate?: string;
  modifiedDT?: string | null;
}

export interface AppChoiceWrite {
  groupId?: number;
  choiceCode: string;
  choiceName: string;
  notes: string | null;
  isActive: boolean;
}

export type ChoiceValueMode = 'name' | 'id' | 'code';

export interface AppChoiceOption {
  id: number;
  value: string | number;
  label: string;
  disabled: boolean;
}

export interface ChoiceOptionsResponse {
  groupId: number;
  items: AppChoiceOption[];
}

export interface ChoiceUsage {
  status: 'used' | 'unused' | 'unknown';
  complete: boolean;
}
