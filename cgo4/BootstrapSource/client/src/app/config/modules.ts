import type { BusinessModuleIdentity } from '../../framework/moduleIntegration/crudContracts';
import { appChoicesModule } from '../../modules/appChoices/module';
import { appChoiceGroupsModule } from '../../modules/appChoicesGroups/module';

/** Both complete CRUD modules remain registered without a sidebar declaration. */
export const additionalModules: BusinessModuleIdentity[] = [
  appChoicesModule,
  appChoiceGroupsModule,
];
