import {it,expect} from 'vitest';
import {empty,onDay,saveTask,saveTaskInput,type Task} from './engine';
import {validate} from './storage';
import {enabledTaskColors,popularTaskColors,setTaskColor,rememberTaskColor} from './taskColors';
import {flatten,inflate} from './sync/records';
const task:Task={id:'read',title:'Read (W)',scheduled:'2026-10-29',original:'2026-10-29',category:'School',notes:'Keep this',carry:true,important:false,order:1,color:'blue'};
it('enables the four colors for existing data and ranks only enabled colors by actual usage',()=>{
 expect(validate(empty())).toBe(true);expect(enabledTaskColors()).toEqual(['blue','green','yellow','red']);
 const data=rememberTaskColor(rememberTaskColor(empty(),'purple'),'purple');
 expect(popularTaskColors(data.taskColorSettings)[0]).toBe('blue');
 expect(popularTaskColors({...data.taskColorSettings,enabled:['blue','white']})).toEqual(['blue']);
 expect(popularTaskColors({enabled:[]})).toEqual([]);
});
it('keeps a weekly color on future, completed and moved occurrences without changing their task data',()=>{
 let data=saveTaskInput(empty(),task);const parent=data.tasks[0].routineId!;
 expect(data.routines[0].color).toBe('blue');
 const next=onDay(data,'2026-11-05','2026-10-29')[0];expect(next.color).toBe('blue');
 data=saveTask(data,{...next,scheduled:'2026-11-06',completed:'2026-11-06'});
 const colored=setTaskColor(data,{id:next.id,routineId:parent},'purple');
 expect(colored.overrides[next.id]).toMatchObject({color:'purple',scheduled:'2026-11-06',completed:'2026-11-06',notes:'Keep this'});
 expect(onDay(colored,'2026-10-29','2026-10-29')[0].color).toBe('purple');
 expect(onDay(colored,'2026-11-12','2026-10-29')[0].color).toBe('purple');
 expect(colored.routines).toHaveLength(1);expect(colored.routines[0].start).toBe('2026-10-29');expect(validate(colored)).toBe(true);
});
it('preserves colors and preferences through sync/backup and does not recolor tasks when a palette choice is hidden',()=>{
 const data=rememberTaskColor({...saveTaskInput(empty(),{...task,title:'School'}),taskColorSettings:{enabled:['white' as const]}},'blue');
 const restored=inflate(flatten(data));expect(restored).toEqual(data);expect(validate(restored)).toBe(true);
 expect(data.tasks[0].color).toBe('blue');expect(enabledTaskColors(data.taskColorSettings)).toEqual([]);
 expect(validate({...data,tasks:[{...task,color:'url(evil)'}]})).toBe(false);
 expect(validate({...data,taskColorSettings:{enabled:['unknown']}})).toBe(false);
});

it('groups by color, promotes completions, and regroups edited colors',()=>{
 const day=task.scheduled;
 const rows:Task[]=[{...task,id:'red',color:'red',order:0},{...task,id:'green',color:'green',order:1},{...task,id:'blue1',color:'blue',order:2},{...task,id:'blue2',color:'blue',order:3},{...task,id:'plain',color:undefined,order:4}];
 const data={...empty(),tasks:rows};
 const ids=(d:typeof data)=>onDay(d,day,day).map(t=>t.id);
 expect(ids(data)).toEqual(['plain','blue1','blue2','green','red']);
 const done=saveTask(data,{...rows[0],completed:day});
 expect(ids(done)).toEqual(['red','plain','blue1','blue2','green']);
 expect(ids(saveTask(done,rows[0]))).toEqual(ids(data));
 expect(ids(setTaskColor(data,rows[0],'blue'))).toEqual(['plain','red','blue1','blue2','green']);
 expect(data.tasks).toEqual(rows);
});
