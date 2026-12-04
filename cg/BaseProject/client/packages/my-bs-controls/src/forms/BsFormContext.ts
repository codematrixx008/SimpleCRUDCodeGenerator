import { createContext } from 'react';
import type React from 'react';
import type { BsFieldAdapter } from '../components/controls/basecontrol/BsCommon/BsFormBinding';
import type { BsFormCoordinator } from '../validation/hooks/BsFormCoordinator';
export interface BsFormContextValue {
  values: Record<string,unknown>; errors?:Record<string,React.ReactNode>;
  fieldAdapters?:Record<string,BsFieldAdapter<any,any>|undefined>;
  onFieldChange:(name:string,value:unknown,meta:any)=>void;
  onFieldBlur?:(name:string)=>void; idPrefix:string; instance:string; isCurrent:()=>boolean;
  form?:BsFormCoordinator<any>;
}
export const BsFormContext=createContext<BsFormContextValue|null>(null);
