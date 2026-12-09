import { useBsForm } from './useBsForm';
import type { BsFieldDefinition, BsFieldResult } from '../core/validation.types';
export function useBsFieldValidation(field:BsFieldDefinition,value:unknown,onValidationChange?:(result:BsFieldResult)=>void){
  const fieldName=field.fieldName??'field';
  const form=useBsForm({values:{[fieldName]:value},fields:[field],
    onValidationChange:result=>onValidationChange?.(result.fieldResults[fieldName]??{fieldName,isValid:true,issues:[],errors:[]})});
  return {form,result:form.result.fieldResults[fieldName],validate:()=>form.validateAll()};
}
