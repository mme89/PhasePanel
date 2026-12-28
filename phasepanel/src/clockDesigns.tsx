import type { CSSProperties } from 'react';
import type { DateTimeTile } from '../shared/model';
import { groupTextColor } from './groupColor';

export type ClockDesign = NonNullable<DateTimeTile['design']>;

export const clockDesigns: {
  value: ClockDesign;
  label: string;
  /** What the design draws; other displays fall back to the classic look. */
  needs?: 'time' | 'date';
  /** Present when the design has a colour that can be changed. */
  accent?: string;
}[] = [
  { value: 'classic', label: 'Classic' },
  { value: 'flip', label: 'Flip clock', needs: 'time' },
  {
    value: 'station',
    label: 'Station clock',
    needs: 'time',
    accent: '#d0312d',
  },
  {
    value: 'digital',
    label: 'Digital display',
    needs: 'time',
    accent: '#4be37a',
  },
  {
    value: 'calendar',
    label: 'Calendar page',
    needs: 'date',
    accent: '#b3372f',
  },
];

export function designFits(design: ClockDesign, mode: DateTimeTile['mode']) {
  const needs = clockDesigns.find((item) => item.value === design)?.needs;
  return !needs || mode === 'datetime' || mode === needs;
}

export function defaultAccent(design: ClockDesign) {
  return clockDesigns.find((item) => item.value === design)?.accent;
}

const turn = (degrees: number) => `rotate(${degrees} 50 50)`;

export function StationClock({
  now,
  hour,
  minute,
  second,
  label,
  accent,
}: {
  now: number;
  hour: number;
  minute: number;
  /** Omitted when the tile does not show seconds. */
  second?: number;
  label: string;
  accent: string;
}) {
  return (
    <time
      className="clock-station"
      dateTime={new Date(now).toISOString()}
      aria-label={label}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="station-dial" cx="50" cy="50" r="48" />
        {Array.from({ length: 60 }, (_, index) => (
          <line
            key={index}
            className={index % 5 ? 'station-minute' : 'station-hour'}
            x1="50"
            x2="50"
            y1="6"
            y2={index % 5 ? 9.5 : 17}
            transform={turn(index * 6)}
          />
        ))}
        <line
          className="station-hand station-hand--hour"
          x1="50"
          x2="50"
          y1="60"
          y2="24"
          transform={turn((hour % 12) * 30 + minute / 2)}
        />
        <line
          className="station-hand station-hand--minute"
          x1="50"
          x2="50"
          y1="62"
          y2="10"
          transform={turn(minute * 6)}
        />
        {second !== undefined && (
          <g
            className="station-second"
            transform={turn(second * 6)}
            style={{ color: accent }}
          >
            <line x1="50" x2="50" y1="65" y2="24" />
            <circle cx="50" cy="21" r="4.5" />
            <circle cx="50" cy="50" r="2" />
          </g>
        )}
      </svg>
    </time>
  );
}

// Segments a–g: top, top right, bottom right, bottom, bottom left, top left,
// middle.
const segments = [
  '12,4 44,4 38,11 18,11',
  '47,7 47,46 43,50 40,43 40,14',
  '43,50 47,54 47,93 40,86 40,57',
  '18,89 38,89 44,96 12,96',
  '9,54 13,50 16,57 16,86 9,93',
  '9,7 16,14 16,43 13,50 9,46',
  '15,50 19,46 37,46 41,50 37,54 19,54',
];
const litSegments: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
};

export function DigitalClock({
  now,
  groups,
  period,
  label,
  accent,
}: {
  now: number;
  groups: string[];
  period?: string;
  label: string;
  accent: string;
}) {
  return (
    <time
      className="clock-digital"
      dateTime={new Date(now).toISOString()}
      aria-label={label}
      style={{ color: accent }}
    >
      {groups.map((group, groupIndex) => (
        <span className="digital-group" key={groupIndex} aria-hidden="true">
          {groupIndex > 0 && (
            <svg className="digital-colon" viewBox="0 0 20 100">
              <circle cx="10" cy="33" r="5" />
              <circle cx="10" cy="67" r="5" />
            </svg>
          )}
          {[...group].map((digit, digitIndex) => (
            <svg
              className="digital-digit"
              key={digitIndex}
              data-digit={digit}
              viewBox="0 0 56 100"
            >
              {segments.map((points, index) => (
                <polygon
                  key={index}
                  points={points}
                  className={
                    litSegments[digit]?.includes('abcdefg'[index])
                      ? undefined
                      : 'segment-off'
                  }
                />
              ))}
            </svg>
          ))}
        </span>
      ))}
      {period && (
        <span className="digital-period" aria-hidden="true">
          {period}
        </span>
      )}
    </time>
  );
}

export function CalendarPage({
  now,
  day,
  month,
  year,
  weekday,
  accent,
}: {
  now: number;
  day: string;
  month: string;
  year: string;
  weekday: string;
  accent: string;
}) {
  return (
    <time
      className="clock-calendar"
      dateTime={new Date(now).toISOString()}
      aria-label={`${weekday}, ${day} ${month} ${year}`}
    >
      <span
        className="calendar-month"
        aria-hidden="true"
        style={
          {
            backgroundColor: accent,
            color: groupTextColor(accent),
          } as CSSProperties
        }
      >
        {month} {year}
      </span>
      <span className="calendar-day" aria-hidden="true">
        {Number(day)}
      </span>
      <span className="calendar-weekday" aria-hidden="true">
        {weekday}
      </span>
    </time>
  );
}
