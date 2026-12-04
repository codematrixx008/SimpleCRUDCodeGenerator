import { useBsNotify } from 'my-bs-controls';
import { useEffect, useRef, useState } from 'react';
import {
  BsButtonControl,
  BsFileUploadControl,
  useBsMessages,
  useBsPageContext,
  useBsPendingPage,
} from 'my-bs-controls';
import type { OwnedSectionOwner } from '../../../framework/sections/ownedSection.types';
import { documentLifecycleApi } from '../data/documentLifecycle.api';
interface Item {
  id: string;
  file: File;
  state: 'queued' | 'uploading' | 'succeeded' | 'failed';
  progress: number;
  message?: string;
}
export function DocumentUploadQueue({
  owner,
  onUploaded,
}: {
  owner: OwnedSectionOwner;
  onUploaded: () => void;
}) {
  const notify = useBsNotify();
  const t = useBsMessages(),
    page = useBsPageContext();
  const [items, setItems] = useState<Item[]>([]),
    [error, setError] = useState('');
  const request = useRef<AbortController | null>(null),
    busy = useRef(false);
  useEffect(() => () => request.current?.abort(), [owner.entityTypeId, owner.entityId]);
  const change = (id: string, value: Partial<Item>) =>
    setItems((old) => old.map((x) => (x.id === id ? { ...x, ...value } : x)));
  useBsPendingPage(
    page.scopeKey,
    {
      isDirty: () => busy.current || items.some((x) => x.state !== 'succeeded'),
      save: () => false,
      discard: () => {
        request.current?.abort();
        setItems([]);
        return true;
      },
    },
    true,
  );
  async function upload() {
    if (busy.current) return;
    busy.current = true;
    setError('');
    const controller = new AbortController();
    request.current = controller;
    let succeeded = 0, failed = 0;
    try {
      for (const item of items.filter((x) => x.state !== 'succeeded')) {
        if (controller.signal.aborted) break;
        change(item.id, { state: 'uploading', message: undefined, progress: 0 });
        try {
          const result = await documentLifecycleApi.upload(
            owner,
            item.file,
            item.id,
            (progress) => change(item.id, { progress }),
            controller.signal,
          );
          if (!controller.signal.aborted) {
            if (result.status === 'succeeded') succeeded++; else failed++;
            change(item.id, {
              state: result.status,
              progress: result.status === 'succeeded' ? 100 : item.progress,
              message: result.message,
            });
          }
        } catch (issue) {
          if (!controller.signal.aborted) failed++;
          change(item.id, {
            state: 'failed',
            message: issue instanceof Error ? issue.message : String(issue),
          });
          if (controller.signal.aborted) break;
        }
      }
    } finally {
      busy.current = false;
      if (!controller.signal.aborted) {
        if (succeeded || failed) {
          const message = t('UploadOutcomeCount', '{{succeeded}} uploaded; {{failed}} failed.', { succeeded, failed });
          (failed ? (succeeded ? notify.warning : notify.error) : notify.success)(message);
        }
        onUploaded();
      }
      setItems((old) =>
        old.map((x) =>
          x.state === 'uploading'
            ? {
                ...x,
                state: 'failed',
                message: t('UploadInterrupted', 'Upload interrupted. Retry failed files.'),
              }
            : x,
        ),
      );
    }
  }
  return (
    <div
      className="bs-owned-record-actions"
      aria-label={t('MultipleFileUpload', 'Multiple file upload')}
    >
      <BsFileUploadControl
        controlType="DRZ"
        label={t('AddDocuments', 'Add documents')}
        multiple
        maxFiles={5}
        maxSizeBytes={10 * 1024 * 1024}
        accept=".pdf,.png,.jpg,.jpeg"
        disabled={!owner.canWrite || busy.current}
        onRejected={setError}
        onFilesChange={(files) => {
          setError('');
          if (items.some((x) => x.state !== 'succeeded')) {
            setError(t('FinishCurrentUpload', 'Finish or clear the current queue first.'));
            return;
          }
          setItems(
            files.map((file) => ({ id: crypto.randomUUID(), file, state: 'queued', progress: 0 })),
          );
        }}
      />
      {error && <p role="alert">{error}</p>}
      {items.length > 0 && (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              {item.file.name} —{' '}
              {t(
                (
                  {
                    queued: 'UploadQueued',
                    uploading: 'UploadTransferring',
                    succeeded: 'UploadSucceeded',
                    failed: 'UploadFailed',
                  } as const
                )[item.state],
                item.state,
              )}{' '}
              <progress aria-label={item.file.name} max={100} value={item.progress} />
              {item.progress}% {item.message && <span role="alert">{item.message}</span>}
            </li>
          ))}
        </ul>
      )}
      <BsButtonControl variant="primary"
        disabled={!owner.canWrite || busy.current || !items.some((x) => x.state !== 'succeeded')}
        onClick={() => void upload()}
      >
        {t('UploadOrRetryFailed', 'Upload / Retry failed files')}
      </BsButtonControl>
      <BsButtonControl
        variant="secondary"
        disabled={!busy.current}
        onClick={() => request.current?.abort()}
      >
        {t('CancelUpload', 'Cancel upload')}
      </BsButtonControl>
      <BsButtonControl
        variant="secondary"
        disabled={busy.current || !items.length}
        onClick={() => setItems([])}
      >
        {t('ClearQueue', 'Clear queue')}
      </BsButtonControl>
    </div>
  );
}
