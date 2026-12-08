import { readLegacyRuntimeConfig } from './legacyConfig';
import { employeeEnvironment } from './runtimeEnv';
import { DEFAULT_DATA_CONTEXT, type AppDataContext } from '../../framework/data/api/contracts';

/** The application host and its modules share the SQL API. */
export function readAppEnvironment(): AppDataContext {
  const runtime = (globalThis as typeof globalThis & { __APP_CONFIG__?: Partial<AppDataContext> }).__APP_CONFIG__
    ?? readLegacyRuntimeConfig();
  const configured: AppDataContext = {
    ...DEFAULT_DATA_CONTEXT,
    scopeKey: employeeEnvironment.scopeKey,
    recordNavigation: employeeEnvironment.recordNavigation,
    ...runtime,
    source: 'server',
    baseUrl: employeeEnvironment.employeeGridApiUrl,
  };
  if (!['client-pagination', 'client-infinite', 'server-pagination', 'server-infinite'].includes(configured.gridMode)) {
    throw Error('Invalid grid mode');
  }
  if (configured.gridMode.startsWith('client-')) configured.gridMode = 'server-pagination';
  return configured;
}
