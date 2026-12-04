import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { AddressService } from './address.service';
import type {
  AddressEntity,
  AddressCreateRequest,
  AddressPatchRequest,
} from '../model/AddressModel';
const errorResult = crudQueryError;
export type AddressOwnerKey = { entityTypeId: number; entityId: string };
export const addressOwnerHeaders = (owner?: AddressOwnerKey) => owner ? {
  'X-PTS-Owner-Type': String(owner.entityTypeId),
  'X-PTS-Owner-Id': encodeURIComponent(owner.entityId),
} : undefined;
export const addressApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getAddress: builder.query<AddressEntity, number>({
      async queryFn(id, api) {
        try {
          return { data: await AddressService.get(id, { signal: api.signal }) };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      providesTags: (_r, _e, id) => [{ type: 'BusinessDetail', id: `address:${id}` }],
    }),
    addAddress: builder.mutation<AddressEntity, AddressCreateRequest | { values: AddressCreateRequest; owner: AddressOwnerKey }>({
      async queryFn(v, api) {
        try {
          return { data: await AddressService.create('values' in v ? v.values : v, { signal: api.signal, headers: addressOwnerHeaders('values' in v ? v.owner : undefined) }) };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      invalidatesTags: [
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.addressList) },
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.ownerAddresses) },
        { type: 'AddressList', id: 'all' },
      ],
    }),
    saveAddress: builder.mutation<
      AddressEntity,
      { id: number; changes: AddressPatchRequest; owner?: AddressOwnerKey }
    >({
      async queryFn(a, api) {
        try {
          return {
            data: await AddressService.update(a.id, a.changes, {
              signal: api.signal,
              headers: addressOwnerHeaders(a.owner),
            }),
          };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      invalidatesTags: (_r, _e, a) => [
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.addressList) },
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.ownerAddresses) },
        { type: 'AddressList', id: 'all' },
        { type: 'BusinessDetail', id: `address:${a.id}` },
      ],
    }),
    deleteAddress: builder.mutation<
      { ok: boolean },
      number | { id: number; owner: AddressOwnerKey }
    >({
      async queryFn(target, api) {
        try {
          const id = typeof target === 'number' ? target : target.id;
          const headers =
            typeof target === 'number'
              ? undefined
              : addressOwnerHeaders(target.owner);
          return { data: await AddressService.remove(id, { signal: api.signal, headers }) };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      invalidatesTags: (_r, _e, id) => [
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.addressList) },
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.ownerAddresses) },
        { type: 'AddressList', id: 'all' },
        { type: 'BusinessDetail', id: `address:${typeof id === 'number' ? id : id.id}` },
      ],
    }),
  }),
  overrideExisting: false,
});
export const {
  useGetAddressQuery,
  useAddAddressMutation,
  useSaveAddressMutation,
  useDeleteAddressMutation,
} = addressApi;
