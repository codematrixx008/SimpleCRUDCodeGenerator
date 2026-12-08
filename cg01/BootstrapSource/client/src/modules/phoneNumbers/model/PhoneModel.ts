/** One Employee has many Phone records. This is a direct FK, not EntityType/EntityId. */
export interface PhoneEntity {
  phoneId: number;
  employeeId: number;
  phoneType: string;
  dial: boolean;
  fullPhone: string;
  remarks: string;
}
export interface PhoneFormValues {
  employeeId: string;
  phoneType: string;
  dial: boolean;
  fullPhone: string;
  remarks: string;
}
export type PhoneCreateRequest = Omit<PhoneEntity, 'phoneId'>;
export type PhonePatchRequest = Partial<PhoneCreateRequest>;
export interface PhoneSearchModel extends PhoneEntity {
  [key: string]: unknown;
}
export const phoneRowKey = (row: PhoneSearchModel) => row.phoneId;
export const emptyPhone = (employeeId = ''): PhoneFormValues => ({
  employeeId,
  phoneType: 'Mobile',
  dial: false,
  fullPhone: '',
  remarks: '',
});
export const phoneToForm = (phone: PhoneEntity): PhoneFormValues => ({
  employeeId: String(phone.employeeId),
  phoneType: phone.phoneType,
  dial: phone.dial,
  fullPhone: phone.fullPhone,
  remarks: phone.remarks,
});
