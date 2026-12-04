import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { BsButtonControl } from '../../basecontrol/BsButtonControl/BsButtonControl';
import { readTemporalKind } from '../../shared/temporalFormatting';
import { useBsFormatValue } from '../../shared/useBsFormatValue';
import type { BsRecordPreviewPopoverProps, BsPreviewField } from './types';
import './BsRecordPreview.css';

export function BsRecordPreviewFields({ fields }: { fields: readonly BsPreviewField[] }) {
  const { formatTemporal } = useBsFormatValue();
  return <dl>{fields.map(field => {
    const { value } = field;
    const kind = readTemporalKind(field.format);
    const display = value === null || value === '' ? '—'
      : field.format === 'boolean' && typeof value === 'boolean' ? (value ? 'Yes' : 'No')
      : (kind && formatTemporal(kind, value, 'en-US')) ?? String(value);
    return <div key={field.key}><dt>{field.label}</dt><dd>{display}</dd></div>;
  })}</dl>;
}

export function BsRecordPreviewStatus({ loading, error, retry }: {
  loading?: boolean; error?: { message: string } | null; retry?: () => void;
}) {
  const uiText = useBsMessages();
  if (loading) return <div role="status" aria-live="polite" className="bs-record-preview-loading">Loading preview…</div>;
  if (error) return <div role="alert"><p>{error.message}</p>{retry &&
    <BsButtonControl variant="secondary" type="button" onClick={retry}>{uiText('Retry', 'Retry')}</BsButtonControl>}</div>;
  return <p>{uiText('PreviewDetailsUnavailable', 'Preview details unavailable.')}</p>;
}

/** Safe text rendering; custom sections execute only a caller-registered renderer. */
export function BsRecordPreviewContent({data,loading,error,onRetry,onOpenRecord,customSectionRenderers}: Pick<BsRecordPreviewPopoverProps,'data'|'loading'|'error'|'onRetry'|'onOpenRecord'|'customSectionRenderers'>) {
  const uiText = useBsMessages();
  return <>
    {data?.dataMode === 'demo' && <span className="bs-record-preview-demo">Demo Preview</span>}
    {loading || error || !data || !data.sections.length ? <BsRecordPreviewStatus loading={loading} error={error} retry={onRetry}/>
      : <>{data.subtitle && <p className="bs-record-preview-subtitle">{data.subtitle}</p>}{data.sections.map(section => <section key={section.key} aria-label={section.title}>
        {section.title && <h3>{section.title}</h3>}
        {section.kind === 'fields' ? <BsRecordPreviewFields fields={section.fields}/>
          : customSectionRenderers?.[section.rendererKey]?.(section) ?? <p>{uiText("SectionUnavailable", "Section unavailable.")}</p>}
      </section>)}</>}
    {onOpenRecord && <button type="button" className="bs-record-preview-open" onClick={onOpenRecord}>{uiText("OpenFullRecord", "Open full record")}</button>}
  </>;
}
