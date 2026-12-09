import type { BsSelectionBindings } from 'my-bs-controls';
import { useSchemaFormField } from 'my-bs-controls/forms';
import { SchemaEntityDropdown, SchemaEntityCombobox, SchemaEntityLookup } from './SchemaDropdownOptionsControls';
import { SchemaChoiceDropdown, SchemaChoiceCombobox } from '../choices/SchemaChoiceCombobox';

/** Stable renderer slots. The existing adapters supply explicit data to the original BS leaf;
 * only that leaf registers validation and writes form state. */
export const applicationSelectionBindings: BsSelectionBindings = {
  dropdown: function BoundDropdown(props) {
    const schema = useSchemaFormField(props.fieldName);
    if (!props.fieldName) throw Error('Missing dropdown fieldName');
    const bound = {...props, fieldName: props.fieldName};
    return schema?.ChoiceGroupId ? <SchemaChoiceDropdown {...bound}/> : <SchemaEntityDropdown {...bound}/>;
  },
  combobox: function BoundCombobox(props) {
    const schema = useSchemaFormField(props.fieldName);
    if (!props.fieldName) throw Error('Missing combobox fieldName');
    const bound = {...props, fieldName: props.fieldName};
    return schema?.ChoiceGroupId ? <SchemaChoiceCombobox {...bound}/> : <SchemaEntityCombobox {...bound}/>;
  },
  lookup: function BoundLookup(props) {
    if (!props.fieldName) throw Error('Missing lookup fieldName');
    return <SchemaEntityLookup {...props} fieldName={props.fieldName}/>;
  },
};
