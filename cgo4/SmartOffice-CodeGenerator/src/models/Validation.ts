export type ParameterValue = string | number;

export interface ValidatorParameter {
  name: string;
  type: 'number' | 'string' | 'columnId';
  required: boolean;
}

export interface ValidatorDefinition {
  validationId: string;
  label: string;
  category: string;
  valueTypes: string[];
  execution: string;
  messageKey: string;
  parameters: ValidatorParameter[];
  requiresDataContext: boolean;
}

export interface ValidationCatalog {
  schemaVersion: string;
  validators: ValidatorDefinition[];
}

export interface ValidationRule {
  ValidationId: string;
  Enabled: boolean;
  Parameters: Record<string, ParameterValue>;
  MessageKey: string;
}
