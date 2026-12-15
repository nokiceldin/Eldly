import { canTrack } from '../trackingBounds';
import HomeLink from './HomeLink';
import {useLocalDay} from '../useLocalDay';
import CoinHistoryPanel from './CoinHistoryPanel';
import {metricGoalTimeline,metricGoals} from '../metricGoals';
import PersonalGoalsPanel from "./PersonalGoalsPanel";
import { isPersonalOwner } from "../accountScope";
import { TRACKING_START } from "../tracking";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronLeft, ChevronRight, Plus, Download, SlidersHorizontal, ChevronDown, Target } from "lucide-react";
import { add, diff, format, localDay } from "../engine";
import { isCountMetric, HABITS, getHabits, mappingStart, entryDescription, validDate, type Habit } from "../mapping";
import { useMappingData } from "../useMappingData";
import { chartSeries, getMetrics, metricValues, humanValue, metricLabel, metricStats, METRICS, periodRange, shiftPeriod, type Metric, type Period, type Range } from "../progress";
import { download, load } from "../storage";
import GoalsPanel from "./GoalsPanel";
import { EntryEditor } from "./MappingPage";
const COLORS: Record<Metric, string> = { tennis: "#f3cf6d", fitness: "#f3cf6d", recovery: "#9cdaa8", praying: "#9cdaa8", reading: "#93c9f0", journaling: "#93c9f0", sleep: "#78bd89", "screen-time": "#baa8ed", "no-phone":"#93c9f0", homework:"#edb9d3", coaching:"#edb9d3", porn:"#e5a394", goyslop:"#e5a394" };
const PERIODS: { id: Period; label: string }[] = [{ id: "week", label: "Week" }, { id: "month", label: "Month" }, { id: "year", label: "Year" }, { id: "all", label: "All time" }, { id: "custom", label: "Custom" }];
export default function ProgressPage({ onHome }: { onHome: () => void }) {
  const today = useLocalDay();
  const { data, error, save } = useMappingData();
  const metrics=getMetrics(data);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [historyLimit, setHistoryLimit] = useState(31);
  const [period, setPeriod] = useState<Period>("week");
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState<Range>({ from: add(today, -29) < mappingStart(data) ? mappingStart(data) : add(today, -29), to: today });
  const [day, setDay] = useState(today);
  const [editor, setEditor] = useState<Habit | null>(null);
  const [backupError, setBackupError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const customFrom = useRef<HTMLInputElement>(null);
  const customTo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const navigate=()=>{ const page=window.location.hash.split("/")[1]; setMetric(getMetrics(data).includes(page)?page as Metric:null); setGoalsOpen(page==="goals"); };
    navigate(); window.addEventListener("hashchange",navigate); return ()=>window.removeEventListener("hashchange",navigate);
  },[data.habits]);
  const openMetric=(id:Metric)=>{setMetric(id);window.location.hash=`progress/${id}`;};
  const back=()=>{setMetric(null);setGoalsOpen(false);window.location.hash="progress";};
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); heading.current?.focus({ preventScroll: true }); }, []);
  const validRange = period !== "custom" || (validDate(custom.from) && validDate(custom.to) && custom.from <= custom.to);
  const requestedRange = period === "custom" && validRange ? custom : periodRange(period === "custom" ? "week" : period, anchor, data);
  const range = requestedRange;
  useEffect(() => { window.scrollTo({top:0,behavior:"instant"}); heading.current?.focus(); setHistoryLimit(31); }, [metric]);
  const stats = useMemo(() => Object.fromEntries(metrics.map(metric => [metric, metricStats(data, metric, range, "primary", today)])) as Record<Metric, ReturnType<typeof metricStats>>, [data, range.from, range.to, today]);
  const loggedDays = Object.entries(data.entries).filter(([date, row]) => date >= range.from && date <= range.to && metrics.some(id => row[id])).length;
  const rangeLabel = `${format(range.from, { month: "short", day: "numeric", year: "numeric" })} – ${format(range.to, { month: "short", day: "numeric", year: "numeric" })}`;
  const details = data.entries[day];
  const timeline=metric?metricGoalTimeline({...load(),mapping:data},metric,range,isPersonalOwner(),today):[];
  const targets=metric?metricGoals({...load(),mapping:data},metric,range,isPersonalOwner(),today):[];
  return <main className="progress-page">
    {metric || goalsOpen ? <button className="eldly-back" onClick={back}><ChevronLeft size={20}/> Data</button> : <HomeLink onClick={onHome}/>}
    <header className="progress-heading progress-heading-minimal">
      <h1 ref={heading} tabIndex={-1}>{metric ? metricLabel(metric,data) : goalsOpen ? "Goals" : "Data"}</h1>
      <div className="progress-header-actions">
        {!metric && <button className="progress-add-entry" aria-label="Goals and history" title="Goals" onClick={() => {setGoalsOpen(!goalsOpen);window.location.hash=goalsOpen?"progress":"progress/goals";}}><Target size={20} /><span>Goals</span></button>}
        <button className="progress-add-entry" aria-label="Export backup" onClick={() => {try {download(load());}catch(e){setBackupError(String(e));}}}><Download size={18}/></button>
        <button className="progress-filter-toggle" aria-expanded={filtersOpen} aria-controls="progress-filters" onClick={() => setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={17} /> Filters</button>
      </div>
    </header>
    {(error || backupError) && <p role="alert" className="mapping-error">{error || backupError}</p>}
    <div className="progress-period-label">{validRange ? period === "year" ? range.from.slice(0,4) : period === "month" ? format(range.from, { month: "long", year: "numeric" }) : period === "all" ? "All time" : `${format(range.from, { month: "short", day: "numeric", ...(range.from.slice(0,4) !== today.slice(0,4) ? { year: "numeric" } : {}) })} – ${format(range.to, { month: "short", day: "numeric", ...(range.to.slice(0,4) !== today.slice(0,4) ? { year: "numeric" } : {}) })}` : "Choose dates"}</div>
    {filtersOpen && <section className="progress-filter-panel" id="progress-filters" aria-label="Date filters">
      <nav className="progress-periods" aria-label="Data date range">{PERIODS.map(p => <button key={p.id} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</button>)}</nav>
      <div className="progress-range">
        {period !== "all" && period !== "custom" && <button aria-label="Previous period" onClick={() => setAnchor(shiftPeriod(anchor, period, -1))}><ChevronLeft size={20} /></button>}
        <span>{validRange ? rangeLabel : "Choose a valid date range"}</span>
        {period !== "all" && period !== "custom" && <button aria-label="Next period" onClick={() => setAnchor(shiftPeriod(anchor, period, 1))}><ChevronRight size={20} /></button>}
        {period !== "all" && period !== "custom" && <button className="progress-current" onClick={() => setAnchor(today)}>Today</button>}
      </div>
      {period === "custom" && <div className="progress-custom"><label>From<input ref={customFrom} aria-invalid={!validRange} aria-describedby={!validRange?"progress-range-error":undefined} type="date" min={mappingStart(data)} max="9999-12-31" value={custom.from} onInput={e => {const value=e.currentTarget.value;setCustom(old => ({ ...old, from: value }));}} onChange={e => setCustom(old => ({ ...old, from: e.target.value }))} /></label><label>To<input ref={customTo} aria-invalid={!validRange} aria-describedby={!validRange?"progress-range-error":undefined} type="date" min={mappingStart(data)} max="9999-12-31" value={custom.to} onInput={e => {const value=e.currentTarget.value;setCustom(old => ({ ...old, to: value }));}} onChange={e => setCustom(old => ({ ...old, to: e.target.value }))} /></label></div>}
      <button className="progress-filter-done" disabled={!validRange} onClick={() => {if(period==="custom")setCustom({from:customFrom.current?.value||custom.from,to:customTo.current?.value||custom.to});setFiltersOpen(false);}}>Done</button>
    </section>}
    {validRange&&goalsOpen&&<CoinHistoryPanel data={load()} range={range}/>}
    {validRange && goalsOpen && (isPersonalOwner() ? <GoalsPanel range={range} mapping={data} expanded /> : <><PersonalGoalsPanel range={range} mapping={data}/>{!metrics.length&&<a className="empty-action" href="#trackly/new"><Plus size={17}/> Create a tracker with a goal</a>}</>)}
    {validRange && !goalsOpen ? <>
      {!metrics.length&&<section className="app-empty"><h2>Your progress starts with one habit.</h2><p>Log a habit to see your progress.</p><a className="empty-action" href="#trackly/new"><Plus size={17}/> Create your first tracker</a></section>}
      {!metric&&metrics.length>0&&<p className="progress-takeaway" role="status"><strong>{loggedDays} {loggedDays===1?'day':'days'} logged</strong><span>{period==='week'&&anchor>=periodRange('week',today,data).from&&anchor<=periodRange('week',today,data).to?'this week':'in this period'}</span></p>}
      <div className="progress-charts">{(metric ? [metric] : metrics).map(id => <MetricCard key={`${id}:${range.from}:${range.to}`} metric={id} data={data} range={range} onOpen={metric ? undefined : () => openMetric(id)} onSelectDay={date => {setDay(date); if(isCountMetric(id,data))save(date,id,data.entries[date]?.[id]?undefined:{kind:"check"});else setEditor(getHabits(data).find(h=>h.id===id)!);}} />)}</div>
      {metric && <>
        <div className="progress-highlights metric-detail-stats"><div><span>Total</span><strong>{humanValue(stats[metric].total,metric,data)}</strong></div><div><span>{isCountMetric(metric,data)?"Days tracked":"Daily average"}</span><strong>{isCountMetric(metric,data)?stats[metric].total:stats[metric].average===null?"—":humanValue(stats[metric].average!,metric,data)}</strong></div>{targets.length?<div className="metric-goal-stat"><span>{timeline.length>1?'Goal at range end':targets[0].label}</span>{targets.map(g=><strong key={g.id}>{g.value}</strong>)}</div>:<div className="metric-goal-stat"><span>Goal</span><strong className="metric-no-goal">Not set</strong></div>}</div>
        {timeline.length>1&&<details className="metric-target-history"><summary>Goal changes</summary>{timeline.map(s=><div key={s.from}><span>{format(s.from,{month:'short',day:'numeric'})} – {format(s.to,{month:'short',day:'numeric',year:'numeric'})}</span><strong>{s.value}</strong></div>)}</details>}
        <section className="metric-history"><h2>Daily history</h2>{metricValues(data,metric,range).slice().reverse().slice(0,historyLimit).map(row => <button key={row.date} disabled={!canTrack(data,metric,row.date,today) && !data.entries[row.date]?.[metric]} onClick={() => {setDay(row.date); const habit=getHabits(data).find(h=>h.id===metric)!; if(isCountMetric(metric,data))save(row.date,metric,data.entries[row.date]?.[metric]?undefined:{kind:"check"});else setEditor(habit);}}><span>{format(row.date,{weekday:"short",month:"short",day:"numeric"})}</span><strong>{data.entries[row.date]?.[metric] ? entryDescription(data.entries[row.date][metric]!,getHabits(data).find(h=>h.id===metric)) : humanValue(0,metric,data)}</strong><Plus size={14}/></button>)}{metricValues(data,metric,range).length>historyLimit&&<button className="metric-load-more" onClick={()=>setHistoryLimit(n=>n+62)}>More dates</button>}</section>
      </>}
    </> : !validRange && <p role="alert" className="mapping-error" id="progress-range-error">Choose both dates, with the start on or before the end.</p>}
    {editor && <EntryEditor key={`${editor.id}:${day}`} habit={editor} day={day} entry={data.entries[day]?.[editor.id]} close={() => setEditor(null)} save={entry => save(day, editor.id, entry)} />}
  </main>;
}
function MetricCard({ metric, data, range, onSelectDay, onOpen }: { metric: Metric; data: ReturnType<typeof useMappingData>["data"]; range: Range; onSelectDay: (day: string) => void; onOpen?: () => void }) {
  const color=(!data.habits&&COLORS[metric])||({yellow:"#f3cf6d",green:"#9cdaa8",blue:"#93c9f0",pink:"#efa9ca",red:"#f09898",purple:"#baa8ed"}[getHabits(data).find(h=>h.id===metric)?.color||"blue"]);
  const stats = metricStats(data, metric, range);
  const { bins, group } = chartSeries(data, metric, range);
  const [active, setActive] = useState<number | null>(null);
  const habit=getHabits(data).find(h=>h.id===metric);
  const isSleep=habit?.kind==="sleep";
  const isAverage = ["sleep","phone"].includes(habit?.kind||"");
  const primary = isAverage ? stats.average : stats.total;
  const scale = getHabits(data).find(h=>h.id===metric)?.kind === "prayer" || isCountMetric(metric,data) ? 1 : 60;
  const max = Math.max(isSleep ? 10 : 1, ...bins.map(b => b.value === null ? 0 : (b.value + b.secondary) / scale));
  const ceiling = Math.ceil(max / (max > 20 ? 10 : max > 5 ? 2 : 1)) * (max > 20 ? 10 : max > 5 ? 2 : 1);
  const isPhone = getHabits(data).find(h=>h.id===metric)?.kind === "phone";
  const pickupSeries = isPhone ? chartSeries(data, metric, range, "pickups") : undefined;
  const pickupStats = isPhone ? metricStats(data, metric, range, "pickups") : undefined;
  const pickupMax = Math.max(0, ...(pickupSeries?.bins.map(b => b.value || 0) || []));
  const pickupCeiling = Math.max(2, Math.ceil(pickupMax / (pickupMax > 20 ? 10 : 2)) * (pickupMax > 20 ? 10 : 2));
  const left = 30, top = 12, width = isPhone ? 320 : 350, height = 120;
  const step = width / bins.length;
  const selected = active === null ? undefined : bins[active];
  const selectedPickups = active === null ? undefined : pickupSeries?.bins[active];
  const pickupPath = pickupSeries?.bins.map((b, i, all) => b.value === null ? "" : `${i && all[i-1].value !== null ? "L" : "M"}${left + (i+.5)*step},${top + height - b.value / pickupCeiling * height}`).join(" ");
  return <article className="metric-card" style={{ "--metric-color": color } as CSSProperties} aria-labelledby={`metric-${metric}`}>
    {onOpen && <button className="metric-open-button" aria-label={`Open ${metricLabel(metric,data)} data`} onClick={onOpen} />}
    <div className="metric-card-heading metric-heading-minimal">
      <h2 id={`metric-${metric}`}>{metricLabel(metric,data)}</h2>
      <div className="metric-value"><strong>{stats.days && primary !== null ? humanValue(primary, metric,data) : "—"}</strong>{isAverage && <span>daily avg</span>}

      </div>
    </div>
    <div className="metric-chart" inert={!!onOpen}><svg viewBox="0 0 390 160" role="group" aria-label={`${metricLabel(metric,data)} chart, ${group === "day" ? "daily values" : isSleep ? `${group}ly averages` : `${group} totals`}`}>
      {[0, .5, 1].map(f => <g key={f}><line x1={left} x2={left + width} y1={top + height * (1 - f)} y2={top + height * (1 - f)} stroke="#ffffff12" /><text x={left - 7} y={top + height * (1 - f) + 3} textAnchor="end" fill="#858b81" fontSize={9}>{Number((ceiling * f).toFixed(1))}{getHabits(data).find(h=>h.id===metric)?.kind === "prayer" || isCountMetric(metric,data) ? "" : "h"}</text></g>)}
      {bins.map((b, i) => {
        const x = left + i * step, w = Math.max(2, step * .64), yScale = height / (ceiling * scale), primaryH = (b.value || 0) * yScale, secondaryH = b.secondary * yScale;
        const tooltip = `${b.label}: ${b.value === null ? "Not recorded" : humanValue(b.value + b.secondary, metric,data)}${b.days > 1 && isSleep ? " average" : ""}`;
        return <g key={b.from}>
          {b.value !== null && <g role="button" tabIndex={0} aria-label={`${tooltip}. View day.`} onFocus={() => setActive(i)} onMouseEnter={() => setActive(i)} onClick={() => { setActive(i); onSelectDay(b.exampleDate || b.from); }} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActive(i); onSelectDay(b.exampleDate || b.from); } }}>
            <title>{tooltip}</title><rect x={x} y={top} width={step} height={height} fill="transparent" />
            <rect x={x + (step - w) / 2} y={top + height - Math.max(primaryH, b.secondary ? 0 : 2)} width={w} height={Math.max(primaryH, b.secondary ? 0 : 2)} fill={color} opacity={active === null || active === i ? .95 : .5} rx={Math.min(3, w / 3)} />
            {secondaryH > 0 && <rect x={x + (step - w) / 2} y={top + height - primaryH - secondaryH} width={w} height={secondaryH} fill="#c5edb9" rx={Math.min(3, w / 3)} />}
          </g>}
          {(i === 0 || i === bins.length - 1 || i % Math.ceil(bins.length / 5) === 0) && <text x={x + step / 2} y={152} textAnchor="middle" fill="#92988d" fontSize={8}>{b.label}</text>}
        </g>;
      })}
      {isPhone && <>
        {[0,.5,1].map(f => <text key={f} x={left+width+8} y={top+height*(1-f)+3} fill="#9fcbbb" fontSize={9}>{new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(pickupCeiling*f)}</text>)}
        <path d={pickupPath} fill="none" stroke="#9fd5bd" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
        {pickupSeries?.bins.map((b,i) => b.value === null ? null : <g key={b.from} role="button" tabIndex={0} aria-label={`${b.label}: ${b.value} pickups. View day.`} onFocus={() => setActive(i)} onMouseEnter={() => setActive(i)} onClick={() => { setActive(i); onSelectDay(b.exampleDate || b.from); }} onKeyDown={e => { if(e.key === "Enter" || e.key === " ") { e.preventDefault(); setActive(i); onSelectDay(b.exampleDate || b.from); } }}>
          <title>{b.label}: {b.value} pickups</title>
          <circle cx={left+(i+.5)*step} cy={top+height-b.value/pickupCeiling*height} r="11" fill="transparent" />
          <circle cx={left+(i+.5)*step} cy={top+height-b.value/pickupCeiling*height} r="3.5" fill="#9fd5bd" stroke="#21231f" strokeWidth="1.5" pointerEvents="none" />
        </g>)}
      </>}
    </svg>{!stats.days && !pickupStats?.days && <span className="metric-empty">No entries</span>}</div>
    {isPhone && <div className="metric-legend phone-use-legend"><span><i style={{ background: color }} />Screen time{group!=="day"?` · ${group==='week'?'weekly':group==='month'?'monthly':'yearly'} totals`:""}</span><span><i style={{ background: "#9fd5bd", borderRadius: "50%" }} />Pickups{pickupStats?.average !== null && pickupStats?.average !== undefined ? ` · ${Math.round(pickupStats.average)} avg` : ""}</span></div>}
    {isSleep && <div className="metric-legend"><span><i style={{ background: COLORS.sleep }} />Night</span><span><i style={{ background: "#c5edb9" }} />Daytime</span></div>}
    {selected && (selected.value !== null || selectedPickups?.value !== null && selectedPickups?.value !== undefined) && <div className="metric-foot">{selected.label} · {selected.value !== null ? humanValue(selected.value + selected.secondary, metric,data) : "—"}{selectedPickups?.value !== null && selectedPickups?.value !== undefined ? ` · ${selectedPickups.value} pickups` : ""}{isSleep && selected.days > 1 ? " avg" : ""}</div>}


  </article>;
}
