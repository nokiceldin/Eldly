import {useEffect, useRef} from 'react';
import {createPortal} from 'react-dom';
import {Check, Circle, X} from 'lucide-react';

export type GoalOverview = {id:string;label:string;met:boolean;progress:string};
export default function WeeklyGoalDialog({goals,week,close}:{goals:GoalOverview[];week:string;close:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const completed=goals.filter(goal=>goal.met);
  const remaining=goals.filter(goal=>!goal.met);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    dialog.current?.showModal();
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return()=>{document.body.style.overflow=overflow;previous?.focus({preventScroll:true});};
  },[]);
  return createPortal(<dialog ref={dialog} className="weekly-goal-dialog" aria-labelledby="weekly-goal-title" onCancel={e=>{e.preventDefault();close();}}>
    <header><div><p>{week}</p><h2 id="weekly-goal-title">This week’s goals</h2></div><button type="button" onClick={close} aria-label="Close weekly goals"><X size={20}/></button></header>
    <div className="weekly-goal-total"><strong>{completed.length}<span> / {goals.length}</span></strong><span>met so far</span><div className="weekly-goal-meter" aria-hidden="true"><i style={{width:`${goals.length?completed.length/goals.length*100:0}%`}}/></div></div>
    {goals.length===0?<p className="weekly-goal-empty">No goals set for this week yet.</p>:[{label:'Completed',items:completed,met:true},{label:'Not yet',items:remaining,met:false}].map(group=><section key={group.label} className={group.met?'goal-group is-met':'goal-group'}>
      <h3>{group.label}<span>{group.items.length}</span></h3>
      {group.items.length?<ul>{group.items.map(goal=><li key={goal.id}>{group.met?<Check size={17} aria-hidden="true"/>:<Circle size={17} aria-hidden="true"/>}<div><strong>{goal.label}</strong><small>{goal.progress}</small></div></li>)}</ul>:<p className="weekly-goal-empty">{group.met?'Your next win starts here.':'All goals met.'}</p>}
    </section>)}
  </dialog>,document.body);
}
