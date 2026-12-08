/** One server-owned master table for EntityTypeId -> supported business type. */
export interface EntityTypeEntity {
 entityTypeId:number; entityTypeCode:string; entityTypeName:string; isActive:boolean;
 createdAtUtc:string; updatedAtUtc:string|null;
}
export interface EntityOwnerChoice {value:string;label:string;}
