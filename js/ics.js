// Archivos .ics: el calendario del iPhone los importa y se encarga de avisar,
// aunque la app esté cerrada.

const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const ymd = (date) => date.replace(/-/g, '');
const hm = (time) => time.replace(':', '') + '00';
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

function nextDay(date) {
  const [y, m, d] = date.split('-').map(Number);
  const x = new Date(y, m - 1, d + 1);
  return `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, '0')}${String(x.getDate()).padStart(2, '0')}`;
}

// alarm: minutos antes (0 = a la hora). En eventos de todo el día, 0 avisa a las 9:00 de ese día.
export function vevent({ uid, date, time, title, note, alarm, rrule, minutes = 60 }) {
  const lines = ['BEGIN:VEVENT', `UID:${uid}@nereaslife`, `DTSTAMP:${stamp()}`];
  if (time) {
    lines.push(`DTSTART:${ymd(date)}T${hm(time)}`, `DURATION:PT${minutes}M`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${ymd(date)}`, `DTEND;VALUE=DATE:${nextDay(date)}`);
  }
  lines.push(`SUMMARY:${esc(title)}`);
  if (note) lines.push(`DESCRIPTION:${esc(note)}`);
  if (rrule) lines.push(`RRULE:${rrule}`);
  if (alarm != null && alarm !== 'none') {
    const m = Number(alarm);
    const trigger = !time && m === 0 ? 'PT9H' : m === 0 ? 'PT0M' : m % 1440 === 0 ? `-P${m / 1440}D` : `-PT${m}M`;
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(title)}`, `TRIGGER:${trigger}`, 'END:VALARM');
  }
  lines.push('END:VEVENT');
  return lines.join('\r\n');
}

export function calendarFile(events) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nereas Life//ES', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR'].join('\r\n');
}

export function openCalendarFile(events, filename) {
  // En iPhone, abrir el archivo (sin descargarlo) enseña la hoja de "Añadir al calendario".
  const file = new File([calendarFile(events)], filename, { type: 'text/calendar' });
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
