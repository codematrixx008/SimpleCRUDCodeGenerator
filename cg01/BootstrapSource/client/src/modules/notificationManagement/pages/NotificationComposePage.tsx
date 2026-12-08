import { confirmApp } from '../../../framework/feedback/appConfirmation';
import { useNotificationFeedback } from '../../../app/notifications/notificationFeedback';
import { useNotificationLabels } from '../../../app/notifications/notificationLabels';
import { useEffect, useRef, useState } from 'react';
import {
  BsButtonControl,
  BsRadioButtonControl,
  BsFieldWrapper,
  BsCheckboxControl,
  BsDropdownControl,
  BsEntityLookupControl,
  BsEntityLookupProvider,
  BsFieldScope,
  BsInputControl,
  BsModuleDetailPage,
  BsPageColumn,
  BsPageColumns,
  BsSectionForm,
  BsTextAreaControl,
  useBsPageHeader,
  useBsMessages,
  useBsNotify,
} from 'my-bs-controls';
import { useWorkspaceCommands } from '../../../framework/runtime/applicationUi';
import { usePublishingAccess } from '../hooks/usePublishingAccess';
import {
  discardDraft,
  getDraft,
  listDrafts,
  getWorkspacePolicies,
  previewAudience,
  publishNotice,
  saveDraft,
  type AudienceAccount,
  type NoticeDraftContent,
  type NoticeDraftSummary,
  type PublishRequest,
  type WorkspacePolicy,
} from '../data/publishingApi';
import { NOTIFICATION_MANAGEMENT_IDS as ID } from '../ids';
import { notificationAudienceLookups } from '../data/audienceLookup.api';
import { NotificationDraftsSection } from '../sections/NotificationDraftsSection';

const severities = ['Normal', 'Broadcast', 'Warning', 'CriticalL1', 'CriticalL2', 'CriticalL3'];
const defaultMode = (severity: string) =>
  severity === 'CriticalL3'
    ? 'ApplicationFullLock'
    : severity === 'CriticalL2'
      ? 'ApplicationWriteLock'
      : severity === 'CriticalL1'
        ? 'ModuleWriteLock'
        : 'None';
const ids = (input: string) =>
  input.trim()
    ? input.split(',').map((value) => {
        const id = Number(value.trim());
        if (!Number.isSafeInteger(id) || id <= 0)
          throw Error('Enter comma-separated positive numeric IDs.');
        return id;
      })
    : [];

