import type { BsLookupAction, BsEntityLookupDefinition } from './types';
/** Target operation support and explicit field flags determine action availability. */
export function bsLookupActionAvailable(
  action: BsLookupAction, definition: BsEntityLookupDefinition | undefined,
  fieldEnabled: boolean,
): boolean {
  if (!fieldEnabled || !definition?.capabilities?.[action]) return false;
  return action === 'manage' ? !!(definition.onManage || definition.managePath) : !!definition.editor;
}
