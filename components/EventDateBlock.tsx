import type { CampusEvent } from '@/lib/types';
import { typeColors } from '@/lib/colors';
import { MONTHS_SHORT, dayRange, formatEventDateRange, formatShort, parseDate } from '@/lib/dates';

type Props = {
  event: Pick<CampusEvent, 'category' | 'start' | 'end'>;
  variant?: 'agenda' | 'card';
};

export default function EventDateBlock({ event, variant = 'agenda' }: Props) {
  const c = typeColors[event.category];
  const start = parseDate(event.start);
  const crossesMonth = event.end && event.start.slice(0, 7) !== event.end.slice(0, 7);
  return (
    <div
      className={`date-block${variant === 'card' ? ' date-block--outlined' : ''}`}
      style={{ background: c.bg, color: c.fg }}
      title={formatEventDateRange(event.start, event.end)}
    >
      <div className="date-block__mon">{MONTHS_SHORT[start.getMonth()]}</div>
      <div className="date-block__day">{crossesMonth ? start.getDate() : dayRange(event)}</div>
      {crossesMonth && event.end && <div className="date-block__mon">to {formatShort(event.end)}</div>}
    </div>
  );
}
