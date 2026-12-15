import { claimPresentation } from '../presentationClaims';
import { onWeeklyRecapRelease } from '../weeklyRecapTimer';
import RecapPicker from './RecapPicker';
import {personalRecommendations,schedulePersonalGoal} from '../personalRecaps';
import PersonalWeeklyStory from './PersonalWeeklyStory';
import {readCoinPolicy,COIN_CONTROL_EVENT} from '../coinControl';
import CoinRecap from './CoinRecap';
import { scopedKey, isPersonalOwner, scopeEpoch } from "../accountScope";
import { getHabits, mappingStart, emptyMapping } from "../mapping";
import PersonalGoalsPanel from "./PersonalGoalsPanel";
import WeeklyRecap from "./WeeklyRecap";
import { TRACKING_START } from "../tracking";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { add, monday, format, localDay, type Data } from "../engine";
import { humanValue } from "../progress";
import { recapFor, buildRecap, pendingRecaps, releasedRecapWindows, type RecapWindow } from "../recaps";
import { initialGoalPlan, goalHistory, goalValueLabel, weeklyGoals, goalRecommendations, applyGoalRecommendation } from "../goals";
import { load, persist } from "../storage";
import { LOCAL_EVENT, REMOTE_EVENT } from "../sync/local";
const labels = { week: "Weekly", month: "Monthly", year: "Yearly" };
export default function RecapDialog() {
  const [data, setData] = useState<Data | null>(null);
  const [today, setToday] = useState(localDay());
  const [claimAttempt,setClaimAttempt]=useState(0);
  const [hour,setHour]=useState(()=>new Date().getHours());
  const [automatic,setAutomatic]=useState<RecapWindow|null>(null);
  const [manual, setManual] = useState<RecapWindow[] | null>(null);
  const [error, setError] = useState("");
  const [emptyOpen,setEmptyOpen]=useState(false);
  const [applied,setApplied] = useState<string[]>([]);
  const dismissed = useRef(new Set<string>());
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const refresh = () => { try { const latest = load(); if (isPersonalOwner()&&!latest.goalPlans?.length) { persist({ ...latest, goalPlans: [initialGoalPlan(latest)] }); } setData(load()); setToday(localDay());setHour(new Date().getHours());setClaimAttempt(n=>n+1); } catch { /* Existing save errors are displayed by the app. */ } };
    const open = () => { refresh(); const windows=releasedRecapWindows(localDay(),new Date().getHours()).filter(w=>w.range.to>=mappingStart(load().mapping||emptyMapping()));setManual(windows);setEmptyOpen(windows.length===0); };
    refresh();
    window.addEventListener(COIN_CONTROL_EVENT,refresh);window.addEventListener(LOCAL_EVENT, refresh);
    window.addEventListener(REMOTE_EVENT, refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("eldly-open-recaps", open);
    const timer = window.setInterval(refresh, 60000);
    const stopReleaseTimer = onWeeklyRecapRelease(refresh);
    return () => { stopReleaseTimer(); window.clearInterval(timer); window.removeEventListener(COIN_CONTROL_EVENT,refresh);window.removeEventListener(LOCAL_EVENT, refresh); window.removeEventListener(REMOTE_EVENT, refresh); window.removeEventListener("storage", refresh); window.removeEventListener("focus", refresh); window.removeEventListener("eldly-open-recaps", open); };
  }, []);
  const queue = data ? manual ?? pendingRecaps(data, today, hour).filter(window => {
    if (dismissed.current.has(window.id)) return false;
    try { return localStorage.getItem(scopedKey('recap-dismissed:' + window.id)) !== '1'; } catch { return true; }
  }) : [];
  const candidate=queue[0];
  const current = manual ? candidate : automatic;
  useEffect(()=>{
    if(manual || automatic || !candidate)return;
    let alive=true;
    const epoch=scopeEpoch();
    claimPresentation(candidate.id).then(claimed=>{
      if(!alive || epoch!==scopeEpoch())return;
      if(claimed)setAutomatic(candidate);
      // Record presentation immediately; dismissal is not required for deduplication.
      const latest=load();
      persist({...latest,recapSeen:{...latest.recapSeen,[candidate.id]:true}});
      setData(load());
    }).catch(()=>{ /* Suppress automatic popups until an account claim can be verified. */ });
    return()=>{alive=false;};
  },[candidate?.id,manual,automatic,claimAttempt]);
  const recap = data && current ? buildRecap(data, current, today) : null;
  useLayoutEffect(() => {
    if ((current || emptyOpen) && !dialog.current?.open) dialog.current?.showModal();
  }, [current?.id,emptyOpen]);
  function dismiss() {
    if (!current) return;
    setAutomatic(null);
    dismissed.current.add(current.id);
    try { localStorage.setItem(scopedKey('recap-dismissed:' + current.id), '1'); } catch { /* The in-memory guard still prevents repeats this visit. */ }
    try {
      const latest = load();
      persist({ ...latest, recapSeen: { ...latest.recapSeen, [current.id]: true } });
      setData(load());
      if (manual) setManual(null);
      setError("");
    } catch { setData(previous => previous ? {...previous, recapSeen: {...previous.recapSeen, [current.id]:true}} : previous); if (manual) setManual(null); }
  }
  if (!recap) return emptyOpen?<dialog ref={dialog} className="recap-dialog recap-empty" aria-labelledby="empty-recap-title" onCancel={e=>{e.preventDefault();setEmptyOpen(false);setManual(null);}}><header className="recap-heading"><h2 id="empty-recap-title">No recaps yet</h2><button aria-label="Close recap" onClick={()=>{setEmptyOpen(false);setManual(null);}}><X size={22}/></button></header><p>Your first recap will be ready next week.</p><button className="recap-done" onClick={()=>{setEmptyOpen(false);setManual(null);}}>Done</button></dialog>:null;
  const personal=!isPersonalOwner();
  const start=mappingStart(data?.mapping||emptyMapping());
  const range = (r: { from: string; to: string }) => `${format(r.from, { month: "short", day: "numeric", year: "numeric" })} – ${format(r.to, { month: "short", day: "numeric", year: "numeric" })}`;
  return <dialog ref={dialog} className={`recap-dialog ${recap.period === "week" ? "recap-weekly" : ""}`} aria-labelledby="recap-title" onCancel={e => { e.preventDefault(); dismiss(); }}>
    <header className="recap-heading"><div><span className="recap-eyebrow">{labels[recap.period]} recap</span><h1 id="recap-title">{recap.period === "week" ? "Your week" : recap.period === "month" ? "Your month" : "Your year"}</h1><p>{range({ ...recap.range, from: recap.range.from < start ? start : recap.range.from })}</p></div><button aria-label="Close recap" onClick={dismiss}><X size={22} /></button></header>
    {manual&&<RecapPicker current={recap} start={start} today={today} hour={hour} select={w=>setManual([w])}/>}

    {recap.period === "week" && data && <CoinRecap data={data} from={recap.range.from} today={today}/>}
    {recap.period === "week" && data && !personal && <WeeklyRecap data={data} recap={recap} today={today}/>}
    {recap.period==="week"&&data&&personal&&<PersonalWeeklyStory data={data} recap={recap} today={today}/>}
    {recap.period !== "week" && <>
    <div className="recap-topline"><strong>{recap.completed}<span>tasks completed</span></strong><strong>{recap.days}<span>days</span></strong></div>
    <div className="recap-insights">
      <section><h2>Positives</h2>{recap.positives.length ? <ul>{recap.positives.map(text => <li key={text}>{text}</li>)}</ul> : <p>No completed activities this period.</p>}</section>
      <section><h2>Next steps</h2>{recap.attention.length ? <ul>{recap.attention.map(text => <li key={text}>{text}</li>)}</ul> : <p>{recap.metrics.some(row=>row.previous.days)?`No declines from the previous ${recap.period}.`:"No earlier tracking period to compare."}</p>}</section>
    </div>
    {!personal && data && goalHistory(data,recap.range,today).weeks.length > 0 && <section className="recap-data"><h2>Weekly goals</h2><div className="recap-goals">{data && goalHistory(data, recap.range, today).summary.map(goal => <div key={goal.id}><span>{goal.label}</span><strong>{goal.met} / {goal.total}<small>weeks met</small></strong></div>)}</div></section>}
    </>}
    {personal&&recap.period==='month'&&data&&personalRecommendations(data,recap.range).length>0&&<section className="recap-data"><h2>Next month</h2><div className="goal-suggestions">{personalRecommendations(data,recap.range).map(g=><div key={g.id}><div><strong>{g.label}: {g.value}</strong><p>Current goal {g.current}</p></div><button disabled={applied.includes(`${recap.id}:${g.id}`)} onClick={()=>{try{persist(schedulePersonalGoal(load(),g.id,g.proposed,today));setData(load());setApplied(a=>[...a,`${recap.id}:${g.id}`]);}catch{setError('Could not schedule this goal.');}}}>{applied.includes(`${recap.id}:${g.id}`)?(readCoinPolicy()?'Awaiting review':'Scheduled'):(readCoinPolicy()?'Suggest next week':'Use next week')}</button></div>)}</div></section>}
    {!personal && recap.period === "month" && data && goalRecommendations(data,recap.range).length > 0 && <section className="recap-data"><h2>Next month</h2><div className="goal-suggestions">{goalRecommendations(data,recap.range).map(goal=><div key={goal.id}><div><strong>{goal.label}: {goalValueLabel(goal,goal.proposed)}</strong><p>{goal.reason} · current goal {goalValueLabel(goal,goal.target)}</p></div><button disabled={applied.includes(`${recap.id}:${goal.id}`)} onClick={()=>{try {persist(applyGoalRecommendation(load(),goal.id,goal.proposed,today));setData(load());setApplied(old=>[...old,`${recap.id}:${goal.id}`]);}catch{setError("Could not save the new goal.");}}}>{applied.includes(`${recap.id}:${goal.id}`)?(readCoinPolicy()?"Awaiting review":"Scheduled"):(readCoinPolicy()?"Suggest next week":"Use next week")}</button></div>)}</div></section>}
    {recap.period !== "week" && <section className="recap-data"><h2>The numbers</h2><p className="recap-comparison">Compared with {range(recap.previous)}</p><div className="recap-table-scroll"><table><thead><tr><th scope="col">Activity</th><th scope="col">This {recap.period}</th><th scope="col">Previous</th></tr></thead><tbody>{recap.metrics.map(row => {
      const average = ["sleep","phone"].includes(getHabits(data?.mapping).find(h=>h.id===row.metric)?.kind||"");
      return <tr key={row.metric}><th scope="row">{row.label}{average ? " · daily avg" : " · total"}</th><td>{humanValue(average ? row.current.average || 0 : row.current.total, row.metric,data?.mapping)}</td><td>{row.previous.days ? humanValue(average ? row.previous.average || 0 : row.previous.total, row.metric,data?.mapping) : "—"}</td></tr>;
    })}</tbody></table></div></section>}
    {personal&&recap.period!=="week"&&data?.mapping&&<PersonalGoalsPanel range={recap.range} mapping={data.mapping}/>}
    {error && <p role="alert">{error}</p>}
    <button className="recap-done" onClick={dismiss}>{queue.length > (manual ? 1 : 0) ? "Next recap" : "Done"}<ChevronRight size={18} /></button>
  </dialog>;
}
