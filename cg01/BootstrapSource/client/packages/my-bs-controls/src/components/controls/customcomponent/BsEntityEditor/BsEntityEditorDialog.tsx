import { resolveBsAutoComplete, type BsAutoComplete } from '../../basecontrol/BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { useBsForm } from '../../../../validation/hooks/useBsForm';
import { BsFormProvider } from '../../../../validation/context/BsFormProvider';
import { BsControlProvider, useBsControlDefaults } from '../../basecontrol/BsCommon/BsControlConfig';
import { X } from 'lucide-react';
import { hasFormChanges } from 'my-bs-controls/navigation/core';
import { useBsPendingPage } from '../../../../page-framework/runtime/BsPageRuntime';
import { BsInputControl } from '../../basecontrol/BsInputControl/BsInputControl';
import { BsComboboxControl } from '../../basecontrol/BsComboboxControl/BsComboboxControl';
import { useBsShowValidationMessages } from '../../basecontrol/BsFieldScope/useBsShowValidationMessages';


export interface BsEditorField { name: string; label: string; choices?: readonly string[]; multiline?: boolean; required?: boolean; autoComplete?: BsAutoComplete }
export interface BsEditorSession {
  title: string; recordId?: string; sessionKey?: string | number; initial: Record<string, string>;
  onSave: (values: Record<string, string>) => void | boolean | Promise<void | boolean>;
}
export interface BsEditorFormProps {
  values: Record<string, string>; onChange: (name: string, value: string) => void;
  disabled?: boolean; errors?: Record<string, string>; showErrorMessages?: boolean;
}
export interface BsEntityEditorDialogProps {
  editor: BsEditorSession | null; fields: readonly BsEditorField[]; writable: boolean;
  Form?: import('react').ComponentType<BsEditorFormProps>; controlMode?: 'native' | 'controls'; idPrefix?: string;
  validate?: (values: Record<string, string>, editing: boolean) => Record<string, string>;
  onClose: () => void; onRequestClose?: () => Promise<boolean>; onAfterSave?: () => Promise<boolean>;
  onSaveError?: (error: unknown) => void; showErrorMessages?: boolean;
}
export function BsEntityEditorDialog({ editor, fields: allFields, Form, validate, writable, controlMode = 'native', idPrefix = 'bs-editor',
  onClose, onRequestClose, onAfterSave, onSaveError, showErrorMessages }: BsEntityEditorDialogProps) {
  const uiText = useBsMessages();
  const defaults = useBsControlDefaults();
  const showText = useBsShowValidationMessages(showErrorMessages);
  const requestClose = () => { if (onRequestClose) void onRequestClose(); else onClose(); };
  const [values, setValues] = useState<Record<string, string>>({});
  const valuesRef=useRef(values);valuesRef.current=values;
  const editable=(_field:string)=>writable;

  useEffect(() => {
    if (!editor) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') requestClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editor, onClose, onRequestClose]);
  const fields=allFields;
  const editorIdentity=editor?(editor.sessionKey??JSON.stringify([editor.title,editor.recordId??''])):null;
  const update = (name: string, value: string) => {
    const next = { ...valuesRef.current, [name]: value };
    valuesRef.current = next; setValues(next); validation.change(name);
  };
  const effective = () => {
    const next = { ...valuesRef.current };
    for (const field of allFields) if (field.choices && next[field.name] == null) next[field.name] = field.choices[0];
    return next;
  };
  const validation = useBsForm({
    values, getValues: effective, recordKey: editorIdentity,
    fields: allFields.map(field => ({ fieldName: field.name, label: field.label, required: field.required })),
    onFieldChange: update,
    validateForm: current => validate?.(current, Boolean(editor?.recordId)),
    onSubmitError: onSaveError,
    onValidSubmit: async current => {
      if (!editor || !writable) return false;
      const identity = editorIdentity, signature = JSON.stringify(valuesRef.current);
      const result = await editor.onSave(current);
      if (result === false || (onAfterSave && !await onAfterSave()) || JSON.stringify(valuesRef.current) !== signature || activeEditor.current !== identity) return false;
      onClose(); return true;
    },
  });
  const activeEditor = useRef(editorIdentity); activeEditor.current = editorIdentity;
  const saving = validation.submitting, errors = validation.errors;
  useEffect(() => { valuesRef.current = editor?.initial || {}; setValues(valuesRef.current); validation.reset(); }, [editorIdentity]);
  const saveValues = () => validation.submit().then(result => result.ok);
  useBsPendingPage('editor', {
    isDirty: () => Boolean(editor && (validation.submitting || hasFormChanges(editor.initial, values))),
    save: saveValues,
    discard: () => { if (validation.submitting) return false; onClose(); return true; },
  }, true);
  const save = (event: FormEvent) => { event.preventDefault(); void saveValues(); };
  if (!editor) return null;
  return <BsFormProvider form={validation}><BsControlProvider defaults={{fieldChrome:'standard'}}><div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) requestClose(); }}>
    <section className="editor-modal" role="dialog" aria-modal="true" aria-label={editor.title}>
      <div className="modal-heading"><strong>{editor.title}</strong><button className="icon-button" type="button" onClick={requestClose} aria-label={uiText("Close", "Close")}><X size={18}/></button></div>
      <form onSubmit={save} noValidate onBlurCapture={event => {
        const target = event.target as HTMLElement;
        const label = target.getAttribute('aria-label') ?? target.closest('label')?.querySelector('span')?.textContent;
        const field = fields.find(item => item.label === label);
        if (field) validation.blur(field.name);
      }}>
        <div className="modal-form-fields">
          {Form ? <Suspense fallback={<p>Loading form…</p>}><Form values={values} onChange={update} disabled={saving||!writable} errors={errors} showErrorMessages={showText} /></Suspense> : fields.map(field => controlMode === 'controls' ?
            <div className="modal-field bs-modal-field" key={field.name}>
              <label htmlFor={`${idPrefix}-${field.name}`}>{field.label}</label>
              <div className="bs-modal-control">
                {field.choices ?
                  <div className="bs-combo-shell">
                    <BsComboboxControl autoComplete={field.autoComplete} fieldName={field.name} disabled={saving||!editable(field.name)} id={`${idPrefix}-${field.name}`} aria-label={field.label}
                      layout="vertical" size="md" required={field.required} invalid={Boolean(errors[field.name])}
                      value={values[field.name] || field.choices[0] || ''}
                      options={field.choices.map(value => ({value, label: value === 'true' ? 'Yes' : value === 'false' ? 'No' : value}))}
                      fallbackLabel={values[field.name] || field.choices[0] || ''}
                      onChange={value => update(field.name, value)} clearable />
                  </div> :
                  <BsInputControl autoComplete={field.autoComplete} fieldName={field.name} disabled={saving||!editable(field.name)} id={`${idPrefix}-${field.name}`} aria-label={field.label}
                    layout="vertical" size="md" reserveMessageSpace={false} required={field.required}
                    invalid={Boolean(errors[field.name])} value={values[field.name] || ''}
                    onChange={event => update(field.name, event.target.value)}
                    clearable onClear={() => update(field.name, '')} /> }
                {showText && errors[field.name] && <span className="bs-field-error" role="alert">{errors[field.name]}</span>}
              </div>
            </div>
            : <label className="modal-field" key={field.name}><span>{field.label}</span>
            {field.multiline
              ? <textarea autoComplete={resolveBsAutoComplete(field.autoComplete, undefined, defaults.autoComplete)} aria-label={field.label} disabled={saving||!editable(field.name)} rows={4} value={values[field.name] || ''} required={field.required} aria-invalid={Boolean(errors[field.name])} aria-describedby={showText && errors[field.name] ? `gc-error-${field.name}` : undefined} onChange={e => update(field.name, e.target.value)} />
              : field.choices
                ? <select autoComplete={resolveBsAutoComplete(field.autoComplete, undefined, defaults.autoComplete)} aria-label={field.label} disabled={saving||!editable(field.name)} value={values[field.name] || field.choices[0]} required={field.required} aria-invalid={Boolean(errors[field.name])} aria-describedby={showText && errors[field.name] ? `gc-error-${field.name}` : undefined} onChange={e => update(field.name, e.target.value)}>
                  {field.choices.map(value => <option key={value} value={value}>{value === 'true' ? 'Yes' : value === 'false' ? 'No' : value}</option>)}
                </select>
                : <input autoComplete={resolveBsAutoComplete(field.autoComplete, undefined, defaults.autoComplete)} aria-label={field.label} disabled={saving||!editable(field.name)} required={field.required} aria-invalid={Boolean(errors[field.name])} aria-describedby={showText && errors[field.name] ? `gc-error-${field.name}` : undefined} value={values[field.name] || ''} onChange={e => update(field.name, e.target.value)} /> }
            {showText && errors[field.name] && <span className="bs-field-error" id={`gc-error-${field.name}`} role="alert">{errors[field.name]}</span>}
          </label>)}
          {!fields.length && <p>There are no editable fields for this record.</p>}
        </div>
        <div className="modal-actions"><button className="secondary-button" type="button" onClick={requestClose}>{uiText("Cancel", "Cancel")}</button><button className="primary-button" disabled={saving||!writable} type="submit">Save Changes</button></div>
      </form>
    </section>
  </div></BsControlProvider></BsFormProvider>;
}
