import { useState, useEffect } from 'react';
import {
  BsButtonControl,
  BsInputControl,
  BsCheckboxControl,
  BsDateTimeInputControl,
  BsFieldScope,
  BsNumberInputControl,
  BsPageColumn,
  BsPageColumns,
  BsSectionForm,
  BsStatusIndicator,
  useBsMessages,
} from 'my-bs-controls';
import { useAuth } from '../../../app/auth/AuthProvider';
import { USER_SECURITY_SCHEMA } from '../config/userSecurity.schema';
import type { UserSecurity, UserSecurityAction } from '../model/UserSecurityModel';
import './UserSecurityForm.css';

export function UserSecurityForm({
  record,
  busy,
  run,
}: {
  record: UserSecurity;
  busy: boolean;
  run: (input: UserSecurityAction) => Promise<boolean>;
}) {
  const t = useBsMessages();
  const { account } = useAuth();
  const [email, setEmail] = useState(record.email ?? '');
  useEffect(() => setEmail(record.email ?? ''), [record.id, record.email]);

  return (
    <BsFieldScope
      schema={USER_SECURITY_SCHEMA}
      controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}
    >
      <BsPageColumns layout="grid">
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('AccountAccess', 'Account Access')}
            sectionId="user-account-access"
            appSectionId={210301}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsStatusIndicator
                  controlType="STS"
                  tone={
                    !record.isActive || !record.isSignInAllowed
                      ? 'danger'
                      : !record.isActivated
                        ? 'warning'
                        : record.lockedUntilUtc && Date.parse(record.lockedUntilUtc) > Date.now()
                          ? 'warning'
                          : 'success'
                  }
                  label={
                    !record.isActive || !record.isSignInAllowed
                      ? t('Disabled', 'Disabled')
                      : !record.isActivated
                        ? t('PendingActivation', 'Pending activation')
                        : record.lockedUntilUtc && Date.parse(record.lockedUntilUtc) > Date.now()
                          ? t('Locked', 'Locked')
                          : t('Active', 'Active')
                  }
                />
                <BsCheckboxControl fieldName="isActive" />
                <BsCheckboxControl fieldName="isSignInAllowed" />
                <footer className="user-security-actions">
                  <BsButtonControl
                    type="button"
                    variant="primary"
                    disabled={busy || (record.isActive && account?.userId === record.id)}
                    onClick={() =>
                      void run({
                        action: record.isActive ? 'disable' : 'enable',
                        rowVersion: record.rowVersion,
                      })
                    }
                  >
                    {record.isActive
                      ? t('DisableAccount', 'Disable account')
                      : t('EnableAccount', 'Enable account')}
                  </BsButtonControl>
                </footer>
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
          <BsSectionForm
            title={t('Activation', 'Activation')}
            sectionId="user-activation"
            appSectionId={210302}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsInputControl label={t('AccountEmail', 'Account email')} type="email" value={email} maxLength={254} disabled={busy} onChange={event => setEmail(event.target.value)} />
                <BsButtonControl type="button" variant="secondary" disabled={busy || !email.trim() || email.trim() === (record.email ?? '')} onClick={() => void run({ action: 'change-email', email: email.trim(), rowVersion: record.rowVersion })}>
                  {t('UpdateVerifiedAccountEmail', 'Update verified account email')}
                </BsButtonControl>
                <BsCheckboxControl fieldName="isActivated" />
                <BsDateTimeInputControl fieldName="activatedUtc" />
                <footer className="user-security-actions">
                  <BsButtonControl
                    type="button"
                    variant="primary"
                    disabled={busy || !record.email || record.isActivated || !record.isActive || !record.isSignInAllowed}
                    onClick={() => void run({ action: 'send-activation' })}
                  >
                    {t('SendActivation', 'Send activation')}
                  </BsButtonControl>
                </footer>
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
        <BsPageColumn xl={6}>
          <BsSectionForm
            title={t('Password', 'Password')}
            sectionId="user-password"
            appSectionId={210303}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsCheckboxControl fieldName="passwordSet" />
                <BsDateTimeInputControl fieldName="passwordChangedUtc" />
                <footer className="user-security-actions">
                  <BsButtonControl
                    type="button"
                    variant="primary"
                    disabled={busy || !record.email || !record.isActivated || !record.isActive || !record.isSignInAllowed}
                    onClick={() => void run({ action: 'send-password-reset' })}
                  >
                    {t('SendPasswordReset', 'Send password reset')}
                  </BsButtonControl>
                </footer>
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
          <BsSectionForm
            title={t('SignInProtection', 'Sign-in Protection')}
            sectionId="user-sign-in-protection"
            appSectionId={210304}
            collapsible
            defaultOpen
            keepMounted
            bodyClassName="app-section-fields"
          >
            <BsPageColumns layout="grid" responsive="container">
              <BsPageColumn span={12}>
                <BsNumberInputControl fieldName="failedLoginCount" />
                <BsDateTimeInputControl fieldName="lockedUntilUtc" />
                <p>
                  {t(
                    'LockoutPolicyHelp',
                    'Five failed passwords lock new sign-ins for15 minutes. Existing sessions remain valid until revoked or expired.',
                  )}
                </p>
                <footer className="user-security-actions">
                  <BsButtonControl
                    type="button"
                    variant="primary"
                    disabled={busy || (!record.failedLoginCount && !record.lockedUntilUtc)}
                    onClick={() => void run({ action: 'unlock' })}
                  >
                    {t('UnlockAccount', 'Unlock account')}
                  </BsButtonControl>
                </footer>
              </BsPageColumn>
            </BsPageColumns>
          </BsSectionForm>
        </BsPageColumn>
      </BsPageColumns>
    </BsFieldScope>
  );
}
