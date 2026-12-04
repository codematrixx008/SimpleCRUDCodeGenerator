import { parseEmployeeEnvironment } from './envConfig';

/** The single Vite-env read point; other modules consume these typed values. */
export const employeeEnvironment = parseEmployeeEnvironment(import.meta.env);

/** Shared API endpoint; retain the existing environment variable for compatibility. */
export const applicationApiUrl = employeeEnvironment.employeeGridApiUrl;
