/** Pure chooser operations. All changes stay in the dialog draft until Apply. */
export type BsChooserId = string | number;
export type BsChooserCheckState = 'none' | 'mixed' | 'all';

export function bsChooserCheckState<T extends BsChooserId>(selected:readonly T[], eligible:readonly T[]):BsChooserCheckState {
  if(!eligible.length) return 'none';
  const chosen=new Set(selected);
  const count=eligible.filter(id=>chosen.has(id)).length;
  return count===0?'none':count===eligible.length?'all':'mixed';
}
export function bsChooserBulk<T extends BsChooserId>(order:readonly T[], ids:readonly T[], checked:boolean):T[]{
  const affected=new Set(ids);
  return checked?[...new Set([...order,...ids])]:order.filter(id=>!affected.has(id));
}
/** Move each marked item one adjacent position, keeping marked items in source order. */
export function bsChooserStep<T extends BsChooserId>(order:readonly T[], marked:readonly T[], direction:-1|1):T[]{
  const a=[...order], selected=new Set(marked);
  if(direction===-1){
    for(let i=1;i<a.length;i++) if(selected.has(a[i])&&!selected.has(a[i-1]))[a[i-1],a[i]]=[a[i],a[i-1]];
  }else{
    for(let i=a.length-2;i>=0;i--) if(selected.has(a[i])&&!selected.has(a[i+1]))[a[i],a[i+1]]=[a[i+1],a[i]];
  }
  return a;
}
/** A marked drag carries all marked rows (including nonadjacent ones). An unmarked drag carries only itself. */
export function bsChooserDragGroup<T extends BsChooserId>(order:readonly T[],marked:readonly T[],dragged:T):T[]{
  if(!order.includes(dragged))return [];
  const selected=new Set(marked);
  return selected.has(dragged)?order.filter(id=>selected.has(id)):[dragged];
}
/** Insert the dragged set before or after a non-dragged target, preserving its original relative order. */
export function bsChooserDrop<T extends BsChooserId>(order:readonly T[], group:readonly T[], target:T, side:'before'|'after'):T[]{
  const dragged=new Set(group);
  if(!group.length||dragged.has(target)||!order.includes(target))return [...order];
  const moving=order.filter(id=>dragged.has(id));
  const remaining=order.filter(id=>!dragged.has(id));
  const at=remaining.indexOf(target)+(side==='after'?1:0);
  return [...remaining.slice(0,at),...moving,...remaining.slice(at)];
}
