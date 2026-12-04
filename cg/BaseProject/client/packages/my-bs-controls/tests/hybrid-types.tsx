import {BsFormProvider,BsInputControl,useBsForm,rule,bsValidateModel} from '../src';
const form=useBsForm({values:{lastName:''},onValidSubmit:async values=>({ok:true,values})});
const field=<BsInputControl fieldName="lastName" required autoValidate validationRules={[rule('minLength',{min:2})]}/>;
const managed=<BsFormProvider form={form}>{field}</BsFormProvider>;
const legacy=<BsFormProvider values={{lastName:''}} onFieldChange={(_key,value)=>{const text:string=value;void text;}}>{field}</BsFormProvider>;
// @ts-expect-error managed and legacy writers cannot be mixed
const mixed=<BsFormProvider form={form} values={{lastName:''}} onFieldChange={()=>{}}>{field}</BsFormProvider>;
// @ts-expect-error values must be an object
useBsForm({values:1});
bsValidateModel({lastName:''},{fields:[{fieldName:'lastName',required:true}]});
void managed;void legacy;void mixed;
