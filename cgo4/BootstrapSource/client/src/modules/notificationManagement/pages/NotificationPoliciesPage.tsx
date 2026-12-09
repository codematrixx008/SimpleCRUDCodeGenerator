import { useBsNotify } from 'my-bs-controls';
import { useNotificationFeedback } from '../../../app/notifications/notificationFeedback';
import { useNotificationLabels } from '../../../app/notifications/notificationLabels';
import { useEffect, useState } from 'react';
import {
  BsButtonControl,
  BsCheckboxControl,
  BsFieldScope,
  BsInputControl,
  BsModuleDetailPage,
  BsSectionForm,
  useBsPageHeader,
  useBsMessages,
} from 'my-bs-controls';
import {
  getWorkspacePolicies,
  saveWorkspacePolicy,
  type WorkspacePolicy,
} from '../data/publishingApi';
import { usePublishingAccess } from '../hooks/usePublishingAccess';

export default function NotificationPoliciesPage() {
  const t = useBsMessages();
  const feedback = useNotificationFeedback();
  const notify = useBsNotify();
  const label = useNotificationLabels();
  useBsPageHeader();
  const allowed = usePublishingAccess();
  const [items, setItems] = useState<WorkspacePolicy[]>([]);
  const [selected, setSelected] = useState<WorkspacePolicy>();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setSelected(undefined);
    setItems([]);
    setError('');
    if (allowed)
      void getWorkspacePolicies(controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setItems(result.items);
            setSelected(result.items[0]);
          }
        })
        .catch((issue) => {
          if (!controller.signal.aborted)
            setError(
              feedback(
                issue,
                t('NotificationWorkspacePoliciesCouldNotBeLoaded', 'Policies could not be loaded.'),
              ),
            );
        });
    return () => controller.abort();
  }, [allowed, revision]);
  const fixed = selected?.severity === 'CriticalL3';
  const change = (patch: Partial<WorkspacePolicy>) =>
    setSelected((old) => (old ? { ...old, ...patch } : old));
  async function save() {
    if (!selected || fixed || busy) return;
    setBusy(true);
    setError('');

    try {
      const result = await saveWorkspacePolicy(selected, AbortSignal.timeout(15000));
      setItems((old) =>
        old.map((item) => (item.severity === result.item.severity ? result.item : item)),
      );
      setSelected(result.item);
      notify.success(
        t(
          'NotificationWorkspaceNewPolicyVersionSavedPublishedNoticesRetainTheirOriginalRules',
          'New policy version saved. Published notices retain their original rules.',
        ),
      );
    } catch (issue) {
      const message = feedback(issue, t('NotificationWorkspacePolicySaveFailed', 'Policy save failed.'));
      setError(message);
      notify.error(message);
    } finally {
      setBusy(false);
    }
  }
  if (!allowed)
    return (
      <p role="status">
        {t(
          'NotificationWorkspaceNotificationPublishingAccessIsRequired',
          'Notification publishing access is required.',
        )}
      </p>
    );
  return (
    <BsModuleDetailPage>
      <BsFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
        <BsSectionForm
          sectionId="notification-management-policies"
          appSectionId={240601}
          title={t('NotificationWorkspaceNotificationPolicies', 'Notification Policies')}
          bodyClassName="app-section-fields"
          defaultOpen
          collapsible
        >
          <p>
            {t(
              'NotificationWorkspaceNormalBroadcastAndWarningNeverLockTheApplicationCriticalL3IsAlwaysAFullLockWithoutPostponement',
              'Normal, Broadcast and Warning never lock the application. Critical L3 is always a full lock without postponement.',
            )}
          </p>
          <div className="app-notification-actions">
            {items.map((item) => (
              <BsButtonControl
                key={item.severity}
                disabled={busy}
                variant={selected?.severity === item.severity ? 'primary' : 'secondary'}
                onClick={() => {
                  setSelected(item);

                  setError('');
                }}
              >
                {label(item.severity)}
              </BsButtonControl>
            ))}
          </div>
          {selected && (
            <>
              <BsInputControl
                label={t('NotificationWorkspacePolicyVersion', 'Policy version')}
                value={selected.policyVersion}
                readOnly
              />
              <BsInputControl
                label={t('NotificationWorkspaceLockMode', 'Lock mode')}
                value={label(selected.lockMode)}
                readOnly
              />
              {!fixed && (
                <div className="app-notification-actions">
                  {['ModuleWriteLock', 'ApplicationWriteLock'].map((mode) => (
                    <BsButtonControl
                      key={mode}
                      disabled={busy}
                      variant={selected.lockMode === mode ? 'primary' : 'secondary'}
                      onClick={() => change({ lockMode: mode })}
                    >
                      {label(mode)}
                    </BsButtonControl>
                  ))}
                </div>
              )}
              <BsInputControl
                label={t('NotificationWorkspacePriority', 'Priority')}
                type="number"
                value={String(selected.priority)}
                disabled={fixed || busy}
                onChange={(e) => change({ priority: Number(e.target.value) })}
              />
              <BsInputControl
                label={t('NotificationWorkspaceMaximumPostpones', 'Maximum postpones')}
                type="number"
                value={String(selected.maxPostpones)}
                disabled={fixed || busy}
                onChange={(e) => {
                  const maxPostpones = Number(e.target.value);
                  change(
                    maxPostpones === 0
                      ? { maxPostpones, allow15: false, allow60: false }
                      : { maxPostpones },
                  );
                }}
              />
              <BsCheckboxControl
                label={t('NotificationWorkspaceAllow15Minutes', 'Allow 15 minutes')}
                checked={selected.allow15}
                disabled={fixed || busy || selected.maxPostpones === 0}
                onValueChange={(allow15) => change({ allow15 })}
              />
              <BsCheckboxControl
                label={t('NotificationWorkspaceAllow60Minutes', 'Allow 60 minutes')}
                checked={selected.allow60}
                disabled={fixed || busy || selected.maxPostpones === 0}
                onValueChange={(allow60) => change({ allow60 })}
              />
            </>
          )}
          {error && <p role="alert">{error}</p>}

          <div className="app-notification-actions app-notification-actions-end">
            <BsButtonControl variant="secondary" disabled={busy} onClick={() => setRevision((value) => value + 1)}>
              {t('NotificationWorkspaceReloadCancel', 'Reload / Cancel')}
            </BsButtonControl>
            <BsButtonControl
              variant="primary"
              disabled={!selected || fixed || busy}
              onClick={() => void save()}
            >
              {t('NotificationWorkspaceSaveNewVersion', 'Save new version')}
            </BsButtonControl>
          </div>
        </BsSectionForm>
      </BsFieldScope>
    </BsModuleDetailPage>
  );
}
