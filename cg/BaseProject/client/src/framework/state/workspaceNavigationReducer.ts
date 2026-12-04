import { createAction, type Reducer, type UnknownAction } from '@reduxjs/toolkit';
import { createNavigationState, type BsNavigationState } from 'my-bs-controls/navigation/core';
import type { AppNavigationState } from '../navigation/appNavigation';
import { forgetWorkspaceRecord, rememberWorkspaceLocation, type LastLocationByScope } from '../navigation/workspaceTabState';

export interface WorkspaceNavigationState extends BsNavigationState<string> {
  lastLocationByScope: LastLocationByScope;
}
export const rememberSavedLocation = createAction<AppNavigationState>('workspaceNavigation/recordSaved');
export const resetWorkspaceNavigation = createAction<AppNavigationState>('workspaceNavigation/reset');
export const forgetNavigationRecords = createAction<{ contextKey: string; recordIds: string[] }>('workspaceNavigation/forgetRecords');

/** Extend the existing reducer; retain its public actions and legacy child memory. */
export function withWorkspaceLocations(shared: Reducer<BsNavigationState<string>>) {
  return (state: WorkspaceNavigationState | undefined, action: UnknownAction): WorkspaceNavigationState => {
    const previous = state ?? { ...shared(undefined, action), lastLocationByScope: {} };
    if (resetWorkspaceNavigation.match(action)) {
      const initial = action.payload;
      return {
        ...createNavigationState(initial),
        lastLocationByScope: rememberWorkspaceLocation({}, initial, initial),
      };
    }
    if (rememberSavedLocation.match(action)) {
      return { ...previous, lastLocationByScope: rememberWorkspaceLocation(previous.lastLocationByScope,
        previous.current, action.payload) };
    }
    if (forgetNavigationRecords.match(action)) {
      return { ...previous, lastLocationByScope: forgetWorkspaceRecord(previous.lastLocationByScope,
        action.payload.contextKey, action.payload.recordIds) };
    }
    const next = shared(previous, action);
    if (next === previous) return previous;
    return {
      ...next,
      lastLocationByScope: next.current === previous.current ? previous.lastLocationByScope :
        rememberWorkspaceLocation(previous.lastLocationByScope, previous.current, next.current),
    };
  };
}
