import { useBsControlDefaults } from '../BsCommon/BsControlConfig';
export function useBsShowValidationMessages(override?: boolean): boolean {
  const defaults = useBsControlDefaults();
  return override ?? defaults.showErrorMessages ?? false;
}
