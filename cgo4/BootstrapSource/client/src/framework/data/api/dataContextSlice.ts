import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { DEFAULT_DATA_CONTEXT, type AppDataContext } from './contracts';
const slice = createSlice({ name: 'dataContext', initialState: DEFAULT_DATA_CONTEXT, reducers: {
  replaceDataContext: (_state, action: PayloadAction<AppDataContext>) => action.payload,
} });
export const { replaceDataContext } = slice.actions;
export const dataContextReducer = slice.reducer;
