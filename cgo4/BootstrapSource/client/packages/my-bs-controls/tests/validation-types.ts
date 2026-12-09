import { bsCompatCompileValidation, bsExtendCompatValidationRegistry, bsCompatValidationRegistry } from '../src/validation';
import type { BsCompatRuleDescriptor, BsCompatRuleBase, BsCompatValidationRegistry } from '../src/validation';
bsCompatCompileValidation([{field:'age',label:'Age',validation:[{rule:'integerRange',min:0,max:120}]}]);
// @ts-expect-error typo must fail at compile time
bsCompatCompileValidation([{field:'email',label:'Email',validation:[{rule:'emali'}]}]);
// @ts-expect-error wrong argument name must fail at compile time
bsCompatCompileValidation([{field:'age',label:'Age',validation:[{rule:'integerRange',minimum:0}]}]);
// @ts-expect-error maxLength requires max
bsCompatCompileValidation([{field:'name',label:'Name',validation:[{rule:'maxLength'}]}]);
// @ts-expect-error numeric bounds must be numbers
bsCompatCompileValidation([{field:'age',label:'Age',validation:[{rule:'integerRange',max:'120'}]}]);
type OfficeCode = BsCompatRuleBase & {rule:'officeCode'; prefix:string};
const extension: BsCompatValidationRegistry<OfficeCode> = {
  officeCode: (rule,label) => ({value}) => String(value).startsWith(rule.prefix) ? undefined : `${label} has an invalid prefix.`,
};
const registry = bsExtendCompatValidationRegistry<BsCompatRuleDescriptor,OfficeCode>(bsCompatValidationRegistry,extension);
bsCompatCompileValidation<BsCompatRuleDescriptor | OfficeCode>([{field:'code',label:'Code',validation:[{rule:'officeCode',prefix:'PTS'}]}],registry);
// @ts-expect-error a custom rule is not available without its explicit registry
bsCompatCompileValidation([{field:'code',label:'Code',validation:[{rule:'officeCode',prefix:'PTS'}]}]);
