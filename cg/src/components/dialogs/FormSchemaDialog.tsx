import WorkspaceSyncPanel from '../changeManagement/WorkspaceSyncPanel';
import { useEffect, useState } from 'react';
import { generationApi } from '../../api/generationApi';
import { downloadBlob } from '../../lib/download';
import type { GeneratedArtifact, GenerationArtifactType } from '../../models/generation/Generation';
import { getApiFailure } from '../../util/httpClient';
import Modal from '../ui/Modal';
import GeneratedCodeDiff from '../changeManagement/GeneratedCodeDiff';

export interface FormSchemaSelection {
  pageId: number;
  tabId: number;
  layoutId?: number;
  relatedSection?: boolean;
  revision: string;
  artifact?: GenerationArtifactType;
}

export default function FormSchemaDialog({
  selection,
  onClose,
}: {
  selection: FormSchemaSelection | null;
  onClose: () => void;
}) {
  const [result, setResult] = useState<GeneratedArtifact | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<'generated' | 'original' | 'compare'>('generated');

  useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();
    setResult(null);
    setError('');
    setLoading(true);
    setView('generated');
    const request = selection.layoutId ? generationApi.previewDesign({ pageId: selection.pageId,
      layoutId: selection.layoutId, expectedRevision: selection.revision, relatedSection: selection.relatedSection }, selection.artifact === 'FormSchema', controller.signal)
      : generationApi.preview({ pageId: selection.pageId, childTabId: selection.tabId, expectedRevision: selection.revision }, controller.signal, selection.artifact);
    request
      .then((artifact) => {
        if (!controller.signal.aborted) setResult(artifact);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(getApiFailure(failure).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [selection]);

  if (!selection) return null;
  const gridReview = selection.artifact === 'GridSchema';
  const title = gridReview ? 'Preview Grid Schema (Review Only)' : selection.relatedSection ? 'Generate Related Section' :
    selection.artifact === 'ReactDetail'
      ? 'Generate React Detail Page'
      : selection.artifact === 'ReactList'
        ? 'Generate React List Page'
        : selection.artifact === 'TypeScriptModel'
          ? 'Generate TypeScript Model'
          : selection.artifact === 'FormTsx'
            ? 'Generate Form TSX'
            : 'Generate Form Schema';
  const downloadLabel = gridReview ? 'Download Grid Metadata JSON' :
    selection.artifact === 'ReactDetail'
      ? 'Download Detail Page'
      : selection.artifact === 'ReactList'
        ? 'Download List Page'
        : selection.artifact === 'TypeScriptModel'
          ? 'Download Model'
          : selection.artifact === 'FormTsx'
            ? 'Download Form'
            : 'Download Schema';
  function download() {
    if (!result) return;
    const filename = result.relativePath.split('/').pop()!;
    downloadBlob(filename, new Blob([result.content], { type: 'text/plain;charset=utf-8' }));
  }
  return (
    <Modal labelId="generated-schema-title" onClose={onClose}>
      <div className="modal-head">
        <div>
          <h3 id="generated-schema-title">{title}</h3>
          {result && (
            <p>
              {result.relativePath} · {result.fieldCount}{' '}
              {(gridReview || selection.artifact === 'ReactList') ? 'grid columns (runtime)' : 'fields'}
            </p>
          )}
        </div>
      </div>
      <div className="dialog-body" style={{ flex: 1 }}>
        {loading && <p role="status">Generating from committed metadata…</p>}
        {error && (
          <p role="alert" className="ws-error">
            {error}
          </p>
        )}
        {result && (
          <>
            <div className="row" role="group" aria-label="Source comparison">
              {(gridReview ? (['generated'] as const) : (['generated', 'original', 'compare'] as const)).map((item) => (
                <button
                  key={item}
                  className="btn"
                  aria-pressed={view === item}
                  onClick={() => setView(item)}
                >
                  {item === 'generated'
                    ? 'Generated'
                    : item === 'original'
                      ? 'Original'
                      : 'Compare'}
                </button>
              ))}
            </div>
            {result.diagnostics.map((diagnostic, index) => (
              <p key={`${diagnostic.code}-${index}`} role="status">
                {diagnostic.message}
              </p>
            ))}
            {view === 'compare' ? (
              <GeneratedCodeDiff
                original={result.originalContent ?? ''}
                generated={result.content}
              />
            ) : (
              <pre className="form-schema-code" tabIndex={0}>
                {view === 'original' ? result.originalContent : result.content}
              </pre>
            )}
          </>
        )}
        {!!selection.layoutId && result && !error && (
          <WorkspaceSyncPanel disabled={loading} generation={{
            design: { pageId: selection.pageId, layoutId: selection.layoutId, expectedRevision: selection.revision, relatedSection: selection.relatedSection },
            modules: [], artifactTypes: ['FormSchema', 'FormTsx'], outputMode: 'GeneratedFilesOnly', includeRelocationDependencies: false,
          }} />
        )}
        {!gridReview && !selection.layoutId && (selection.pageId === 1700 || selection.pageId === 1100) && (
          <WorkspaceSyncPanel
            disabled={loading}
            generation={{
              modules: [
                {
                  moduleId: selection.pageId === 1700 ? 'countries' : 'departments',
                  pageId: selection.pageId,
                  expectedRevision: selection.revision,
                },
              ],
              artifactTypes: [selection.artifact ?? 'FormSchema'],
              outputMode: 'GeneratedFilesOnly',
              includeRelocationDependencies: true,
            }}
          />
        )}
      </div>
      <div className="modal-foot">
        <button className="btn" onClick={onClose}>
          Close
        </button>
        <button className="btn primary" onClick={download} disabled={!result || loading}>
          {downloadLabel}
        </button>
      </div>
    </Modal>
  );
}
