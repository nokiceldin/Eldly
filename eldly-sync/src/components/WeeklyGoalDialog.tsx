import {useEffect, useLayoutEffect, useRef, type RefObject} from 'react';
import {createPortal} from 'react-dom';
import {Check} from 'lucide-react';

export type GoalOverview = {id:string;label:string;met:boolean};
export default function WeeklyGoalDialog({goals,anchor,close}:{goals:GoalOverview[];anchor:RefObject<HTMLButtonElement|null>;close:()=>void}) {
  const bubble=useRef<HTMLDivElement>(null);
  const closeRef=useRef(close);
  closeRef.current=close;
  useLayoutEffect(()=>{
    const position=()=>{
      const element=bubble.current,button=anchor.current;
      if(!element||!button)return;
      const rect=button.getBoundingClientRect();
      const gap=10,padding=16;
      const above=rect.top-gap-padding,below=window.innerHeight-rect.bottom-gap-padding;
      const useAbove=above>=Math.min(300,below);
      element.style.maxHeight=`${Math.max(80,Math.min(300,useAbove?above:below))}px`;
      element.style.left=`${Math.max(padding,Math.min(rect.left+(rect.width-element.offsetWidth)/2,window.innerWidth-element.offsetWidth-padding))}px`;
      element.style.top=`${Math.max(padding,useAbove?rect.top-gap-element.offsetHeight:rect.bottom+gap)}px`;
    };
    position();
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,true);
    return()=>{window.removeEventListener('resize',position);window.removeEventListener('scroll',position,true);};
  },[anchor,goals]);
  useEffect(()=>{
    bubble.current?.focus({preventScroll:true});
    const dismiss=(event:PointerEvent)=>{
      if(!bubble.current?.contains(event.target as Node)&&!anchor.current?.contains(event.target as Node))closeRef.current();
    };
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();closeRef.current();anchor.current?.focus({preventScroll:true});}
    };
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',key);};
  },[anchor]);
  return createPortal(<div ref={bubble} id="weekly-goal-bubble" className="weekly-goal-bubble" role="dialog" aria-label="This week’s goals" tabIndex={0}>
    {goals.length?<ul>{goals.map(goal=><li key={goal.id}>
      <span className={`goal-status${goal.met?' is-checked':''}`} role="img" aria-label={goal.met?'Met':'Not met'}>{goal.met&&<Check size={13} strokeWidth={2.5}/>}</span>
      <span>{goal.label}</span>
    </li>)}</ul>:<p>No goals this week.</p>}
  </div>,document.body);
}
