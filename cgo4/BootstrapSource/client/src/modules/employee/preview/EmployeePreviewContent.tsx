import { BsButtonControl, BsRecordPreviewFields, BsRecordPreviewStatus, useBsMessages } from 'my-bs-controls';
import { useId } from 'react';
import { useEmployeePreviewModel } from './useEmployeePreviewModel';
import { employeeBasicFields } from './employeePreview.selectors';
import type { EmployeePreviewContext } from './employeePreview.types';
import './EmployeePreview.css';
/** Own this TSX to rearrange fields, sections, header or any other React content. */
export function EmployeePreviewContent({
  context,
  close,
}: {
  context: EmployeePreviewContext;
  close: () => void;
}) {
  const uiText = useBsMessages();
  const titleId = useId(),
    model = useEmployeePreviewModel(context.args),
    data = model.data;
  return (
    <article className="employee-preview bs-record-preview-body">
      <header>
        <h2 id={titleId}>{data?.title ?? 'Record preview'}</h2>
        <BsButtonControl variant="secondary" type="button" aria-label={uiText('ClosePreview', 'Close preview')} onClick={close}>
          {uiText('Close', 'Close')}
        </BsButtonControl>
      </header>
      {!data ? (
        <BsRecordPreviewStatus loading={model.loading} error={model.error} retry={model.retry} />
      ) : (
        <>
          {data.subtitle && <p className="bs-record-preview-subtitle">{data.subtitle}</p>}
          {data.sections.map((section) =>
            section.kind === 'fields' ? (
              <section key={section.key} aria-label={section.title}>
                {section.title && <h3>{section.title}</h3>}
                <BsRecordPreviewFields
                  fields={section.key === 'basic' ? employeeBasicFields(data) : section.fields}
                />
              </section>
            ) : (
              <section key={section.key} aria-label={section.title}>
                <p>{uiText('SectionUnavailable', 'Section unavailable.')}</p>
              </section>
            ),
          )}
        </>
      )}
      {context.onOpenRecord && (
        <BsButtonControl variant="primary"
          type="button"
          className="bs-record-preview-open"
          onClick={() => {
            context.onOpenRecord?.();
            close();
          }}
        >
          {uiText('OpenFullRecord', 'Open full record')}
        </BsButtonControl>
      )}
    </article>
  );
}
