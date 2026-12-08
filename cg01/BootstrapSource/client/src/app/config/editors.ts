import { configureLegacyEditorSchemas } from '../../framework/moduleIntegration/editors/legacyEditorSchemas';
/** No embedded Phone/Email/Address editor modules are installed in the lean app. */
export function configureAppEditors() { configureLegacyEditorSchemas({}); }
