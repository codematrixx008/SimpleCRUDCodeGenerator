import { EMPLOYEES_IDS } from '../../modules/employee/ids';
import { PHONE_IDS } from '../../modules/phoneNumbers/ids';
import { ADDRESS_IDS } from '../../modules/addresses/ids';
export const TAB_IDS = { ...EMPLOYEES_IDS, ...PHONE_IDS, ...ADDRESS_IDS } as const;
