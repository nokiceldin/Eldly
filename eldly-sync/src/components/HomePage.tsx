import WeeklyGoalDialog, {type GoalOverview} from './WeeklyGoalDialog';
import { useContext, useState, useRef, type RefObject } from 'react';
import { History, ChevronRight } from 'lucide-react';
import { ProfileContext } from '../profileContext';
import { accountHomeName, isPersonalOwner } from '../accountScope';
import { load } from '../storage';
import { weeklyGoals } from '../goals';
import { personalWeekGoals } from '../personalRecaps';
import { add, format, monday, onDay } from '../engine';
import { useLocalDay } from '../useLocalDay';
import { useMappingData } from '../useMappingData';
import { trackedEntry, trackingStreak } from '../../shared/streak';
import ProfileAvatar from './ProfileAvatar';
import StreakFlame from './StreakFlame';

export default function HomePage({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const goalsButton=useRef<HTMLButtonElement>(null);
  const [goalsOpen,setGoalsOpen] = useState(false);
  const avatar = useContext(ProfileContext);
  const today = useLocalDay();
  const { data, error } = useMappingData();
  const streak = trackingStreak(data, today);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = add(monday(today), index);
    return { day, recorded: day <= today && (data.visits?.[day] === true || Object.values(data.entries[day] || {}).some(trackedEntry)) };
  });
  let taskSummary: {done:number;total:number}|null = null;
  let goalDetails:GoalOverview[] = [];
  let goalSummary: { achieved: number; total: number } | null = null;
  if (!error) {
    try {
      const stored = { ...load(), mapping: data };
      const tasks = onDay(stored,today,today);
      taskSummary = {done:tasks.filter(task=>!!task.completed && task.completed<=today).length,total:tasks.length};
      const goals = (isPersonalOwner() ? weeklyGoals(stored, monday(today), today) : personalWeekGoals(stored, monday(today), today)).filter(goal => goal.eligible);
      goalDetails = goals.map(({id,label,met})=>({id,label,met}));
      goalSummary = { achieved: goals.filter(goal => goal.met).length, total: goals.length };
    } catch { /* Keep unavailable goal data distinct from zero goals. */ }
  }

  return (
    <main className="home-page">
      <button className="home-recap-corner" aria-label="View recaps" onClick={() => window.dispatchEvent(new Event('eldly-open-recaps'))}>
        <History size={20} aria-hidden="true" />
      </button>
      <header className="home-identity">
        <ProfileAvatar style={avatar} size={112} label="Your portrait" />
        <h1 ref={headingRef} tabIndex={-1}>{accountHomeName()}<span>.</span></h1>
        <p>{format(today, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      </header>

      {error ? <p className="home-data-error" role="alert">Your activity couldn’t be loaded. Try refreshing the page.</p> : <section className="home-rhythm" aria-labelledby="home-rhythm-title">
        <div className="home-rhythm-heading">
          <h2 id="home-rhythm-title">Your rhythm</h2>
          <span className="home-streak"><StreakFlame size={22} />{streak.streak} {streak.streak === 1 ? 'day' : 'days'}</span>
        </div>
        <div className="home-week" aria-label="App activity this week">
          {days.map(({ day, recorded }) => (
            <div key={day} className={`home-week-day${recorded ? ' is-recorded' : ''}${day > today ? ' is-future' : ''}`}
              aria-current={day === today ? 'date' : undefined}
              aria-label={`${format(day, { weekday: 'long', month: 'short', day: 'numeric' })}: ${day > today ? 'Upcoming' : recorded ? 'Active' : 'No activity'}`}>
              <span>{format(day, { weekday: 'narrow' })}</span><i aria-hidden="true" /><small>{Number(day.slice(-2))}</small>
            </div>
          ))}
        </div>
      </section>}

      {goalSummary?.total === 0 ? <a className="home-goal-summary home-summary-link" href="#trackly/new">Set your first habit goal<ChevronRight size={18} aria-hidden="true"/></a> : goalSummary ? <button className="home-goal-summary home-goal-button" ref={goalsButton} aria-haspopup="dialog" aria-expanded={goalsOpen} aria-controls={goalsOpen?"weekly-goal-bubble":undefined} onClick={()=>setGoalsOpen(open=>!open)}><span><strong>{goalSummary.achieved}/{goalSummary.total}</strong> goals met this week</span><ChevronRight size={18} aria-hidden="true"/></button> : <p className="home-goal-summary">Goals unavailable right now.</p>}
      {taskSummary&&<a className="home-task-summary home-summary-link" href="#checkly">{taskSummary.total ? <span><strong>{taskSummary.done}/{taskSummary.total}</strong> tasks done today</span> : <span>No tasks today. Plan your day</span>}<ChevronRight size={16} aria-hidden="true"/></a>}
      {goalsOpen&&<WeeklyGoalDialog goals={goalDetails} anchor={goalsButton} close={()=>setGoalsOpen(false)}/>}
    </main>
  );
}
