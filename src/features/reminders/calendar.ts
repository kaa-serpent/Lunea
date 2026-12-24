import { localToday, type JournalEntry, type PortableSettings } from '../../contracts';
import { nextOccurrence } from './due';
import { planReminders, type Reminder } from './plan';

const TITLE = 'Rappel';
const weekdayCodes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** Positions are part of the identifiers already in people's calendars: only append. */
const identified: Reminder['key'][] = ['daily', 'period', 'symptoms', 'pill', 'medicine', 'monthly', 'appointment'];
const TRANSITION_YEARS = 10;
const two = (value: number) => String(value).padStart(2, '0');

export const escapeText = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');

/** RFC 5545: at most 75 bytes per line, without cutting a character. */
export function fold(line: string): string {
  const encoder = new TextEncoder();
  let result = '', size = 0;
  for (const char of line) {
    const length = encoder.encode(char).length;
    if (size + length > 75) { result += '\r\n '; size = 1; }
    result += char;
    size += length;
  }
  return result;
}

/** Local wall-clock reading of a timestamp whose offset is already added. */
const stamp = (shifted: number) => new Date(shifted).toISOString().slice(0, 19).replace(/[-:]/g, '');

function offsetReader(timeZone: string) {
  const format = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', { timeZone, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  return (at: number) => {
    const part = Object.fromEntries(format.formatToParts(at).map(({ type, value }) => [type, Number(value)]));
    return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - at;
  };
}
function offsetText(offset: number) {
  const minutes = Math.abs(offset) / 60_000;
  return (offset < 0 ? '-' : '+') + two(Math.floor(minutes / 60)) + two(Math.floor(minutes % 60));
}

/** Lists the clock changes one by one: exact for every zone, without guessing its rule. */
function timeZoneLines(timeZone: string, year: number): string[] {
  const offsetAt = offsetReader(timeZone), start = Date.UTC(year - 1, 0, 1), end = Date.UTC(year + TRANSITION_YEARS, 0, 1);
  const observance = (type: string, from: number, to: number, moments: string[]) => [`BEGIN:${type}`, `DTSTART:${moments[0]}`,
    `TZOFFSETFROM:${offsetText(from)}`, `TZOFFSETTO:${offsetText(to)}`, ...(moments.length > 1 ? [`RDATE:${moments.slice(1).join(',')}`] : []), `END:${type}`];
  const changes = new Map<string, { from: number; to: number; moments: string[] }>();
  let offset = offsetAt(start);
  const lines = observance('STANDARD', offset, offset, ['19700101T000000']);
  for (let at = start; at < end; at += 7 * 86_400_000) {
    const next = offsetAt(at + 7 * 86_400_000);
    if (next === offset) continue;
    let low = at, high = at + 7 * 86_400_000;
    while (high - low > 1000) { const middle = low + Math.floor((high - low) / 2000) * 1000; if (offsetAt(middle) === offset) low = middle; else high = middle; }
    const key = `${offset}/${next}`, change = changes.get(key) ?? { from: offset, to: next, moments: [] };
    change.moments.push(stamp(high + offset));
    changes.set(key, change);
    offset = next;
  }
  for (const { from, to, moments } of changes.values()) lines.push(...observance(to > from ? 'DAYLIGHT' : 'STANDARD', from, to, moments));
  return ['BEGIN:VTIMEZONE', `TZID:${timeZone}`, ...lines, 'END:VTIMEZONE'];
}

/**
 * Calendar file of the personal reminders, or null without any upcoming one.
 * It names neither the application nor the subject: calendars are often synchronised or shared.
 */
export function remindersCalendar(settings: PortableSettings, entries: JournalEntry[], now = new Date(),
  timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): string | null {
  const events = new Map<string, { start: string; rule?: string }>();
  const groups = new Map<string, Reminder[]>();
  for (const reminder of planReminders({ ...settings, encouragementsEnabled: false }, entries, now)) {
    const key = `${reminder.key}-${reminder.slot}`;
    groups.set(key, [...groups.get(key) ?? [], reminder]);
  }
  for (const group of groups.values()) {
    const first = group[0], days = group.flatMap(item => item.weekday ?? []).sort();
    const moments = group.flatMap(item => nextOccurrence(item, now) ?? []).sort((a, b) => +a - +b);
    if (!moments.length) continue;
    const time = two(first.hour) + two(first.minute);
    events.set(first.slot === undefined ? `rappel-${identified.indexOf(first.key) + 1}` : `rappel-${time}-${days.join('') || 'tous'}`, {
      start: localToday(moments[0]).replace(/-/g, '') + 'T' + time + '00',
      rule: first.date ? undefined : first.key === 'monthly' ? 'FREQ=MONTHLY;BYMONTHDAY=1'
        : days.length ? 'FREQ=WEEKLY;BYDAY=' + days.map(day => weekdayCodes[day - 1]).join(',') : 'FREQ=DAILY',
    });
  }
  if (!events.size) return null;
  // A calendar that knows the identifier replaces its event only for a higher sequence.
  const sequence = Math.max(0, Math.floor((+now - Date.UTC(2026, 0, 1)) / 60_000));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rappels//Calendrier//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', ...timeZoneLines(timeZone, now.getFullYear())];
  for (const [uid, { start, rule }] of events) lines.push('BEGIN:VEVENT', `UID:${uid}@rappels.invalid`, `DTSTAMP:${stamp(+now)}Z`, `SEQUENCE:${sequence}`,
    `DTSTART;TZID=${timeZone}:${start}`, 'DURATION:PT5M', ...(rule ? [`RRULE:${rule}`] : []), `SUMMARY:${escapeText(TITLE)}`, 'CLASS:PRIVATE', 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(TITLE)}`, 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT');
  return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
