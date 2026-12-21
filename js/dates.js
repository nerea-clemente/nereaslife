// Fechas siempre en hora local, como texto 'YYYY-MM-DD'.

export function iso(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parse(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function today() {
  return iso(new Date());
}

export function addDays(s, n) {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}

export function diffDays(a, b) {
  // días de b a a (a - b)
  return Math.round((parse(a) - parse(b)) / 86400000);
}

export function mondayOf(s) {
  const d = parse(s);
  const wd = (d.getDay() + 6) % 7; // 0 = lunes
  d.setDate(d.getDate() - wd);
  return iso(d);
}

export function weekdayIndex(s) {
  return (parse(s).getDay() + 6) % 7;
}

export function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const WEEKDAYS_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function longDate(s) {
  const d = parse(s);
  return `${WEEKDAYS[weekdayIndex(s)]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

export function shortDate(s) {
  const d = parse(s);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
}

export function rangeLabel(a, b) {
  const da = parse(a), db = parse(b);
  if (da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear()) {
    return `${da.getDate()}–${db.getDate()} ${MONTHS_SHORT[db.getMonth()]} ${db.getFullYear()}`;
  }
  return `${shortDate(a)} – ${shortDate(b)} ${db.getFullYear()}`;
}

export function relativeName(s) {
  const n = diffDays(s, today());
  if (n === 0) return 'Hoy';
  if (n === -1) return 'Ayer';
  if (n === 1) return 'Mañana';
  return WEEKDAYS[weekdayIndex(s)];
}

export function eachDay(a, b) {
  const out = [];
  for (let d = a; d <= b; d = addDays(d, 1)) out.push(d);
  return out;
}
