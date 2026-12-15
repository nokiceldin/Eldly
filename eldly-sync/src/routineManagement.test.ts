import { expect,it } from 'vitest';
import { empty,onDay,type Routine } from './engine';
import { endRoutines,restoreRoutines } from './routineManagement';
const today='2026-12-14';
const routine=(id:string):Routine=>({id,title:id,category:'',notes:'',start:'2026-12-01',frequency:'daily',weekdays:[],interval:1,paused:false,carry:false,important:false});
it('ends selected schedules together while retaining history and unselected schedules',()=>{
 const original={...empty(),routines:[routine('a'),routine('b'),routine('c')]};
 const next=endRoutines(original,new Set(['a','b']),today);
 expect(onDay(next,today,today).map(t=>t.routineId)).toEqual(['c']);
 expect(onDay(next,'2026-12-15',today).map(t=>t.routineId)).toEqual(['c']);
 expect(onDay(next,'2026-12-13',today)).toHaveLength(3);
 expect(original.routines.every(r=>!r.end)).toBe(true);
 expect(restoreRoutines(next,original.routines.slice(0,2),today)).toEqual(original);
});
it('undo preserves edits made after removal and does not resurrect a subsequently ended schedule',()=>{
 const previous=[routine('a'),routine('b')];
 const removed=endRoutines({...empty(),routines:previous},new Set(['a','b']),today);
 removed.routines=removed.routines.map(r=>r.id==='a'?{...r,title:'Renamed',paused:true}:{...r,end:'2026-12-10'});
 const restored=restoreRoutines(removed,previous,today);
 expect(restored.routines[0]).toMatchObject({title:'Renamed',paused:true,end:undefined});
 expect(restored.routines[1].end).toBe('2026-12-10');
});
it('ignores stale selections for schedules already ended on another device',()=>{
 const original={...empty(),routines:[{...routine('a'),end:'2026-12-01'}]};
 expect(endRoutines(original,new Set(['a','missing']),today)).toEqual(original);
});
