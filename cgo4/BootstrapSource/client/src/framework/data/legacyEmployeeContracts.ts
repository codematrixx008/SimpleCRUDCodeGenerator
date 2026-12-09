/** Compatibility shapes for deprecated APP-level APIs; new Employee never uses this. */
export interface LegacyRelatedRecord { id:string; [key:string]:unknown }
export interface LegacyEmployeeRecord {
 id:string;fields:Record<string,string>;recordVersion?:string;createdAt?:string;modifiedAt?:string;
 gridDemo?:Record<string,unknown>;phones:LegacyRelatedRecord[];emails:LegacyRelatedRecord[];
 addresses:LegacyRelatedRecord[];household:LegacyRelatedRecord[];
}
