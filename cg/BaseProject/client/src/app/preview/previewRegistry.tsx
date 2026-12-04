import type {PreviewRegistry} from '../../framework/preview';
import {employeePreviewRegistration} from '../../modules/employee/preview/employee.preview';
/** Add application-owned components here. No package source changes are needed. */
export const previewRegistry:PreviewRegistry={'employee-summary':employeePreviewRegistration};
