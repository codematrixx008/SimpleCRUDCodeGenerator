/** EntityTyped owner references use EntityTypeId + EntityId (NOT EmployeeId). */
export interface AddressEntity {
  addressId: number;
  entityTypeId: number;
  entityId: string;
  addressType: string;
  completeAddress: string;
  map: boolean;
}
/** Combobox fields store string values; API converts entityTypeId to numeric. */
export interface AddressFormValues {
  entityTypeId: string;
  entityId: string;
  addressType: string;
  completeAddress: string;
  map: boolean;
}
export interface AddressCreateRequest extends Omit<AddressEntity, 'addressId'> {}
export type AddressPatchRequest = Partial<Omit<AddressEntity, 'addressId'>>;
export interface AddressSearchModel extends AddressEntity {
  entityTypeName?: string;
  [key: string]: unknown;
}
export const addressRowKey = (row: AddressSearchModel) => row.addressId;
export const emptyAddress = (entityTypeId = '', entityId = ''): AddressFormValues => ({
  entityTypeId,
  entityId,
  addressType: 'Mailing',
  completeAddress: '',
  map: false,
});
export const addressToForm = (row: AddressEntity): AddressFormValues => ({
  entityTypeId: String(row.entityTypeId),
  entityId: row.entityId,
  addressType: row.addressType,
  completeAddress: row.completeAddress,
  map: row.map,
});
export const formToAddress = (form: AddressFormValues): AddressCreateRequest => ({
  entityTypeId: Number(form.entityTypeId),
  entityId: form.entityId,
  addressType: form.addressType,
  completeAddress: form.completeAddress,
  map: form.map,
});
