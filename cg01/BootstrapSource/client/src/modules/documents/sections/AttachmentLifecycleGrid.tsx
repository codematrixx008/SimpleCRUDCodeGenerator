import { useRetainedGridView } from '../../../framework/gridById/useRetainedGridView';
import { useOperationFeedback } from '../../../framework/feedback/useOperationFeedback';
import { useSectionToolbarActionIds } from '../../../framework/pageFramework/toolbar/useSectionToolbarActionIds';
import { filterRegisteredCustomActions } from '../../../framework/pageFramework/toolbar/toolbarVisibility';
import { retainedDocumentToolbarIds } from '../config/documentToolbarActions';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BsButtonControl,
  BsDialogBox,
  BsFilePreviewControl,
  BsSectionGrid,
  useBsMessages,
} from 'my-bs-controls';
import {
  BsDataGrid,
  BsGridToolbar,
  type BsEnterpriseColumnConfig,
  type BsEnterpriseGridApi,
  type BsEnterpriseGridRow,
} from 'my-bs-controls/enterprise-grid';
import type { OwnedSectionOwner } from '../../../framework/sections/ownedSection.types';
import type { BsSectionShellProps } from 'my-bs-controls';
import { accountFetch } from '../../../framework/userContext/accountSession';
import { documentLifecycleApi, type DocumentLifecycle } from '../data/documentLifecycle.api';
type Mode = 'versions' | 'deleted' | 'profile';
export function AttachmentLifecycleGrid({
  owner,
  mode,
  sectionId,
  appSectionId,
  onProfileVersion,
  onChanged,
}: {
  owner: OwnedSectionOwner;
  mode: Mode;
  sectionId: string;
  onProfileVersion?: (kind: 'photo' | 'resume', fileId: number) => void;
  onChanged?: () => void;
} & Pick<BsSectionShellProps, 'appSectionId'>) {
  const effectiveActions = useSectionToolbarActionIds(sectionId);
  const t = useBsMessages();
  const feedback = useOperationFeedback();
  const gridId = mode === 'versions' ? 1030 : mode === 'deleted' ? 1031 : 1032;
  const title =
    mode === 'versions'
      ? t('DocumentVersions', 'Document versions')
      : mode === 'deleted'
        ? t('DeletedDocuments', 'Deleted documents')
        : t('ProfileFileVersions', 'Profile file versions');
  const ref = useRef<BsEnterpriseGridApi<BsEnterpriseGridRow>>(null),
    origin = useRef<HTMLElement | null>(null);
  const [state, setState] = useRetainedGridView(gridId, { entityTypeId: owner.entityTypeId, entityId: owner.entityId }),
    [columns, setColumns] = useState<BsEnterpriseColumnConfig[]>([]);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    record: DocumentLifecycle;
    action: string;
    operationId: string;
    versionId?: number;
  } | null>(null);
  const requests = useRef(new AbortController());
  useEffect(() => () => requests.current.abort(), []);
  useEffect(() => {
    if (!confirmation) return;
    return () => { requestAnimationFrame(() => origin.current?.focus()); };
  }, [confirmation]);
  const selected = state?.selectedRowIds.length === 1 ? state.selectedRowIds[0] : undefined;
  const row = selected
    ? ref.current
        ?.getRows()
        .find(
          (r) =>
            String(r[mode === 'versions' ? '85501' : mode === 'deleted' ? '84301' : '85801']) ===
            selected,
        )
    : undefined;
  const documentId = Number(row?.[mode === 'versions' ? '85502' : '84301']);
  const versionId = mode === 'versions' ? Number(row?.['85501']) : undefined;
  const profileId = Number(row?.['85806']);
  const kind = row?.['85805'];
  const mime = String(row?.[mode === 'profile' ? '85809' : '85507'] ?? '');
  const fileName = String(row?.[mode === 'profile' ? '85808' : '85506'] ?? '');
  const refresh = (configuration = false) => {
    ref.current?.clearSelection();
    if (configuration && ref.current?.refreshConfiguration) ref.current.refreshConfiguration();
    else ref.current?.refresh();
    setPreview(false);
    onChanged?.();
  };
  async function begin(action: string) {
    if (busy || !row) return;
    setBusy(true);
    setError('');
    origin.current = document.activeElement as HTMLElement;
    try {
      const record = await documentLifecycleApi.get(owner, documentId, requests.current.signal);
      setConfirmation({
        record,
        action,
        operationId: crypto.randomUUID(),
        versionId: action === 'restore-version' ? versionId : undefined,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      if (!requests.current.signal.aborted) feedback.failed(e);
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (!confirmation || busy) return;
    setBusy(true);
    setError('');
    try {
      const c = confirmation;
      await documentLifecycleApi.write(
        owner,
        c.record.documentId,
        c.action,
        c.record.rowVersion,
        c.operationId,
        c.versionId,
        requests.current.signal,
      );
      setConfirmation(null);
      feedback.success();
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      if (!requests.current.signal.aborted) feedback.failed(e);
    } finally {
      setBusy(false);
    }
  }
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (mode === 'profile') {
        const response = await accountFetch(`/api/employee-files/${profileId}/content`, { signal });
        if (!response.ok) throw Error(t('FileUnavailable', 'File content is unavailable.'));
        return response.blob();
      }
      if (!versionId) throw Error(t('SelectVersion', 'Select a version.'));
      return documentLifecycleApi.content(owner, versionId, signal);
    },
    [mode, profileId, versionId, owner.entityTypeId, owner.entityId, t],
  );
  async function download() {
    if (!row) return;
    setError('');
    try {
      const blob = await load(requests.current.signal);
      const url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      feedback.notify.info(t('FileDownloadPrepared', 'File download prepared.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      if (!requests.current.signal.aborted) feedback.failed(e);
    }
  }
  const actions = [
    ...(mode !== 'deleted'
      ? [
          {
            id: 'preview-retained',
            label: t('Preview', 'Preview'),
            disabled: !row || busy,
            onClick: () => setPreview(true),
          },
          {
            id: 'download-retained',
            label: t('Download', 'Download'),
            disabled: !row || busy,
            onClick: () => void download(),
          },
        ]
      : []),
    ...(mode === 'versions'
      ? [
          {
            id: 'restore-version',
            label: t('RestoreSelectedVersion', 'Restore selected version'),
            disabled: !row || !owner.canWrite || busy,
            onClick: () => void begin('restore-version'),
          },
          {
            id: 'delete-document',
            label: t('DeleteSelectedDocument', 'Delete selected document'),
            disabled: !row || !owner.canWrite || busy,
            onClick: () => void begin('delete'),
          },
        ]
      : []),
    ...(mode === 'deleted'
      ? [
          {
            id: 'restore-deleted',
            label: t('RestoreDocument', 'Restore document'),
            disabled: !row || !owner.canWrite || busy,
            onClick: () => void begin('restore'),
          },
        ]
      : []),
    ...(mode === 'profile'
      ? [
          {
            id: 'use-profile-version',
            label: t('UseVersionOnEmployeeSave', 'Use version on Employee Save'),
            disabled:
              !row ||
              !owner.canWrite ||
              busy ||
              !onProfileVersion ||
              (kind !== 'photo' && kind !== 'resume'),
            onClick: () => {
              if (kind === 'photo' || kind === 'resume') onProfileVersion?.(kind, profileId);
            },
          },
        ]
      : []),
    { id: 'refresh-retained', label: t('Refresh', 'Refresh'), disabled: busy, onClick: refresh },
  ];
  return (
    <BsSectionGrid
      title={title}
      sectionId={sectionId}
      appSectionId={appSectionId}
      rows={[]}
      readOnly
      collapsible
      defaultOpen={false}
      keepMounted
      renderToolbar={() => (
        <BsGridToolbar
          variant="section"
          title={title}
          gridRef={ref}
          state={state}
          columns={columns}
          allowEdit={false}
          allowExport={false}
          onAdd={() => {}}
          onEdit={() => {}}
          onDelete={() => {}}
          onRefresh={() => refresh(true)}
          toolbarActionIds={effectiveActions}
          sectionActions={filterRegisteredCustomActions(actions, retainedDocumentToolbarIds, effectiveActions)}
        />
      )}
      renderGrid={() => (
        <>
          {error && <p role="alert">{error}</p>}
          <BsDataGrid
            mode="gridId"
            gridId={gridId}
            contextIds={{ entityTypeId: owner.entityTypeId, entityId: owner.entityId }}
            gridRef={ref}
            gridState={state}
            onStateChange={(next) => {
              setState(next);
              setPreview(false);
            }}
            onColumnsReady={setColumns}
            fillViewport={false}
            config={{
              mode: 'server-pagination',
              pageSize: 10,
              density: 'compact',
              showToolbar: false,
              readOnly: true,
              showFooter: true,
            }}
          />
          {preview && row && mime && (mime === 'application/pdf' || mime.startsWith('image/')) && (
            <BsFilePreviewControl
              key={JSON.stringify([selected, owner.entityTypeId, owner.entityId])}
              controlType={mime === 'application/pdf' ? 'FPR' : 'IPR'}
              fileName={fileName}
              loadFile={load}
            />
          )}
          <BsDialogBox isOpen={Boolean(confirmation)} manageFocus
            title={t('ConfirmDocumentAction', 'Confirm document action')}
            message="" buttonConfig={[]}
            onClose={() => { if (!busy) setConfirmation(null); }}
            onConfirm={() => void confirm()}
          >
            <p>
              {confirmation?.record.title} —{' '}
              {t(
                confirmation?.action === 'delete'
                  ? 'DeleteDocumentAction'
                  : confirmation?.action === 'restore'
                    ? 'RestoreDocumentAction'
                    : 'RestoreDocumentVersionAction',
                confirmation?.action ?? '',
              )}
            </p>
            <BsButtonControl variant="primary" disabled={busy} onClick={() => void confirm()}>
              {t('Confirm', 'Confirm')}
            </BsButtonControl>
            <BsButtonControl
              variant="secondary"
              disabled={busy}
              onClick={() => setConfirmation(null)}
            >
              {t('Cancel', 'Cancel')}
            </BsButtonControl>
          </BsDialogBox>
        </>
      )}
    />
  );
}
