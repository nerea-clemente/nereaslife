// El mes de dinero va de cobro a cobro: empieza el último día laborable del mes anterior
// (cuando entra la nómina y salen las transferencias). "Enero" = del último día laborable
// de diciembre al día antes del último día laborable de enero.
import { state } from './store.js';
import { iso, addDays } from './dates.js';

const pad = (n) => String(n).padStart(2, '0');
const daysIn = (month) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
export const ym = (d) => d.slice(0, 7);

export const shiftMonth = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

// Último día laborable: lunes a viernes, sin los días que el banco cierra (lista en Dinero).
export function lastBusinessDay(month) {
  const closed = new Set(state.money?.holidays || []);
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m, 0);
  while (d.getDay() === 0 || d.getDay() === 6 || closed.has(iso(d))) d.setDate(d.getDate() - 1);
  return iso(d);
}

export const periodStart = (month) => lastBusinessDay(shiftMonth(month, -1));
export const periodEnd = (month) => addDays(lastBusinessDay(month), -1);
export const finMonthOf = (date) => (date >= lastBusinessDay(ym(date)) ? shiftMonth(ym(date), 1) : ym(date));
export const inFinMonth = (date, month) => date >= periodStart(month) && date <= periodEnd(month);

// Fecha de un cobro que cae el día "day" dentro de ese mes de dinero.
export function dateInFinMonth(month, day) {
  const start = periodStart(month);
  const prev = ym(start);
  const a = `${prev}-${pad(Math.min(day, daysIn(prev)))}`;
  if (a >= start) return a;
  const b = `${month}-${pad(Math.min(day, daysIn(month)))}`;
  return b <= periodEnd(month) ? b : periodEnd(month);
}
