import Link from 'next/link';
import { CAMPUS_TZ, formatShort } from '@/lib/dates';
import type { CampusEvent, ExternalEvent } from '@/lib/types';
import styles from './CalendarAgenda.module.css';

type Listing = CampusEvent | ExternalEvent;
const time = new Intl.DateTimeFormat('en-IN', { timeZone: CAMPUS_TZ, hour: 'numeric', minute: '2-digit' });

export function deadline(event: Listing) {
  return event.type === 'external' ? event.deadlineAt : undefined;
}

export function DayCounts({ events }: { events: Listing[] }) {
  const deadlines = events.filter(deadline).length;
  const scheduled = events.length - deadlines;
  return (
    <span className={styles.counts} aria-hidden="true">
      {scheduled > 0 && <span className={styles.event}>{scheduled}<span> event{scheduled !== 1 && 's'}</span></span>}
      {deadlines > 0 && <span className={styles.deadline}>{deadlines}<span> deadline{deadlines !== 1 && 's'}</span></span>}
    </span>
  );
}

export function CalendarAgenda({ date, events }: { date: string; events: Listing[] }) {
  return (
    <section className={styles.agenda} aria-live="polite" aria-label="Selected day">
      <h3 className="agenda__title">{formatShort(date)} · {events.length} {events.length === 1 ? 'listing' : 'listings'}</h3>
      {!events.length && <p>No matching listings on this day.</p>}
      {['Online', 'Offline'].map(mode => {
        const items = events.filter(e => e.mode === mode).sort((a, b) =>
          (deadline(a) ?? '').localeCompare(deadline(b) ?? ''));
        if (!items.length) return null;
        return (
          <section key={mode}>
            <h4>{mode === 'Online' ? 'Online' : 'In person'} ({items.length})</h4>
            {items.map(e => {
              const cutoff = deadline(e);
              return (
                <article key={e.id} className={styles.item}>
                  {cutoff ? (
                    <time className={styles.deadline} dateTime={cutoff}>Apply by {time.format(new Date(cutoff))} IST</time>
                  ) : <span className={styles.event}>{e.category}</span>}
                  <div>
                    <strong>{e.type === 'external' ? (
                      <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="event-card__title-link">
                        {e.title} ↗<span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    ) : e.type === 'hackathon' ? <Link href={`/events/${e.id}`}>{e.title}</Link> : e.title}</strong>
                    <div className={styles.meta}>
                      {e.place}
                      {e.type === 'external' && e.attributionUrl ? (
                        <> · <a href={e.attributionUrl} target="_blank" rel="noopener noreferrer">{e.source}</a>
                          {e.sourcePlatform && ' · via ' + e.sourcePlatform}</>
                      ) : e.type === 'external' && !e.place.includes(e.source) && ' · ' + e.source}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        );
      })}
    </section>
  );
}
