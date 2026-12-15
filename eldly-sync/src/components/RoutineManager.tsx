import { useState } from 'react';
import { Pause, Play, Pencil, Plus, Repeat2, Trash2 } from 'lucide-react';
import { parse, routineSuffix, type Routine } from '../engine';

export default function RoutineManager({routines,onEdit,onPause,onDelete,onAdd}:{
  routines:Routine[]; onEdit:(routine:Routine)=>void; onPause:(routine:Routine)=>void;
  onDelete:(routines:Routine[])=>void; onAdd:()=>void;
}) {
  const [selected,setSelected]=useState<Set<string>>(()=>new Set());
  const active=routines.filter(r=>!r.end);
  const chosen=active.filter(r=>selected.has(r.id));
  const allSelected=active.length>0 && chosen.length===active.length;
  return <details className="option-group routine-manager">
    <summary><span className="routine-heading"><Repeat2 size={16} aria-hidden="true"/> Repeating tasks <span className="routine-count">{active.length}</span></span></summary>
    <div className="option-content">
      <p className="routine-hint">Select tasks to remove their repeating schedules.</p>
      {active.length>0 && <div className="routine-selection-bar">
        <button type="button" onClick={()=>setSelected(allSelected?new Set():new Set(active.map(r=>r.id)))}>{allSelected?'Deselect all':'Select all'}</button>
        <span role="status">{chosen.length ? `${chosen.length} selected` : `${active.length} tasks`}</span>
        <button type="button" className="routine-delete" disabled={!chosen.length} onClick={()=>{onDelete(chosen);setSelected(new Set());}}><Trash2 size={15} aria-hidden="true"/> Delete{chosen.length ? ` (${chosen.length})` : ''}</button>
      </div>}
      <div className="routine-list">
        {active.map(r=><div className={`routine-card${selected.has(r.id)?' is-selected':''}`} key={r.id}>
          <label className="routine-select">
            <input type="checkbox" checked={selected.has(r.id)} aria-label={`Select ${r.title}`} onChange={()=>setSelected(previous=>{const next=new Set(previous);if(next.has(r.id))next.delete(r.id);else next.add(r.id);return next;})}/>
            <span className="routine-description"><span className="routine-title">{r.title}</span><small>
              {r.frequency==='days'?`Every ${r.interval} days`:r.frequency==='monthly'?`Monthly · day ${r.monthDay??parse(r.start).getDate()}`:r.frequency==='daily'?'Daily':r.weekdays.map(i=>['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]).join(', ')}{['days','monthly','daily'].includes(r.frequency)?'':r.frequency==='weekly'?' · Weekly':routineSuffix(r)}
            </small>{r.paused && <span className="routine-paused">Paused</span>}</span>
          </label>
          <div className="routine-actions">
            <button type="button" aria-label={`${r.paused?'Resume':'Pause'} ${r.title}`} title={r.paused?'Resume':'Pause'} aria-pressed={r.paused} onClick={()=>onPause(r)}>{r.paused?<Play size={16}/>:<Pause size={16}/>}</button>
            <button type="button" aria-label={`Edit ${r.title}`} title="Edit schedule" onClick={()=>onEdit(r)}><Pencil size={16}/></button>
          </div>
        </div>)}
      </div>
      {!active.length && <p className="routine-empty">No repeating tasks. Add a schedule to get started.</p>}
      <button type="button" className="option-action" onClick={onAdd}><Plus size={16} aria-hidden="true"/> Add a repeating task</button>
    </div>
  </details>;
}
