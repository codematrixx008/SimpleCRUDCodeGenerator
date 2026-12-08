import { useBsMessages, BsInputControl } from 'my-bs-controls';
import type { BsSearchFormProps } from 'my-bs-controls';
/** Reusable default form for simple collections; specialized modules may supply their own form. */
export default function CollectionSearchForm({ value, onChange, disabled }: BsSearchFormProps) {
  const text = useBsMessages();
  return <div className="bs-search-fields"><label>{text('SearchRecords', 'Search records')}<BsInputControl disabled={disabled} value={value.text ?? ''} onChange={e => onChange({ ...value, text: e.target.value })} placeholder={text('SearchRecords', 'Search records')}/></label></div>;
}
