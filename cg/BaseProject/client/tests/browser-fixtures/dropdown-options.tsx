import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BsButtonControl, BsComboboxControl, BsDropdownControl } from 'my-bs-controls';

const sample = [{ value: '1', label: 'Accounts' }, { value: '2', label: 'Engineering' }];
function Fixture() {
    const [dropdown, setDropdown] = useState('');
    const [combo, setCombo] = useState('');
    return <main style={{ maxWidth: 600, margin: 24 }}>
        <BsDropdownControl label="Regular" options={sample} searchable/>
        <BsDropdownControl label="Server-owned search" options={sample} searchable searchMode="external"/>
        <BsDropdownControl label="Custom dropdown" value={dropdown} options={[]} onChange={value => { if (typeof value === 'string') setDropdown(value); }}
            renderDropdownContent={context => <div>
                {sample.map(item => <BsButtonControl key={item.value} type="button" onClick={() => context.select(item)}>{item.label}</BsButtonControl>)}
                <BsButtonControl type="button" onClick={context.close}>Cancel</BsButtonControl>
            </div>}/>
        <BsComboboxControl label="Custom combo" value={combo} options={[]} onChange={setCombo}
            renderDropdownContent={context => <div>
                {sample.filter(item => item.label.toLowerCase().includes(context.searchText.toLowerCase())).map(item =>
                    <BsButtonControl key={item.value} type="button" onClick={() => context.select(item)}>{item.label}</BsButtonControl>)}
                <BsButtonControl type="button" onClick={context.close}>Cancel</BsButtonControl>
            </div>}/>
        <output data-testid="selected">{JSON.stringify({ dropdown, combo })}</output>
    </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
