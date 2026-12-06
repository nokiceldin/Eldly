import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {empty,matches,onDay,saveRoutineInput,type Routine,type Task} from './engine';
import {validate} from './storage';
import {flatten,inflate} from './sync/records';
import TaskEditor from './components/TaskEditor';
const routine:Routine={id:'r',title:'Water plants',category:'',notes:'',start:'2026-03-07',frequency:'days',interval:3,weekdays:[],carry:false,important:false,paused:false};
const task:Task={id:'t',title:'Water plants',category:'',notes:'',scheduled:'2026-03-07',original:'2026-03-07',carry:false,important:false,order:1};
it('repeats every 2–5 days across DST, month and year boundaries',()=>{
 for(const interval of [2,3,4,5]){
  for(const start of ['2026-03-07','2026-10-31','2026-12-30']){
   const r={...routine,start,interval};
   const day=new Date(`${start}T12:00:00`);
   for(let i=0;i<35;i++){
    const date=`${day.getFullYear()}-${String(day.getMonth()+1).padStart(2,'0')}-${String(day.getDate()).padStart(2,'0')}`;
    expect(matches(r,date)).toBe(i%interval===0);
    day.setDate(day.getDate()+1);
   }
  }
 }
});
it('preserves interval rules through sync and excludes paused dates',()=>{
 const data={...empty(),routines:[routine]};
 expect(validate(data)).toBe(true);expect(inflate(flatten(data))).toEqual(data);
 expect(matches({...routine,paused:true,pausedFrom:'2026-03-10'},'2026-03-10')).toBe(false);
 expect(matches(routine,'2026-03-06')).toBe(false);
});
it('converts a one-time task to a different monthly date without leaving a duplicate',()=>{
 const r={...routine,frequency:'monthly' as const,monthDay:15};
 const data=saveRoutineInput({...empty(),tasks:[task]},r,'2026-03-07',task);
 expect(onDay(data,'2026-03-07','2026-03-07')).toHaveLength(0);
 expect(onDay(data,'2026-03-15','2026-03-07')).toHaveLength(1);
 expect(onDay(data,'2026-04-15','2026-03-07')).toHaveLength(1);
});
it('offers scheduling for completed tasks and preserves their completed history',()=>{
 const completed={...task,completed:'2026-03-07'};
 const html=renderToStaticMarkup(<TaskEditor editor={{task:completed,date:task.scheduled}} categories={[]} close={()=>{}} onSave={()=>{}} onDelete={()=>{}}/>);
 expect(html).toContain('Every few days');expect(html).toContain('Every week');expect(html).toContain('Every month');
 const data=saveRoutineInput({...empty(),tasks:[completed]},routine,'2026-03-07',completed);
 expect(data.tasks).toContainEqual(completed);
});
