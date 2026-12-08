export interface UserSecurity {
  id: number;
  isActive: boolean;
  isSignInAllowed: boolean;
  email: string | null;
  isActivated: boolean;
  activatedUtc: string | null;
  passwordSet: boolean;
  passwordChangedUtc: string | null;
  failedLoginCount: number;
  lockedUntilUtc: string | null;
  rowVersion: string;
}
export type UserSecurityActionName =
  | 'enable'
  | 'disable'
  | 'unlock'
  | 'send-activation'
  | 'send-password-reset'
  | 'revoke-selected'
  | 'revoke-all'
  | 'change-email';
export interface UserSecurityAction {
  action: UserSecurityActionName;
  rowVersion?: string;
  sessionIds?: number[];
  email?: string;
}
export interface UserSecurityResult {
  changed: number;
  delivered?: boolean;
}
