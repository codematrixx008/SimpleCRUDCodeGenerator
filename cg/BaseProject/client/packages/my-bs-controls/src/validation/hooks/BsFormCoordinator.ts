import { revealSectionField } from './revealSectionField';
import { bsValidateModel } from '../core/validationEngine';
import { bsIssue, bsIssuesFromErrors, mergeErrorCollections, bsResult } from '../core/mergeErrorCollections';
import { bsFingerprint, bsNumeric, bsReadField, bsIsEmpty } from '../core/normalizeValue';
import { mergeFieldDefinitions } from '../core/mergeFieldDefinitions';
import type { BsFieldDefinition, BsIssue, BsSubmitOutcome, BsValidationOptions, BsValidationResult } from '../core/validation.types';
export interface UseBsFormOptions<T extends object> extends Omit<BsValidationOptions,'fields'> {
  values: T; getValues?: () => T; fields?: readonly BsFieldDefinition[]; recordKey?: unknown;
  onFieldChange?: (fieldName: any, value: any, meta?: any) => void;
  onValidSubmit?: (values:T)=>void|boolean|BsSubmitOutcome<T>|Promise<void|boolean|BsSubmitOutcome<T>>;
  onInvalidSubmit?: (result:BsValidationResult)=>void;
  onValidationChange?: (result:BsValidationResult)=>void;
  onSubmitError?: (error:unknown)=>void;
  revealField?: (fieldName:string)=>void|Promise<void>;
  validateOn?: 'blur'|'change'|'submit';
}
export interface BsFieldRegistration {
  definition:()=>BsFieldDefinition; focus?:()=>void; element?:()=>HTMLElement|null;
}
export class BsFormCoordinator<T extends object = Record<string,unknown>> {
  private registrations=new Map<object,BsFieldRegistration>();
  private listeners=new Set<()=>void>(); private version=0;
  private raw:Record<string,unknown>={}; private external:BsIssue[]=[];
  private evaluated=bsResult([]); private callbackSignature='';
  private pending:Promise<BsSubmitOutcome<T>>|null=null;
  private _options:UseBsFormOptions<T>;
  revision=0;
  attempted=false; changed=false; touched:Record<string,boolean>={};
  constructor(options:UseBsFormOptions<T>){
    this._options=options;
    this.revealField=this.revealField.bind(this);
    this.submit=this.submit.bind(this);
    this.validateAll=this.validateAll.bind(this);
    this.reset=this.reset.bind(this);
    this.setExternalErrors=this.setExternalErrors.bind(this);
  }
  setOptions(options:UseBsFormOptions<T>){
    if(!Object.is(this._options.recordKey,options.recordKey))this.reset(false);
    for(const [field,raw] of Object.entries(this.raw)){
      const next=bsReadField(options.values,field),number=bsNumeric(raw);
      if(!bsIsEmpty(next) && (number===undefined || !Object.is(number,bsNumeric(next))))delete this.raw[field];
    }
    this._options=options;
  }
  get options(){return this._options;}
  get submitting(){return this.pending!==null;}
  get result(){return this.evaluated;}
  get errors(){return Object.fromEntries(Object.entries(this.result.errors).filter(([field])=>this.attempted||this.touched[field]));}
  get allErrors(){return this.result.errors;}
  get errorList(){return this.result.errorList;}
  get isValid(){return this.result.isValid;}
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
  getSnapshot=()=>this.version;
  private notify(){this.version++;this.listeners.forEach(listener=>listener());}
  private publish(result:BsValidationResult,notify=true){
    this.evaluated=result;
    if(notify)this.notify();
    const signature=bsFingerprint(result);
    if(signature!==this.callbackSignature){
      this.callbackSignature=signature;this.options.onValidationChange?.(result);
    }
    return result;
  }
  register(token:object,registration:BsFieldRegistration){
    const registeredName=registration.definition().fieldName;
    this.registrations.set(token,registration);this.notify();
    return()=>{
      const old=this.registrations.get(token);
      this.registrations.delete(token);
      if(old?.definition().retainOnUnmount){
        const definition=old.definition();this.registrations.set(token,{definition:()=>definition});
      }
      if(registeredName&&!this.fields.some(field=>(field.fieldName??field.field??field.name)===registeredName)){
        this.external=this.external.filter(issue=>issue.field!==registeredName);delete this.raw[registeredName];delete this.touched[registeredName];
      }
      if(this.changed||this.attempted)this.validateAll();else this.notify();
    };
  }
  refresh(){if(this.changed||this.attempted||Object.keys(this.touched).length)this.validateAll();}
  get fields():BsFieldDefinition[]{
    return [...this.options.fields??[],...[...this.registrations.values()].map(r=>r.definition())];
  }
  definition(fieldName:string){
    try{return mergeFieldDefinitions(...this.fields.filter(f=>(f.fieldName??f.field??f.name)===fieldName))[0];}catch{return undefined;}
  }
  getValues():T{
    // Persist only the host-owned model. Rendered checkbox/number values may use
    // a different representation in legacy string-based editors.
    return {...(this.options.getValues?.()??this.options.values)} as T;
  }
  validateAll(values=this.getValues()):BsValidationResult{
    const fields=this.fields,controlValues:Record<string,unknown>={};
    try{
      for(const field of mergeFieldDefinitions(...fields)){
        const value=bsReadField(values,field.fieldName);
        if(field.kind==='checkbox' && (value==='true'||value==='false'))controlValues[field.fieldName]=value==='true';
        if(field.kind==='number' && typeof value==='string' && bsNumeric(value)!==undefined)controlValues[field.fieldName]=bsNumeric(value);
      }
    }catch{} // The evaluator reports configuration failures in the normalized result.
    const local=bsValidateModel(values,{...this.options,fields,rawValues:{...controlValues,...this.raw}});
    return this.publish(mergeErrorCollections(local.errorList,this.external));
  }
  /** Validate against the current draft and expose errors for just these fields. */
  validateFields(fieldNames: readonly string[], reveal = false): BsValidationResult {
    for (const fieldName of fieldNames) this.touched[fieldName] = true;
    const result = this.validateAll();
    const fields = new Set(fieldNames);
    const scoped = bsResult(result.errorList.filter(issue => issue.field !== undefined && fields.has(issue.field)));
    if (reveal) this.revealFirstError(scoped);
    return scoped;
  }
  change(fieldName:string,rawValue?:unknown,hasRaw=false){
    if(hasRaw)this.raw[fieldName]=rawValue;else delete this.raw[fieldName];
    this.external=this.external.filter(issue=>issue.field!==fieldName);
    this.revision++; this.changed=true;
    if(this.options.validateOn==='change')this.touched[fieldName]=true;
    return this.validateAll();
  }
  blur(fieldName:string){
    this.touched[fieldName]=true;
    if(this.options.validateOn!=='submit')this.validateAll();else this.notify();
  }
  setValue(fieldName:string,value:unknown,meta?:unknown){
    this.options.onFieldChange?.(fieldName,value,meta);
    return this.change(fieldName);
  }
  setExternalErrors(errors:Record<string,string>|readonly BsIssue[],options?:{revision?:number}){
    const issues=bsIssuesFromErrors(errors,'server').map(i=>({...i,revision:options?.revision}));
    if(options?.revision!==undefined && options.revision!==this.revision)return;
    this.external=issues;this.validateAll();
  }
  setFieldIssue(fieldName:string,message:string){
    this.external=this.external.filter(i=>i.field!==fieldName);
    this.external.push(bsIssue(fieldName,'selection',message));
    this.touched[fieldName]=true;this.validateAll();
  }
  reset(notify=true){
    this.revision++; this.raw={};this.external=[];this.touched={};this.attempted=false;this.changed=false;
    this.evaluated=bsResult([]);this.callbackSignature='';
    if(notify)this.notify();
    return true;
  }
  async revealField(fieldName: string) {
    const identity = this.options.recordKey;
    const revision = this.revision;
    const isCurrent = () => Object.is(identity, this.options.recordKey) && revision === this.revision;
    await this.options.revealField?.(fieldName);
    if (!isCurrent() || typeof document === 'undefined') return;
    // Use only this coordinator's registrations or an explicitly registered ID.
    const registered = [...this.registrations.values()].find(r =>
      r.definition().fieldName === fieldName && r.element?.()?.isConnected);
    const id = this.definition(fieldName)?.id;
    const target = registered?.element?.() ?? (id ? document.getElementById(id) : null);
    if (!target || !await revealSectionField(target, isCurrent)) return;
    if (!isCurrent()) return;
    if (registered?.focus) registered.focus();
    else target.focus();
  }
  private revealFirstError(result: BsValidationResult) {
    const first = result.errorList.find(issue => issue.field && issue.severity === 'error')?.field;
    if (first) void this.revealField(first);
  }
  submit(overrides?:{values?:T;onValidSubmit?:UseBsFormOptions<T>['onValidSubmit']}):Promise<BsSubmitOutcome<T>>{
    if(this.pending)return this.pending;
    this.external=this.external.filter(issue=>issue.origin!=='server');
    this.attempted=true;
    const values=overrides?.values??this.getValues(),result=this.validateAll(values);
    if(!result.isValid){
      this.options.onInvalidSubmit?.(result);
      this.revealFirstError(result);
      return Promise.resolve({ok:false,errors:result.errorList});
    }
    const callback=overrides?.onValidSubmit??this.options.onValidSubmit;
    const identity=this.options.recordKey,revision=this.revision;
    // Reserve the gate before entering user persistence, including synchronous callbacks.
    this.pending=Promise.resolve().then(async()=>{
      try{
        const saved=await callback?.(values);
        if(saved===false || saved && typeof saved==='object' && !saved.ok){
          if(saved && typeof saved==='object' && Object.is(identity,this.options.recordKey) && revision===this.revision && saved.errors)this.setExternalErrors(saved.errors);
          return saved && typeof saved==='object'?saved:{ok:false as const};
        }
        return saved && typeof saved==='object'?saved:{ok:true as const,values};
      }catch(error){this.options.onSubmitError?.(error);return {ok:false as const,reason:String(error)};}
    }).finally(()=>{this.pending=null;this.notify();});
    this.notify();return this.pending;
  }
}
