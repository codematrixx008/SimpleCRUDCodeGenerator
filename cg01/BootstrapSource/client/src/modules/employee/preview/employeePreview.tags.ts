/** Invalidate this record across all backend/view/owner cache partitions after a write. */
export const previewRecordTag=(module:string,id:string|number)=>({type:'RecordPreview' as const,id:JSON.stringify([module,String(id)])});
