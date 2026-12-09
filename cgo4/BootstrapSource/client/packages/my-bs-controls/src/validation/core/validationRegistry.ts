import { isTimeOnlyValue, readInstant, readOffsetlessDateTime } from '../../components/controls/shared/temporalFormatting';
import { isExactDecimal, isSignedBigInt64 } from '../../components/controls/shared/exactNumericFormatting';
import { getBsDateRangeError } from '../../components/controls/shared/dateRange';
import { isPhoneText } from '../../components/controls/shared/phoneFormatting';
import type { BsValidationRegistry, BsValidator } from './validation.types';
import { bsDateOnly, bsIsEmpty, bsNumeric, bsReadField } from './normalizeValue';
import { bsValidationMessages as messages, bsFormatValidationMessage as format } from './validation.messages';
const message = (key: keyof typeof messages, context: Parameters<BsValidator['validate']>[0]) =>
  format(messages[key], { ...context.args, label: context.label });
const finite = (key: string, integer = false): BsValidator['configure'] => args =>
  typeof args[key] !== 'number' || !Number.isFinite(args[key]) || (integer && (!Number.isSafeInteger(args[key]) || args[key] < 0))
    ? `${key} must be ${integer ? 'a nonnegative integer' : 'finite'}` : undefined;
const dateBound = (key: string): BsValidator['configure'] => args => bsDateOnly(args[key]) ? undefined : `${key} must be a valid date`;
const validDateTime = (value: unknown, basis?: string) => {
  if (basis === 'instant') return readInstant(value)?.getTime();
  if (basis === 'local') return readOffsetlessDateTime(value)?.getTime();
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value) ||
      !bsDateOnly(value.slice(0,10))) return undefined;
  const parts = /T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(value)!;
  if (+parts[1]>23 || +parts[2]>59 || +(parts[3]??0)>59) return undefined;
  const parsed = Date.parse(value); return Number.isFinite(parsed) ? parsed : undefined;
};
export const bsValidationRegistry: BsValidationRegistry = Object.freeze({
  required: { validateEmpty: true, validate: c => (c.richText?.isEmpty ?? bsIsEmpty(c.value)) ? message('required',c) : undefined },
  mustBeTrue: { validateEmpty: true, validate: c => c.value===true ? undefined : message('mustBeTrue',c) },
  numberType: { validate: c => typeof c.value==='number' && Number.isFinite(c.value) ? undefined : message('numberType',c) },
  booleanType: { validateEmpty: true, validate: c => typeof c.value==='boolean' ? undefined : message('booleanType',c) },
  numeric: { validate: c => bsNumeric(c.value)===undefined ? message('numeric',c) : undefined },
  integer: { validate: c => {
    if (!/^-?\d+$/.test(String(c.value).trim())) return message('integer',c);
    return Number.isSafeInteger(Number(c.value)) ? undefined : message('safeInteger',c);
  } },
  signedBigInt64: {
    validateEmpty: true,
    validate: c => c.value == null || c.value === '' || isSignedBigInt64(c.value)
      ? undefined : message('signedBigInt64', c),
  },
  exactDecimal: {
    configure: finite('scale', true),
    validate: c => isExactDecimal(c.value, c.args.scale) ? undefined : message('exactDecimal', c),
  },
  jsonObjectOrArray: {
    validateEmpty: true,
    validate: c => {
      if (c.value == null || c.value === '') return;
      if (typeof c.value === 'string') {
        try {
          const parsed: unknown = JSON.parse(c.value);
          if (parsed !== null && typeof parsed === 'object') return;
        } catch {
          // Invalid JSON falls through to the field error.
        }
      }
      return message('jsonObjectOrArray', c);
    },
  },
  min: { configure: finite('min'), validate: c => {
    const n=bsNumeric(c.value); return n===undefined ? message('numeric',c) : n<c.args.min ? message('min',c) : undefined;
  } },
  max: { configure: finite('max'), validate: c => {
    const n=bsNumeric(c.value); return n===undefined ? message('numeric',c) : n>c.args.max ? message('max',c) : undefined;
  } },
  minLength: { configure: finite('min',true), validate: c => (c.richText?.characterCount ?? String(c.value).length)<c.args.min ? message('minLength',c) : undefined },
  maxLength: { configure: finite('max',true), validate: c => (c.richText?.characterCount ?? String(c.value).length)>c.args.max ? message('maxLength',c) : undefined },
  pattern: { configure: a => {
    if (typeof a.pattern!=='string' && !(a.pattern instanceof RegExp)) return 'pattern is required';
    try { new RegExp(a.pattern instanceof RegExp ? a.pattern.source : a.pattern,a.flags??(a.pattern instanceof RegExp?a.pattern.flags:'')); } catch { return 'invalid regular expression'; }
  }, validate: c => {
    const p=c.args.pattern, re=new RegExp(p instanceof RegExp?p.source:p,c.args.flags??(p instanceof RegExp?p.flags:''));
    return re.test(String(c.value).trim()) ? undefined : message('pattern',c);
  } },
  email: { validate: c => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.value)) ? undefined : message('email',c) },
  phone: { validate: c => isPhoneText(c.value) ? undefined : message('phone', c) },
  url: { validate: c => { try { const url=new URL(String(c.value)); if (/^https?:$/.test(url.protocol)) return; } catch {} return `${c.label} must be a valid web address.`; } },
  dateRange: {
    validateEmpty: true,
    validate: context => {
      const error = getBsDateRangeError(context.value, context.args.required);
      if (error === 'required') return message('required', context);
      if (error) return message('dateRange', context);
    },
  },
  validDate: { validate: c => bsDateOnly(c.value) ? undefined : message('validDate',c) },
  validTime: { validate: c => isTimeOnlyValue(c.value) ? undefined : message('validTime', c) },
  dateNotFuture: { validate: c => !bsDateOnly(c.value) ? message('validDate',c) : bsDateOnly(c.value)>bsDateOnly(c.today()) ? message('dateNotFuture',c) : undefined },
  minDate: { configure: dateBound('min'), validate: c => bsDateOnly(c.value)<bsDateOnly(c.args.min) ? `${c.label} must be on or after ${bsDateOnly(c.args.min)}.` : undefined },
  maxDate: { configure: dateBound('max'), validate: c => bsDateOnly(c.value)>bsDateOnly(c.args.max) ? `${c.label} must be on or before ${bsDateOnly(c.args.max)}.` : undefined },
  includeDates: { configure: a=>Array.isArray(a.dates)&&a.dates.every((d:unknown)=>bsDateOnly(d))?undefined:'dates must be valid',
    validate: c=>c.args.dates.some((d:unknown)=>bsDateOnly(d)===bsDateOnly(c.value))?undefined:'This date is not available' },
  excludeDates: { configure: a=>Array.isArray(a.dates)&&a.dates.every((d:unknown)=>bsDateOnly(d))?undefined:'dates must be valid',
    validate: c=>c.args.dates.some((d:unknown)=>bsDateOnly(d)===bsDateOnly(c.value))?'This date is not allowed':undefined },
  filterDate: { configure: a=>typeof a.filter==='function'?undefined:'filter must be a function',
    validate: c=>c.args.filter(new Date(bsDateOnly(c.value)+'T00:00:00'))?undefined:'This date is not allowed' },
  dateTime: { validate: c=>validDateTime(c.value,c.args.basis)===undefined?`${c.label} must be a valid date and time.`:undefined },
  minDateTime: { configure:a=>validDateTime(a.min,a.basis)===undefined?'min must be a valid date and time':undefined,
    validate:c=>validDateTime(c.value,c.args.basis)===undefined?`${c.label} must be a valid date and time.`:validDateTime(c.value,c.args.basis)!<validDateTime(c.args.min,c.args.basis)!?`${c.label} is earlier than allowed.`:undefined },
  maxDateTime: { configure:a=>validDateTime(a.max,a.basis)===undefined?'max must be a valid date and time':undefined,
    validate:c=>validDateTime(c.value,c.args.basis)===undefined?`${c.label} must be a valid date and time.`:validDateTime(c.value,c.args.basis)!>validDateTime(c.args.max,c.args.basis)!?`${c.label} is later than allowed.`:undefined },
  equalToField: { configure:a=>typeof a.field==='string'&&a.field?undefined:'target field is required',
    validate:c=>Object.is(c.value,bsReadField(c.values,c.args.field))?undefined:message('equalToField',c) },
  fileType: { configure:a=>typeof a.accept==='string'?undefined:'accept must be a string', validate:c=>{
    const file=c.value as any; if (!file?.name || !file?.type) return;
    const accepts=String(c.args.accept).split(',').map(t=>t.trim().toLowerCase()).filter(Boolean);
    return !accepts.length || accepts.some(t=>t==='*/*'||(t[0]==='.'?String(file.name).toLowerCase().endsWith(t):t.endsWith('/*')?String(file.type).startsWith(t.slice(0,-1)):file.type===t))
      ? undefined : `File type is not allowed: ${file.name}`;
  } },
  fileSize: { configure:finite('max'), validate:c=>typeof c.value==='object' && c.value && (c.value as any).size>c.args.max && c.args.max>0?`File is too large. Maximum allowed size is ${c.args.max} bytes.`:undefined },
});
export function bsExtendValidationRegistry(base: BsValidationRegistry, extension: BsValidationRegistry): BsValidationRegistry {
  for (const key of Object.keys(extension)) if (Object.prototype.hasOwnProperty.call(base,key)) throw new Error(`Validation rule already registered: ${key}`);
  return Object.freeze({...base,...extension});
}
