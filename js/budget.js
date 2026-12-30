// Tope semanal, día de cobro, transferencias del mes, botes y sugerencias.
import { money } from './money.js';
import { today, addDays, diffDays, iso } from './dates.js';

const ym = (d) => d.slice(0, 7);
export const shiftMonth = (month, n) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Último día laborable (lunes a viernes) del mes. No tiene en cuenta festivos.
export function lastBusinessDay(month) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m, 0);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
  return iso(d);
}

export function paydayFor(date) {
  const p = lastBusinessDay(ym(date));
  return date >= p ? p : lastBusinessDay(shiftMonth(ym(date), -1));
}
export function nextPayday(date) {
  const p = lastBusinessDay(ym(date));
  return date < p ? p : lastBusinessDay(shiftMonth(ym(date), 1));
}

const isTaxi = (t) => t.taxi || /\b(taxi|taxa|dantaxi|uber(?! ?eats)|bolt|viggo|cabify)\b/i.test(t.note || '');

export const personal = (t) => !t.business;

// Gasto que cuenta para el tope semanal: categorías marcadas como "del día a día".
export function weeklySpent(from, to) {
  const m = money();
  const cats = new Set(m.categories.filter((c) => c.weekly).map((c) => c.id));
  return m.tx.filter((t) => t.type === 'gasto' && personal(t) && cats.has(t.cat) && t.date >= from && t.date <= to)
    .reduce((a, t) => a + t.amount, 0);
}

// Semanas de 7 días desde el cobro. Lo que sobra o falta pasa a la semana siguiente
// y todo vuelve a cero con el siguiente cobro.
export function weekState(date = today()) {
  const m = money();
  const cap = Number(m.weekly) || 0;
  if (!cap) return null;
  const start = paydayFor(date);
  const next = nextPayday(date);
  const end = addDays(next, -1);
  const blocks = [];
  let carry = 0;
  for (let s = start; s <= end; s = addDays(s, 7)) {
    const e = addDays(s, 6) < end ? addDays(s, 6) : end;
    const days = diffDays(e, s) + 1;
    const budget = Math.round((cap * days) / 7);
    const spent = weeklySpent(s, e);
    const b = { start: s, end: e, days, budget, carry, spent, left: budget + carry - spent };
    blocks.push(b);
    carry = b.left;
  }
  const cur = blocks.find((b) => date >= b.start && date <= b.end) || blocks[blocks.length - 1];
  const avail = cur.budget + cur.carry;
  const status = cur.left < 0 ? 'red' : avail > 0 && cur.left / avail < 0.25 ? 'amber' : 'green';
  return { ...cur, status, blocks, payday: start, nextPayday: next, cap };
}

export function taxisIn(month) {
  return money().tx.filter((t) => t.type === 'gasto' && personal(t) && t.date.startsWith(month) && isTaxi(t)).length;
}

// Categorías que acumulan lo que sobra (por ejemplo, regalos) desde el primer mes del presupuesto.
export function rolloverCarry(cat, month) {
  const m = money();
  if (!cat.rollover || !cat.budget) return 0;
  const from = m.since || month;
  let carry = 0;
  for (let mo = from; mo < month; mo = shiftMonth(mo, 1)) {
    const spent = m.tx.filter((t) => t.type === 'gasto' && personal(t) && t.cat === cat.id && t.date.startsWith(mo)).reduce((a, t) => a + t.amount, 0);
    carry += Number(cat.budget) - spent;
  }
  return Math.round(carry * 100) / 100;
}

// Transferencias que tocan en un mes: automáticas activas y las de una sola vez.
export function transfersFor(month) {
  const m = money();
  return (m.transfers || []).filter((t) => (t.date ? t.date.startsWith(month) : (!t.start || t.start <= month) && (!t.end || t.end >= month)))
    .map((t) => ({ ...t, when: t.date || lastBusinessDay(month), done: !!m.transfersDone?.[month]?.[t.id] }));
}

export function setTransferDone(t, month, done, uid) {
  const m = money();
  m.transfersDone ||= {};
  const d = (m.transfersDone[month] ||= {});
  const prev = d[t.id];
  if (typeof prev === 'string') m.tx = m.tx.filter((x) => x.id !== prev);
  delete d[t.id];
  if (!done) return;
  // Pasar dinero a un bote o a la cuenta de ahorro cuenta como aportación; al máster, como gasto.
  if (t.goal) {
    const id = uid();
    m.tx.push({ id, date: t.when, amount: Number(t.amount), type: 'ahorro', goal: t.goal, cat: null, note: `Transferencia a ${t.to}`, transfer: t.id });
    d[t.id] = id;
  } else if (t.cat) {
    const id = uid();
    m.tx.push({ id, date: t.when, amount: Number(t.amount), type: 'gasto', cat: t.cat, note: `Transferencia a ${t.to}`, transfer: t.id });
    d[t.id] = id;
  } else {
    d[t.id] = true;
  }
}

// Saldo previsto de una meta según las transferencias planeadas.
export function plannedBalance(goal, month) {
  const m = money();
  let total = Number(goal.initial) || 0;
  for (const t of m.transfers || []) {
    if (t.goal !== goal.id) continue;
    if (t.date) { if (ym(t.date) <= month) total += Number(t.amount); continue; }
    const from = t.start || m.since || month;
    for (let mo = from; mo <= month && (!t.end || mo <= t.end); mo = shiftMonth(mo, 1)) total += Number(t.amount);
  }
  return total;
}

export function lastRealBalance(goal) {
  const entries = Object.entries(goal.real || {}).sort(([a], [b]) => a.localeCompare(b));
  return entries.length ? { month: entries[entries.length - 1][0], value: entries[entries.length - 1][1] } : null;
}

// Lo que sobró del día a día en un mes (presupuesto de esas categorías menos lo gastado).
export function flexibleLeftover(month) {
  const m = money();
  const cats = m.categories.filter((c) => c.weekly && c.budget);
  const budget = cats.reduce((a, c) => a + Number(c.budget), 0);
  const ids = new Set(cats.map((c) => c.id));
  const spent = m.tx.filter((t) => t.type === 'gasto' && personal(t) && ids.has(t.cat) && t.date.startsWith(month)).reduce((a, t) => a + t.amount, 0);
  return budget - spent;
}

export function klarnaMonths(date = today()) {
  const since = money().klarnaFreeSince;
  if (!since || date < since) return null;
  const [y1, m1, d1] = since.split('-').map(Number);
  const [y2, m2, d2] = date.split('-').map(Number);
  return Math.max(0, (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0));
}

export const WISH_HOURS = 48;
export const wishReadyAt = (w) => new Date(new Date(w.added).getTime() + WISH_HOURS * 3600e3);
