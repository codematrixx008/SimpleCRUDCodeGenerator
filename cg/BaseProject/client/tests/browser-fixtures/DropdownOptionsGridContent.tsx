import { BsDropdownControl, type DropdownOption } from 'my-bs-controls';
import { DepartmentSearchPopup } from '../../src/modules/departments/popups/DepartmentSearchPopup';

/** Authenticated application fixture only. Requires the existing GridId provider and a disposable DB. */
export function DropdownOptionsGridContent({ value, onChange }: {
    value: string;
    onChange: (value: string, option: DropdownOption) => void;
}) {
    return <BsDropdownControl label="Department picker fixture" value={value} options={[]}
        customPopupWidth={760}
        onChange={(next, option) => {
            if (typeof next === 'string' && !Array.isArray(option)) onChange(next, option);
        }}
        renderDropdownContent={context => <DepartmentSearchPopup
            currentValue={typeof context.currentValue === 'string' && context.currentValue ? Number(context.currentValue) : null}
            context={{}} onBusyChange={() => {}}
            onComplete={result => {
                if (result.status === 'selected') {
                    context.select({ value: String(result.item.value), label: result.item.displayText });
                } else context.close();
            }}/>} />;
}
