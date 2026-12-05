import { useContext, type RefObject } from 'react';
import { ChevronRight, History } from 'lucide-react';
import { ProfileContext } from '../profileContext';
import { accountHomeName } from '../accountScope';
import { add, format, monday } from '../engine';
import { useLocalDay } from '../useLocalDay';
import { useMappingData } from '../useMappingData';
import { trackedEntry, trackingStreak } from '../../shared/streak';
import ProfileAvatar from './ProfileAvatar';
import StreakFlame from './StreakFlame';

export default function HomePage({ headingRef }: { headingRef: RefObject<HTMLHeadingElement | null> }) {
  const avatar = useContext(ProfileContext);
  const today = useLocalDay();
  const { data, error } = useMappingData();
  const streak = trackingStreak(data, today);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = add(monday(today), index);
    return { day, recorded: day <= today && Object.values(data.entries[day] || {}).some(trackedEntry) };
  });
  const activeDays = days.filter(day => day.recorded).length;

  return (
    <main className="home-page">
      <header className="home-identity">
        <p className="home-date">{format(today, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <ProfileAvatar style={avatar} size={100} label="Your portrait" />
        <h1 ref={headingRef} tabIndex={-1}>{accountHomeName()}<span>.</span></h1>
        <p>A little room for your day.</p>
      </header>

      {error ? <p className="home-data-error" role="alert">Your activity couldn’t be loaded. Try refreshing the page.</p> : <section className="home-rhythm" aria-labelledby="home-rhythm-title">
        <div className="home-rhythm-heading">
          <h2 id="home-rhythm-title">Your rhythm</h2>
          <span className="home-streak"><StreakFlame size={22} />{streak.streak} {streak.streak === 1 ? 'day' : 'days'}</span>
        </div>
        <div className="home-week" aria-label="Habit activity this week">
          {days.map(({ day, recorded }) => (
            <div key={day} className={`home-week-day${recorded ? ' is-recorded' : ''}${day > today ? ' is-future' : ''}`}
              aria-current={day === today ? 'date' : undefined}
              aria-label={`${format(day, { weekday: 'long', month: 'short', day: 'numeric' })}: ${day > today ? 'Upcoming' : recorded ? 'Activity logged' : 'No activity logged'}`}>
              <span>{format(day, { weekday: 'narrow' })}</span><i aria-hidden="true" /><small>{Number(day.slice(-2))}</small>
            </div>
          ))}
        </div>
        <p className="home-rhythm-note">{activeDays ? `${activeDays} ${activeDays === 1 ? 'day' : 'days'} of showing up this week.` : 'Small steps count. Your next one starts today.'}</p>
      </section>}

      <button className="home-recap" onClick={() => window.dispatchEvent(new Event('eldly-open-recaps'))}>
        <span className="home-recap-icon"><History size={22} aria-hidden="true" /></span>
        <span><strong>A moment to look back</strong><small>Your weekly, monthly, and yearly recaps</small></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </main>
  );
}
