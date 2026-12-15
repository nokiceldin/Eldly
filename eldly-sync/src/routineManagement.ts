import { add, type Data, type Day, type Routine } from './engine';

export function endRoutines(data:Data,ids:ReadonlySet<string>,today:Day):Data {
  const end=add(today,-1);
  return {...data,routines:data.routines.map(r=>ids.has(r.id)&&!r.end?{...r,end}:r)};
}

export function restoreRoutines(data:Data,previous:Routine[],today:Day):Data {
  const end=add(today,-1), originals=new Map(previous.map(r=>[r.id,r]));
  return {...data,routines:data.routines.map(r=>{
    const original=originals.get(r.id);
    return original && r.end===end ? {...r,end:original.end} : r;
  })};
}
