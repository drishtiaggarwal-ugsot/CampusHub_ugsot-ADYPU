'use client';

import { useEffect, useMemo, useState, ViewTransition } from 'react';
import Link from 'next/link';
import CardGallery from '@/components/CardGallery';
import type { CampusEvent, LiveEventFeed } from '@/lib/types';
import { typeColors } from '@/lib/colors';
import { CAMPUS_TZ, formatShort } from '@/lib/dates';
import { deadline } from './CalendarAgenda';
import Calendar from './Calendar';
import FilterPills from './FilterPills';
import EventDateBlock from './EventDateBlock';
import Tag from './ui/Tag';
import EventRegistrationControl from './EventRegistrationControl';
import type { EventRegistrationStatus } from '@/lib/db/events';
import styles from './EventsBrowser.module.css';

const MODES = ['All', 'Online', 'Offline'] as const;
const WHERE = ['All', 'In campus', 'Out of campus'] as const;
const PLACES = ['All', 'Pune', 'Online'] as const;
const KINDS = ['All', 'Events', 'Deadlines'] as const;
const VIEWS = ['List', 'Calendar'] as const;
const checkedAt = new Intl.DateTimeFormat('en-IN', {
  timeZone: CAMPUS_TZ, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});

function listingKey(event: Pick<CampusEvent, 'start' | 'title'>) {
  return `${event.start}:${event.title.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

function deadlineHint(deadlineAt: string): string {
  const ms = Date.parse(deadlineAt) - Date.now();
  if (ms <= 0) return 'Closed';
  const days = Math.floor(ms / 86_400_000);
  if (days <= 0) return 'Closes today';
  if (days === 1) return '1 day left to apply';
  return days + ' days left to apply';
}

function useLiveEvents() {
  const [feed, setFeed] = useState<LiveEventFeed | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (state !== 'loading') return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/events/live', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]),
        });
        if (!response.ok) throw new Error('External events unavailable');
        const result: LiveEventFeed = await response.json();
        if (!Array.isArray(result.events) || !Number.isFinite(Date.parse(result.updatedAt))) {
          throw new Error('Invalid event feed');
        }
        if (controller.signal.aborted) return;
        setFeed(result);
        setState('ready');
      } catch {
        if (!controller.signal.aborted) setState('error');
      }
    }
    void load();
    return () => controller.abort();
  }, [state]);

  return { feed, state, retry: () => setState('loading') };
}

type Props = {
  events: CampusEvent[];
  today: string;
  signedIn: boolean;
  statuses: EventRegistrationStatus[];
  registrationUnavailable: boolean;
  eventListingsUnavailable?: boolean;
  isOrganizer?: boolean;
};

export default function EventsBrowser({
  events,
  today,
  signedIn,
  statuses,
  registrationUnavailable,
  eventListingsUnavailable = false,
  isOrganizer,
}: Props) {
  const [mode, setMode] = useState<(typeof MODES)[number]>('All');
  const [where, setWhere] = useState<(typeof WHERE)[number]>('All');
  const [place, setPlace] = useState<(typeof PLACES)[number]>('All');
  const [view, setView] = useState<(typeof VIEWS)[number]>('List');
  const [kind, setKind] = useState<(typeof KINDS)[number]>('All');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const { feed, state, retry } = useLiveEvents();
  const upcoming = useMemo(() => {
    // Keep the campus record and its registration controls when a source lists it too.
    const seen = new Set(events.map(listingKey));
    const external = (feed?.events ?? []).filter((event) => {
      const key = listingKey(event);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return [...events, ...external]
      .filter((e) => (e.end ?? e.start) >= today)
      .filter((e) => mode === 'All' || e.mode === mode)
      .filter((e) => where === 'All' || e.where === where)
      .filter((e) => place === 'All' || (place === 'Pune'
        ? e.where === 'In campus' || /pune/i.test(e.place)
        : e.mode === 'Online'))
      .sort((a, b) => a.start.localeCompare(b.start));
  }, [events, feed, mode, where, place, today]);

  const deadlineCount = upcoming.filter(
    e => e.type === 'external' && Boolean(e.deadlineAt),
  ).length;
  const eventCount = upcoming.length - deadlineCount;
  const filtering = mode !== 'All' || where !== 'All' || place !== 'All';
  const activeFilters: string[] = [];
  if (mode !== 'All') activeFilters.push('Mode: ' + mode);
  if (where !== 'All') activeFilters.push('Where: ' + where);
  if (place !== 'All') activeFilters.push('Place: ' + place);
  const statusesByEvent = new Map(statuses.map((status) => [status.eventId, status]));

  return (
    <>
      {registrationUnavailable && (
        <p className="form-error" role="alert">
          Registration details are temporarily unavailable. Please try again later.
        </p>
      )}
      {eventListingsUnavailable && (
        <p className="form-error" role="alert">
          Organizer-published event listings are temporarily unavailable. Please try again later.
        </p>
      )}
      <section aria-label="Filters" className="card filters">
        <FilterPills label="Mode" options={MODES} value={mode} onChange={setMode} />
        <FilterPills label="Where" options={WHERE} value={where} onChange={setWhere} />
        <FilterPills label="Place" options={PLACES} value={place} onChange={setPlace} />
        <div className="segmented filters__end" role="group" aria-label="View">
          {VIEWS.map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>
          ))}
        </div>
      </section>

      <div className={styles.summary}>
        {(upcoming.length > 0 || state === 'ready') && (
          <p className="count" aria-live="polite">
            {eventCount > 0 && (
              <><strong>{eventCount}</strong> {eventCount === 1 ? 'upcoming event' : 'upcoming events'}</>
            )}
            {eventCount > 0 && deadlineCount > 0 && ' · '}
            {deadlineCount > 0 && (
              <><strong>{deadlineCount}</strong> {deadlineCount === 1 ? 'application deadline' : 'application deadlines'}</>
            )}
          </p>
        )}
        <div className={styles.status}>
          <p role="status">
            {state === 'loading' && 'Checking external events…'}
            {state === 'error' && 'External event sources are unavailable. Campus events are still listed below.'}
            {state === 'ready' && feed?.partial && 'Some event sources are unavailable. Showing listings from the sources that worked. '}
            {feed && (
              <>
                {state === 'ready' && !feed.partial ? 'External events checked ' : 'Last checked '}
                <time dateTime={feed.updatedAt}>{checkedAt.format(new Date(feed.updatedAt))} IST</time>
              </>
            )}
          </p>
          {state !== 'loading' && (state === 'error' || feed?.partial) && (
            <button type="button" className={styles.action} onClick={retry}>Retry</button>
          )}
        </div>
      </div>

      {view === 'List' ? (
        <>
          {upcoming.length > 0 ? (
            <CardGallery className="event-grid" label="events">
              {upcoming.map((e) => (
                <ViewTransition key={e.id} name={`event-${e.id}`} share="campus-morph" default="none">
                <article id={`event-${e.id}`} className="event-card">
                  {e.type !== 'external' && e.imageUrl && (
                    <div
                      style={{
                        width: 'calc(100% + 40px)',
                        margin: '-20px -20px 10px -20px',
                        height: 160,
                        overflow: 'hidden',
                        borderRadius: '8px 8px 0 0',
                        background: 'var(--border, #eee)',
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={e.imageUrl}
                        alt={e.title}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="event-card__top">
                    {e.type === 'external' && e.deadlineAt ? (
                      <div className="date-block date-block--outlined">
                        <div className="date-block__mon">Apply by</div>
                        <time className="date-block__mon" dateTime={e.deadlineAt}>
                          {checkedAt.format(new Date(e.deadlineAt))} IST
                        </time>
                      </div>
                    ) : <EventDateBlock event={e} variant="card" />}
                    <div style={{ minWidth: 0 }}>
                      <h2 className="event-card__title">
                        {e.type === 'external' ? e.title : (
                          <Link href={`/events/${e.id}`} className="event-card__title-link">{e.title}</Link>
                        )}
                      </h2>
                      <p className="event-card__place">{e.place}</p>
                    </div>
                  </div>
                  <div className="chip-row">
                    <Tag className="chip" style={{ background: typeColors[e.category].bg, color: typeColors[e.category].fg }}>{e.category}</Tag>
                    <span className="chip chip--neutral">{e.mode}</span>
                    <span className="chip chip--neutral">{e.where}</span>
                    {e.type === 'external' && e.deadlineAt && (
                      <span className="chip chip--deadline">{deadlineHint(e.deadlineAt)}</span>
                    )}
                  </div>
                  {e.type === 'external' ? (
                    <div className="event-card__foot">
                      <span className={styles.source}>
                        {e.attributionUrl ? (
                          <>Source: <a href={e.attributionUrl} target="_blank" rel="noopener noreferrer">{e.source}</a>
                            {e.sourcePlatform ? ' · via ' + e.sourcePlatform : ''}</>
                        ) : 'External listing'}
                      </span>
                      <a className={styles.action} href={e.sourceUrl} target="_blank" rel="noopener noreferrer">
                        View on {e.source} <span aria-hidden="true">↗</span>
                        <span className="sr-only"> for {e.title} (opens in a new tab)</span>
                      </a>
                    </div>
                  ) : (
                    <div className="event-card__foot">
                      <span className="chip chip--deadline">
                        Closes {formatShort(statusesByEvent.get(e.id)?.registrationDeadline ?? e.registrationDeadline)}
                      </span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                        {isOrganizer && (
                          <Link
                            href={`/events/${e.id}/attendance`}
                            className="btn btn--ghost"
                            style={{ fontSize: 13, padding: '6px 12px', minHeight: 36 }}
                          >
                            📋 Attendance
                          </Link>
                        )}
                        {statusesByEvent.get(e.id)?.isRegistered && (
                          <Link
                            href={`/events/${e.id}#team-registration-title`}
                            className="btn btn--outline"
                            style={{ fontSize: 13, padding: '6px 12px', minHeight: 36 }}
                          >
                            🤝 Team & Invites
                          </Link>
                        )}
                        <EventRegistrationControl event={e} status={statusesByEvent.get(e.id)}
                          signedIn={signedIn} unavailable={registrationUnavailable} />
                      </div>
                    </div>
                  )}
                </article>
                </ViewTransition>
              ))}
            </CardGallery>
          ) : (
            state !== 'loading' && (filtering || !eventListingsUnavailable) && (
              <div className="empty">
                <h3>{filtering ? 'No matching events' : state === 'error' ? 'No upcoming campus events' : 'No upcoming events yet'}</h3>
                {filtering && activeFilters.length > 0 && (
                  <p className={styles.source}>Active filters: {activeFilters.join(' · ')}</p>
                )}
                {filtering ? (
                  <button type="button" className="btn btn--outline" onClick={() => {
                    setMode('All');
                    setWhere('All');
                    setPlace('All');
                  }}>Clear filters</button>
                ) : <Link href="/noticeboard" className="btn btn--outline">Visit the noticeboard ↗</Link>}
              </div>
            )
          )}
        </>
      ) : (
        <Calendar
          events={upcoming.filter(e => kind === 'All' || Boolean(deadline(e)) === (kind === 'Deadlines'))}
          today={today} wide selected={selectedDate} onSelect={setSelectedDate}
          toolbar={<>
            <FilterPills label="Show" options={KINDS} value={kind} onChange={setKind} />
            <p className={styles.source}>Select a date for online and in-person listings. Orange diamonds mark application deadlines in IST.</p>
          </>}
        />
      )}
    </>
  );
}
