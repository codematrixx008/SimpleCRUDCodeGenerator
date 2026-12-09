import { BsButtonControl } from 'my-bs-controls';
import { useState } from 'react';
import {
  BsComboboxControl, BsDropdownControl, BsEntityLookupControl, BsEntityLookupProvider,
  type BsLookupSelection, type BsOptionColumn,
} from 'my-bs-controls';

const columns = [
  { key: 'code', header: 'Code', searchable: true },
  { key: 'label', header: 'Name' },
] satisfies BsOptionColumn[];
const entries = [
  { value: '1', label: 'Alpha', cells: { code: 'A-10' } },
  { value: '2', label: 'Blocked', cells: { code: 'B-20' }, disabled: true },
  { value: '3', label: 'Gamma', cells: { code: 'G-30' } },
];
const clientItems = entries.map(entry => ({ id: Number(entry.value), text: entry.label, cells: entry.cells, disabled: entry.disabled }));
const legacyLoad = async () => clientItems;
const groups = [{ label: 'First group', options: entries.slice(0, 2) }, { label: 'Second group', options: entries.slice(2) }];

export function Component() {
  const [combo, setCombo] = useState('');
  const [single, setSingle] = useState('');
  const [multiple, setMultiple] = useState<string[]>([]);
  const [plain, setPlain] = useState('');
  const [client, setClient] = useState<BsLookupSelection>('');
  const [added, setAdded] = useState('');
  const [addableOptions, setAddableOptions] = useState(entries);
  const [addableValue, setAddableValue] = useState('');
  const [managed, setManaged] = useState(false);
  return <main style={{ maxWidth: 680, padding: 16 }}>
    <h1>Multi-column dropdown review</h1>
    <p>Open an arrow to compare the table popups. The magnifier on a lookup opens its Browse dialog.</p>
    <h2>Combobox and dropdown</h2>
    <BsComboboxControl label="Editable combobox" options={entries} popupColumns={columns}
      value={combo} onChange={setCombo} trailingAction={<BsButtonControl variant="secondary" type="button" onClick={() => setManaged(true)}>Manage choices</BsButtonControl>} />
    <output id="combo-value">{combo}</output><output id="manage-value">{String(managed)}</output>
    <BsDropdownControl label="Select only" options={groups} popupColumns={columns}
      value={single} onChange={value => setSingle(String(value))} />
    <output id="single-value">{single}</output>
    <BsDropdownControl label="Multi select" type="select2" options={groups} popupColumns={columns}
      value={multiple} maxSelection={2} onChange={value => setMultiple(value as string[])} />
    <output id="multi-value">{multiple.join(',')}</output>
    <BsDropdownControl label="Searchable dropdown" type="search" options={entries} popupColumns={columns} />
    <BsDropdownControl label="Inline autocomplete" type="autocomplete" searchableDropdown options={entries} popupColumns={columns} />
    <BsDropdownControl label="Addable dropdown" type="addable" options={addableOptions} popupColumns={columns}
      value={addableValue} onChange={value => setAddableValue(String(value))}
      onCreateOption={label => {
        setAdded(label);
        const value = label.toLowerCase().replace(/\s+/g, '-');
        setAddableOptions(current => current.some(option => option.value === value)
          ? current : [...current, { value, label, cells: { code: 'NEW' } }]);
      }} />
    <output id="added-value">{added}</output>
    <BsComboboxControl label="Read only" readOnly options={entries} popupColumns={columns} value="1" />
    <BsDropdownControl label="Disabled dropdown" disabled options={entries} popupColumns={columns} />
    <BsComboboxControl label="Original combobox" options={entries} value={plain} onChange={setPlain} />
    <output id="plain-value">{plain}</output>
    <h2>Entity lookup</h2>
    <BsEntityLookupProvider definitions={{
      local: { querySource: { mode: 'client', items: clientItems } },
      legacy: { load: legacyLoad },
    }}>
      <BsEntityLookupControl entityKey="local" label="Client lookup" popupColumns={columns} value={client} onChange={setClient} />
      <BsEntityLookupControl entityKey="legacy" label="Legacy lookup" popupColumns={columns} inputMode="combobox" />
    </BsEntityLookupProvider>
    <output id="client-value">{client}</output>
  </main>;
}