export default function NotificationComposePage() {
  const t = useBsMessages();
  const feedback = useNotificationFeedback();
  const notify = useBsNotify();
  const label = useNotificationLabels();
  useBsPageHeader();
  const allowed = usePublishingAccess();
  const { navigateWithinWorkspace } = useWorkspaceCommands();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('Normal');
  const [lockModule, setLockModule] = useState('');
  const [moduleScopes, setModuleScopes] = useState<string[]>([]);
  const [businessSelectors, setBusinessSelectors] = useState<string[]>([]);
  const [policies, setPolicies] = useState<WorkspacePolicy[]>([]);
  const [policyError, setPolicyError] = useState('');
  const [policyRefresh, setPolicyRefresh] = useState(0);
  const currentPolicy = policies.find((item) => item.severity === severity);
  const mode = currentPolicy?.lockMode ?? defaultMode(severity);
  useEffect(() => {
    const controller = new AbortController();
    setPolicies([]);
    setPolicyError('');
    setConfirmed(false);
    if (allowed)
      void getWorkspacePolicies(controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) {
            setPolicies(result.items);
            setModuleScopes(result.moduleScopes);
            setBusinessSelectors(result.businessSelectors);
            setLockModule(old => old || result.moduleScopes[0] || '');
          }
        })
        .catch((issue) => {
          if (!controller.signal.aborted)
            setPolicyError(
              feedback(issue, t('NotificationWorkspacePolicyLoadFailed', 'Policy load failed.')),
            );
        });
    return () => controller.abort();
  }, [allowed, policyRefresh]);
  const [starts, setStarts] = useState('');
  const [expires, setExpires] = useState('');
  const [userIds, setUsers] = useState('');
  const [departmentIds, setDepartments] = useState('');
  const [roleIds, setRoles] = useState('');
  const [managerIds, setManagers] = useState('');
  const [allActive, setAll] = useState(false);
  const [audience, setAudience] = useState<AudienceAccount[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [draftRevision, setDraftRevision] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState('');
  const [drafts, setDrafts] = useState<NoticeDraftSummary[]>([]);
  const [selectedDraft, setSelectedDraft] = useState('');
  const [draftListRevision, setDraftListRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    if (allowed)
      void listDrafts(controller.signal)
        .then((result) => {
          if (!controller.signal.aborted) setDrafts(result.items);
        })
        .catch((issue) => {
          if (!controller.signal.aborted)
            setError(
              feedback(issue, t('NotificationDraftListFailed', 'Could not load saved drafts.')),
            );
        });
    return () => controller.abort();
  }, [allowed, draftListRevision]);
  const restoredSelection = useRef<number[]>();
  const attempt = useRef<{ key: string; eventId: string }>();
  const resetAudience = () => {
    restoredSelection.current = undefined;
    setAudience([]);
    setSelected([]);
    setConfirmed(false);
  };
  const lock = mode === 'ApplicationFullLock' || mode === 'ApplicationWriteLock';
  const date = (value: string) => (value ? new Date(value).toISOString() : null);
  function content(): PublishRequest {
    if (mode === 'ModuleWriteLock' && !moduleScopes.includes(lockModule))
      throw Error(t('NotificationUnavailableScope', 'Select an available module scope.'));
    const payload = {
      template: mode === 'None' ? 'OfficeAnnouncement' : 'Acknowledgement',
      severity,
      allActive: false as const,
      userIds: [...selected].sort((a, b) => a - b),
      startsUtc: date(starts),
      expiresUtc: mode === 'ApplicationFullLock' ? null : date(expires),
      lockMode: mode,
      subject: subject.trim(),
      customMessage: message.trim(),
      category: category.trim() || null,
      expectedPolicyVersion: currentPolicy?.policyVersion,
      ...(mode === 'ModuleWriteLock' ? { lockModule } : {}),
    };
    const key = JSON.stringify(payload);
    if (attempt.current?.key !== key) attempt.current = { key, eventId: crypto.randomUUID() };
    return { ...payload, eventId: attempt.current.eventId };
  }
  function snapshot(): NoticeDraftContent {
    // Save the same publish command identity when a draft is ready to publish.
    if (selected.length) {
      try {
        content();
      } catch {
        /* incomplete schedule is permitted in a draft */
      }
    }
    return {
      subject,
      message,
      category,
      severity,
      lockModule,
      starts,
      expires,
      userIds,
      departmentIds,
      roleIds,
      managerIds,
      allActive,
      selected: restoredSelection.current ?? selected,
      attempt: attempt.current,
    };
  }
  function newDraft() {
    setDraftRevision(null);
    setSelectedDraft('');
    setSubject('');
    setMessage('');
    setCategory('');
    setSeverity('Normal');
    setLockModule(moduleScopes[0] || '');
    setStarts('');
    setExpires('');
    setUsers('');
    setDepartments('');
    setRoles('');
    setManagers('');
    setAll(false);
    resetAudience();
    attempt.current = undefined;
    notify.info(t('NotificationNewDraftReady', 'New draft ready.'));
    setError('');
  }
  async function draftAction(action: 'save' | 'load' | 'discard') {
    if (busy) return;
    if (action === 'discard' && draftRevision && !await confirmApp(t('ConfirmDiscardNotificationDraft', 'Discard this saved notification draft?'))) return;
    setBusy(true);
    setError('');
    setDraftStatus('');
    try {
      const signal = AbortSignal.timeout(15000);
      if (action === 'save') {
        const result = await saveDraft(snapshot(), draftRevision, signal);
        setDraftRevision(result.revision);
        setSelectedDraft(result.revision);
        setDraftListRevision((value) => value + 1);
        notify.success(t('NotificationWorkspaceDraftSaved', 'Draft saved.'));
      } else if (action === 'discard') {
        if (!draftRevision)
          throw Error(
            t(
              'NotificationWorkspaceLoadTheSavedDraftBeforeDiscardingIt',
              'Load the saved draft before discarding it.',
            ),
          );
        await discardDraft(draftRevision, signal);
        setDraftRevision(null);
        setSelectedDraft('');
        setDraftListRevision((value) => value + 1);
        notify.success(t('NotificationWorkspaceSavedDraftDiscarded', 'Saved draft discarded.'));
      } else {
        if (!selectedDraft)
          throw Error(t('NotificationChooseDraft', 'Choose a saved draft first.'));
        const { draft } = await getDraft(signal, selectedDraft);
        if (!draft) {
          setDraftListRevision((value) => value + 1);
          notify.warning(t('NotificationWorkspaceNoSavedDraft', 'No saved draft.'));
          return;
        }
        const d = draft.content;
        if (
          !d ||
          ![
            d.subject,
            d.message,
            d.category,
            d.severity,
            d.starts,
            d.expires,
            d.userIds,
            d.departmentIds,
            d.roleIds,
            d.managerIds,
          ].every((v) => typeof v === 'string') ||
          !severities.includes(d.severity) ||
          typeof d.allActive !== 'boolean' ||
          !Array.isArray(d.selected) ||
          !d.selected.every((v) => Number.isSafeInteger(v) && v > 0)
        )
          throw Error(
            t('NotificationWorkspaceSavedDraftFormatIsInvalid', 'Saved draft format is invalid.'),
          );
        setSubject(d.subject);
        setMessage(d.message);
        setCategory(d.category);
        setSeverity(d.severity);
        setLockModule(
          d.lockModule ?? '',
        );
        setStarts(d.starts);
        setExpires(d.expires);
        setUsers(d.userIds);
        setDepartments(d.departmentIds);
        setRoles(d.roleIds);
        setManagers(d.managerIds);
        setAll(d.allActive);
        resetAudience();
        restoredSelection.current = d.selected;
        attempt.current =
          d.attempt && typeof d.attempt.key === 'string' && typeof d.attempt.eventId === 'string'
            ? d.attempt
            : undefined;
        setDraftRevision(draft.revision);
        setSelectedDraft(draft.revision);
        setDraftStatus(
          t(
            'NotificationWorkspaceDraftLoadedPreviewRecipientsAgainBeforePublishing',
            'Draft loaded. Preview recipients again before publishing.',
          ),
        );
      }
    } catch (issue) {
      setError(
        feedback(issue, t('NotificationWorkspaceDraftOperationFailed', 'Draft operation failed.')),
      );
    } finally {
      setBusy(false);
    }
  }
  async function preview() {
    if (busy) return;
    const previousSelection = restoredSelection.current;
    setBusy(true);
    setError('');
    resetAudience();
    try {
      if ((!businessSelectors.includes('departments') && departmentIds.trim()) ||
          (!businessSelectors.includes('managers') && managerIds.trim()))
        throw Error(t('NotificationUnavailableAudience', 'Saved audience selector is not available. Start a new draft or clear the unavailable selection.'));
      const result = await previewAudience(
        {
          userIds: allActive ? [] : ids(userIds),
          departmentIds: allActive ? [] : ids(departmentIds),
          roleIds: allActive ? [] : ids(roleIds),
          managerEmployeeIds: allActive ? [] : ids(managerIds),
          allActive,
        },
        AbortSignal.timeout(15000),
      );
      const eligible = result.accounts.filter(
        (row) =>
          (!lock || !row.isAdministrator) &&
          (!previousSelection || previousSelection.includes(row.userId)),
      );
      setAudience(result.accounts);
      // Do not silently truncate a broadcast or large audience: require deliberate selection.
      setSelected(eligible.length > 500 ? [] : eligible.map((row) => row.userId));
    } catch (issue) {
      setError(
        feedback(
          issue,
          t('NotificationWorkspaceAudiencePreviewFailed', 'Audience preview failed.'),
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function publish() {
    if (busy || !confirmed) return;
    setBusy(true);
    setError('');
    try {
      if (!subject.trim() || !message.trim() || selected.length === 0 || selected.length > 500)
        throw Error(
          t(
            'NotificationWorkspaceSubjectMessageAnd1500RecipientsAreRequired',
            'Subject, message and 1–500 recipients are required.',
          ),
        );
      if (lock && audience.some((row) => selected.includes(row.userId) && row.isAdministrator))
        throw Error(
          t(
            'NotificationWorkspaceApplicationLocksCannotTargetAdministratorAccounts',
            'Application locks cannot target Administrator accounts.',
          ),
        );
      if (mode !== 'None' && !currentPolicy)
        throw Error(
          t(
            'NotificationWorkspaceReloadCurrentPolicyBeforePublishing',
            'Reload current policy before publishing.',
          ),
        );
      if (mode !== 'None' && mode !== 'ApplicationFullLock' && !expires)
        throw Error(
          t(
            'NotificationWorkspaceExpiryIsRequiredForThisNotice',
            'Expiry is required for this notice.',
          ),
        );
      const body = content();
      // Persist the command before publishing when a saved draft is in use. A lost HTTP response can then be retried with the same EventId.
      let revision = draftRevision;
      if (revision) {
        const saved = await saveDraft(snapshot(), revision, AbortSignal.timeout(15000));
        revision = saved.revision;
        setDraftRevision(revision);
        setSelectedDraft(revision);
        setDraftListRevision((value) => value + 1);
      }
      const result = await publishNotice(body, AbortSignal.timeout(15000));
      if (revision) {
        try {
          await discardDraft(revision, AbortSignal.timeout(15000));
          setDraftRevision(null);
          setSelectedDraft('');
          setDraftListRevision((value) => value + 1);
        } catch {
          setDraftStatus(
            t(
              'NotificationWorkspacePublishedTheSavedDraftCouldNotBeClearedDoNotRepublishItAsANewNotice',
              'Published. The saved draft could not be cleared; do not republish it as a new notice.',
            ),
          );
        }
      }
      setConfirmed(false);
      notify.success(t('NotificationPublishedSuccessfully', 'Notification published.'));
      await navigateWithinWorkspace(ID.parent, ID.detail, result.id);
    } catch (issue) {
      setError(
        feedback(
          issue,
          t(
            'NotificationWorkspacePublicationCouldNotBeConfirmedRetryWithTheSameValues',
            'Publication could not be confirmed. Retry with the same values.',
          ),
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const appendId = (old: string, value: string | number) => {
    if (!value) return old;
    return [...new Set([...ids(old), Number(value)])].join(', ');
  };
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
      <BsEntityLookupProvider definitions={notificationAudienceLookups}>
        <BsFieldScope controls={{ fieldChrome: 'profile', reserveMessageSpace: false }}>
          <BsPageColumns layout="grid">
            <BsPageColumn xl={6}>
              <BsSectionForm
                sectionId="notification-compose-information"
                appSectionId={240701}
                bodyClassName="app-section-fields"
                title={t(
                  'NotificationWorkspaceNotificationInformation',
                  'Notification Information',
                )}
                defaultOpen
                collapsible
              >
                <BsInputControl
                  label={t('Subject', 'Subject')}
                  value={subject}
                  maxLength={200}
                  disabled={busy}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setConfirmed(false);
                  }}
                />
                <BsInputControl
                  label={t('NotificationWorkspaceCategory', 'Category')}
                  value={category}
                  maxLength={80}
                  disabled={busy}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setConfirmed(false);
                  }}
                />
                <BsFieldWrapper id="notification-compose-severity" label={t('Severity', 'Severity')} reserveMessageSpace={false}>
                  <div className="app-notification-severities" role="radiogroup" aria-labelledby="notification-compose-severity-label">
                    {severities.map(value => <BsRadioButtonControl key={value} name="notification-compose-severity" value={value} label={label(value)} checked={severity === value} disabled={busy}
                      onValueChange={checked => { if (checked) { setSeverity(value); resetAudience(); } }} />)}
                  </div>
                </BsFieldWrapper>
                <BsInputControl
                  label={t('NotificationWorkspaceLockMode', 'Lock mode')}
                  value={label(mode)}
                  readOnly
                />
                {mode === 'ModuleWriteLock' && (
                  <BsDropdownControl
                    label={t('NotificationLockModule', 'Locked module')}
                    value={lockModule}
                    options={moduleScopes.map((value) => ({
                      value,
                      label: t(`NotificationScope${value}`, value),
                    }))}
                    disabled={busy}
                    clearable={false}
                    onChange={(value) => {
                      setLockModule(String(value));
                      setConfirmed(false);
                    }}
                  />
                )}
                {currentPolicy && (
                  <BsInputControl
                    label={t('NotificationWorkspacePolicyVersion', 'Policy version')}
                    value={currentPolicy.policyVersion}
                    readOnly
                  />
                )}
                {policyError && <p role="alert">{policyError}</p>}
                <div className="app-notification-control-action"><BsButtonControl variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    resetAudience();
                    setPolicyRefresh((value) => value + 1);
                  }}
                >
                  {t('NotificationWorkspaceReloadPolicies', 'Reload policies')}
                </BsButtonControl></div>
                <BsInputControl
                  label={t('NotificationWorkspaceStartsLocalTime', 'Starts (local time)')}
                  type="datetime-local"
                  value={starts}
                  disabled={busy}
                  onChange={(e) => {
                    setStarts(e.target.value);
                    setConfirmed(false);
                  }}
                />
                {mode !== 'ApplicationFullLock' && (
                  <BsInputControl
                    label={t('NotificationWorkspaceExpiresLocalTime', 'Expires (local time)')}
                    type="datetime-local"
                    value={expires}
                    disabled={busy}
                    onChange={(e) => {
                      setExpires(e.target.value);
                      setConfirmed(false);
                    }}
                  />
                )}
              </BsSectionForm>
            </BsPageColumn>
            <BsPageColumn xl={6}>
              <BsSectionForm
                sectionId="notification-compose-recipients"
                appSectionId={240702}
                bodyClassName="app-section-fields"
                title={t('NotificationWorkspaceRecipientSelection', 'Recipient Selection')}
                defaultOpen
                collapsible
              >
                <BsCheckboxControl
                  label={t('NotificationWorkspaceAllActiveAccounts', 'All active accounts')}
                  checked={allActive}
                  disabled={busy}
                  onValueChange={(value) => {
                    setAll(value);
                    resetAudience();
                  }}
                />
                <BsEntityLookupControl
                  entityKey="noticeUser"
                  label={t('NotificationWorkspaceFindUser', 'Find user')}
                  value=""
                  disabled={allActive || busy}
                  onChange={(value) => {
                    try {
                      setUsers(appendId(userIds, value));
                      resetAudience();
                    } catch (issue) {
                      setError(
                        feedback(
                          issue,
                          t(
                            'NotificationRequestInvalid',
                            'Check the notification values and try again.',
                          ),
                        ),
                      );
                    }
                  }}
                  allowCreate={false}
                  allowEdit={false}
                  allowManage={false}
                />
                <BsInputControl
                  label={t('NotificationWorkspaceUserIds', 'User IDs')}
                  value={userIds}
                  disabled={allActive || busy}
                  onChange={(e) => {
                    setUsers(e.target.value);
                    resetAudience();
                  }}
                />
                {businessSelectors.includes('departments') && (<>
                  <BsEntityLookupControl
                    entityKey="noticeDepartment"
                    label={t('NotificationWorkspaceFindDepartment', 'Find department')}
                    value=""
                    disabled={allActive || busy}
                    onChange={(value) => {
                      try {
                        setDepartments(appendId(departmentIds, value));
                        resetAudience();
                      } catch (issue) {
                        setError(
                          feedback(
                            issue,
                            t(
                              'NotificationRequestInvalid',
                              'Check the notification values and try again.',
                            ),
                          ),
                        );
                      }
                    }}
                    allowCreate={false}
                    allowEdit={false}
                    allowManage={false}
                  />
                  <BsInputControl
                    label={t('NotificationWorkspaceDepartmentIds', 'Department IDs')}
                    value={departmentIds}
                    disabled={allActive || busy}
                    onChange={(e) => {
                      setDepartments(e.target.value);
                      resetAudience();
                    }}
                  />
                </>)}
                <BsEntityLookupControl
                  entityKey="noticeRole"
                  label={t('NotificationWorkspaceFindRole', 'Find role')}
                  value=""
                  disabled={allActive || busy}
                  onChange={(value) => {
                    try {
                      setRoles(appendId(roleIds, value));
                      resetAudience();
                    } catch (issue) {
                      setError(
                        feedback(
                          issue,
                          t(
                            'NotificationRequestInvalid',
                            'Check the notification values and try again.',
                          ),
                        ),
                      );
                    }
                  }}
                  allowCreate={false}
                  allowEdit={false}
                  allowManage={false}
                />
                <BsInputControl
                  label={t('NotificationWorkspaceRoleIds', 'Role IDs')}
                  value={roleIds}
                  disabled={allActive || busy}
                  onChange={(e) => {
                    setRoles(e.target.value);
                    resetAudience();
                  }}
                />
                {businessSelectors.includes('managers') && (<>
                  <BsEntityLookupControl
                    entityKey="noticeManager"
                    label={t('NotificationWorkspaceFindManager', 'Find manager')}
                    value=""
                    disabled={allActive || busy}
                    onChange={(value) => {
                      try {
                        setManagers(appendId(managerIds, value));
                        resetAudience();
                      } catch (issue) {
                        setError(
                          feedback(
                            issue,
                            t(
                              'NotificationRequestInvalid',
                              'Check the notification values and try again.',
                            ),
                          ),
                        );
                      }
                    }}
                    allowCreate={false}
                    allowEdit={false}
                    allowManage={false}
                  />
                  <BsInputControl
                    label={t('NotificationWorkspaceManagerEmployeeIds', 'Manager Employee IDs')}
                    value={managerIds}
                    disabled={allActive || busy}
                    onChange={(e) => {
                      setManagers(e.target.value);
                      resetAudience();
                    }}
                  />
                </>)}
                <div className="app-notification-control-action"><BsButtonControl variant="primary" disabled={busy} onClick={() => void preview()}>
                  {t('NotificationWorkspacePreviewRecipients', 'Preview recipients')}
                </BsButtonControl></div>
                <p>
                  {t(
                    'NotificationSelectedCount',
                    '{{selected}} selected of {{total}} matched. Maximum 500 per publication. For a larger audience, choose the recipients explicitly.',
                    { selected: selected.length, total: audience.length },
                  )}
                </p>
                <div style={{ maxHeight: 240, overflow: 'auto' }}>
                  {audience.map((row) => (
                    <BsCheckboxControl
                      key={row.userId}
                      label={`${row.userCode} — ${row.displayName}${row.isAdministrator ? ` (${t('NotificationWorkspaceAdministrator', 'Administrator')})` : ''}`}
                      checked={selected.includes(row.userId)}
                      disabled={busy || (lock && row.isAdministrator)}
                      onValueChange={(value) => {
                        setSelected((old) =>
                          value
                            ? old.length < 500
                              ? [...old, row.userId]
                              : old
                            : old.filter((id) => id !== row.userId),
                        );
                        setConfirmed(false);
                      }}
                    />
                  ))}
                </div>
              </BsSectionForm>
            </BsPageColumn>
          </BsPageColumns>
          <BsSectionForm
            sectionId="notification-compose-message"
            appSectionId={240703}
            bodyClassName="app-section-fields app-notification-message-fields"
            title={t('NotificationWorkspaceMessageAndConfirmation', 'Message and confirmation')}
            defaultOpen
            collapsible
          >
            <BsTextAreaControl
              label={t('LogMessage', 'Message')}
              value={message}
              maxLength={4000}
              rows={6}
              disabled={busy}
              onChange={(e) => {
                setMessage(e.target.value);
                setConfirmed(false);
              }}
            />
            {mode === 'ApplicationFullLock' && (
              <p role="alert">
                {t(
                  'NotificationWorkspaceRecipientsWillBeBlockedInAllApplicationSessionsUntilAcknowledgementOrAnAuditedAdministratorReleaseNo',
                  'Recipients will be blocked in all application sessions until acknowledgement or an audited Administrator release. No postponement or automatic expiry.',
                )}
              </p>
            )}
            <BsCheckboxControl
              label={t(
                'NotificationWorkspaceIConfirmTheSelectedRecipientsMessageAndLockPolicy',
                'I confirm the selected recipients, message and lock policy.',
              )}
              checked={confirmed}
              disabled={busy}
              onValueChange={setConfirmed}
            />
            {error && <p role="alert">{error}</p>}
            {draftStatus && <p role="status">{draftStatus}</p>}
            <p role="status">
              {draftRevision
                ? t('NotificationDraftEditing', 'Editing a saved draft.')
                : t('NotificationDraftUnsaved', 'New unsaved draft.')}
            </p>
            <div className="app-notification-actions app-notification-compose-footer">
              <BsButtonControl variant="primary" disabled={busy || !confirmed || !selected.length} onClick={() => void publish()}>{t('NotificationWorkspacePublish', 'Publish')}</BsButtonControl>
              <BsButtonControl variant="secondary" disabled={busy} onClick={() => void draftAction('save')}>{t('NotificationWorkspaceSaveDraft', 'Save draft')}</BsButtonControl>
              <BsButtonControl variant="secondary" className="app-action-destructive" disabled={busy || !draftRevision} onClick={() => void draftAction('discard')}>{t('NotificationWorkspaceDiscardSavedDraft', 'Discard saved draft')}</BsButtonControl>
            </div>
          </BsSectionForm>
          <NotificationDraftsSection
            drafts={drafts}
            selected={selectedDraft}
            activeRevision={draftRevision}
            busy={busy}
            onSelect={setSelectedDraft}
            onLoad={() => void draftAction('load')}
            onNew={newDraft}
            onRefresh={() => setDraftListRevision((value) => value + 1)}
          />
        </BsFieldScope>
      </BsEntityLookupProvider>
    </BsModuleDetailPage>
  );
}
