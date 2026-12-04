export interface EmployeeEnvironment {
  recordPreviewHoverEnabled: boolean;
  recordPreviewPrefetchMode: 'off' | 'intent' | 'visible-limited';
  /** .NET API for SQL GridId operations. */
  employeeGridApiUrl: string;
  scopeKey: string;
  recordNavigation: boolean;
}

/** Pure parser makes ENV semantics testable without Vite or a running backend. */
export function parseEmployeeEnvironment(values: Record<string, unknown>): EmployeeEnvironment {
  const text = (name: string, fallback: string): string => {
    const value = values[name];
    return value === undefined || value === null ? fallback : String(value).trim();
  };
  const apiUrl = (name: string, fallback: string): string => {
    const value = text(name, fallback).replace(/\/+$/, '');
    if (!value || !(value.startsWith('/') || /^https?:\/\/[^\s/]+/i.test(value))) {
      throw Error(`Invalid ${name}; expected an HTTP(S) URL or a /relative API path`);
    }
    return value;
  };
  const navigation = text('VITE_APP_RECORD_NAVIGATION', 'false');
  if (navigation !== 'true' && navigation !== 'false') {
    throw Error('VITE_APP_RECORD_NAVIGATION must be true or false');
  }
  const scopeKey = text('VITE_APP_SCOPE_KEY', 'demo');
  if (!scopeKey) throw Error('VITE_APP_SCOPE_KEY cannot be empty');
  const hover = text('VITE_RECORD_PREVIEW_HOVER_ENABLED', 'false');
  if (hover !== 'true' && hover !== 'false') throw Error('VITE_RECORD_PREVIEW_HOVER_ENABLED must be true or false');
  const prefetch = text('VITE_RECORD_PREVIEW_PREFETCH_MODE', 'off');
  if (!['off','intent','visible-limited'].includes(prefetch)) throw Error('Invalid VITE_RECORD_PREVIEW_PREFETCH_MODE');
  const employeeGridApiUrl = apiUrl('VITE_EMPLOYEE_GRID_API_URL', '/api');
  return {
    employeeGridApiUrl,
    recordPreviewHoverEnabled: hover === 'true',
    recordPreviewPrefetchMode: prefetch as EmployeeEnvironment['recordPreviewPrefetchMode'],
    scopeKey,
    recordNavigation: navigation === 'true',
  };
}
