// Tope semanal, día de cobro, transferencias del mes, botes y sugerencias.
import { money, monthSummary } from './money.js';
import { today, addDays, diffDays, mondayOf } from './dates.js';
import { shiftMonth, lastBusinessDay, periodStart, periodEnd, finMonthOf, inFinMonth } from './finmonth.js';

export { shiftMonth, lastBusinessDay } from './finmonth.js';

// Día de cobro con el que empezó el mes de dinero de esa fecha, y el siguiente.
export const paydayFor = (date) => periodStart(finMonthOf(date));
export const nextPayday = (date) => lastBusinessDay(finMonthOf(date));

const isTaxi = (t) => t.taxi || /\b(taxi|taxa|dantaxi|uber(?! ?eats)|bolt|viggo|cabify)\b/i.test(t.note || '');

// Gasto que cuenta para el tope semanal: las categorías marcadas (higiene, comida y limpieza).
export function weeklySpent(from, to) {
  const m = money();
  const cats = new Set(m.categories.filter((c) => c.weekly).map((c) => c.id));
  return m.tx.filter((t) => t.type === 'gasto' && cats.has(t.cat) && t.date >= from && t.date <= to)
    .reduce((a, t) => a + t.amount, 0);
}

// Tu semana: de lunes a domingo, con el tope semanal. La primera y la última semana del mes de
// dinero se reparten por días. Lo que sobra o falta pasa a la semana siguiente, y todo vuelve
// a cero con el siguiente cobro. Las compras del mes (categorías sin tope semanal) van aparte.
export function weekState(date = today()) {
  const m = money();
  const cap = Number(m.weekly) || 0;
  if (!cap) return null;
  const start = paydayFor(date);
  const next = nextPayday(date);
  const end = addDays(next, -1);
  const blocks = [];
  let carry = 0;
  for (let s = start; s <= end;) {
    const sunday = addDays(mondayOf(s), 6);
    const e = sunday < end ? sunday : end;
    const days = diffDays(e, s) + 1;
    const budget = Math.round((cap * days) / 7);
    const spent = weeklySpent(s, e);
    const b = { start: s, end: e, days, budget, carry, spent, left: budget + carry - spent };
    blocks.push(b);
    carry = b.left;
    s = addDays(e, 1);
  }
  const cur = blocks.find((b) => date >= b.start && date <= b.end) || blocks[blocks.length - 1];
  const avail = cur.budget + cur.carry;
  const status = cur.left < 0 ? 'red' : avail > 0 && cur.left / avail < 0.25 ? 'amber' : 'green';
  // Compras del mes que quedan, y si el dinero del mes llega para las semanas que faltan.
  const month = finMonthOf(date);
  const monthly = monthlyBag(month);
  const dd = dayToDay(month);
  const weeksNeed = Math.max(0, cur.left) + blocks.filter((b) => b.start > date).reduce((a, b) => a + b.budget, 0);
  const daysLeft = Math.max(1, diffDays(end, date) + 1);
  const suggest = dd && dd.free < monthly.left + weeksNeed ? Math.max(0, Math.round(((dd.free - monthly.left) / daysLeft) * 7)) : null;
  return { ...cur, status, blocks, payday: start, nextPayday: next, cap, periodEnd: end, monthly, suggest };
}

// Bolsa de compras del mes: categorías del día a día sin tope semanal (compra mensual de
// básicos, transporte, ropa, regalos). El margen va aparte.
export function monthlyBag(month) {
  const m = money();
  const cats = m.categories.filter((c) => c.flex && !c.weekly && c.kind && c.budget);
  const ids = new Set(cats.map((c) => c.id));
  const spentBy = {};
  for (const t of m.tx) if (t.type === 'gasto' && ids.has(t.cat) && inFinMonth(t.date, month)) spentBy[t.cat] = (spentBy[t.cat] || 0) + t.amount;
  const budget = cats.reduce((a, c) => a + Number(c.budget) + rolloverCarry(c, month), 0);
  const spent = Object.values(spentBy).reduce((a, x) => a + x, 0);
  const left = cats.reduce((a, c) => a + Math.max(0, Number(c.budget) + rolloverCarry(c, month) - (spentBy[c.id] || 0)), 0);
  return { cats, budget, spent, left };
}

export function taxisIn(month) {
  return money().tx.filter((t) => t.type === 'gasto' && inFinMonth(t.date, month) && isTaxi(t)).length;
}

// Categorías que acumulan lo que sobra (por ejemplo, regalos) desde el primer mes del presupuesto.
export function rolloverCarry(cat, month) {
  const m = money();
  if (!cat.rollover || !cat.budget) return 0;
  const from = m.since || month;
  let carry = 0;
  for (let mo = from; mo < month; mo = shiftMonth(mo, 1)) {
    const spent = m.tx.filter((t) => t.type === 'gasto' && t.cat === cat.id && inFinMonth(t.date, mo)).reduce((a, t) => a + t.amount, 0);
    carry += Number(cat.budget) - spent;
  }
  return Math.round(carry * 100) / 100;
}

// Transferencias que tocan en un mes: automáticas activas y las de una sola vez.
export function transfersFor(month) {
  const m = money();
  // Las automáticas salen el último día laborable, que es el primer día del mes de dinero.
  // "Desde" y "hasta" son el mes del calendario en que se hace la transferencia.
  const cal = shiftMonth(month, -1);
  return (m.transfers || []).filter((t) => (t.date ? inFinMonth(t.date, month) : (!t.start || t.start <= cal) && (!t.end || t.end >= cal)))
    .map((t) => {
      const mark = m.transfersDone?.[month]?.[t.id];
      // Lo que se mandó de verdad, si el movimiento dice otra cifra que el plan.
      const real = typeof mark === 'string' ? m.tx.find((x) => x.id === mark)?.amount : null;
      // "skip": este mes no se hace (por ejemplo, el bote cuando el mes va justo).
      return { ...t, when: t.date || lastBusinessDay(cal), done: !!mark && mark !== 'skip', skipped: mark === 'skip', real: real ?? null };
    });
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
    if (t.date) { if (t.date <= periodEnd(month)) total += Number(t.amount); continue; }
    const last = shiftMonth(month, -1);
    const from = t.start || shiftMonth(m.since || month, -1);
    for (let mo = from; mo <= last && (!t.end || mo <= t.end); mo = shiftMonth(mo, 1)) total += Number(t.amount);
  }
  return total;
}

export function lastRealBalance(goal) {
  const entries = Object.entries(goal.real || {}).sort(([a], [b]) => a.localeCompare(b));
  return entries.length ? { month: entries[entries.length - 1][0], value: entries[entries.length - 1][1] } : null;
}

// Lo que sobró del día a día en un mes (súper, transporte, wants del día a día y margen, menos lo gastado).
export function flexibleLeftover(month) {
  const m = money();
  const cats = m.categories.filter((c) => (c.weekly || c.flex) && c.budget);
  const budget = cats.reduce((a, c) => a + Number(c.budget), 0);
  const ids = new Set(cats.map((c) => c.id));
  const spent = m.tx.filter((t) => t.type === 'gasto' && ids.has(t.cat) && inFinMonth(t.date, month)).reduce((a, t) => a + t.amount, 0);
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

// Lo que queda de verdad para el día a día del mes: ingresos y dinero de antes, menos lo que
// ya ha salido y lo que aún falta (fijos sin apuntar, y ahorro o máster sin pasar). Pasar
// dinero entre tus cuentas para pagar los fijos no cuenta: los fijos ya se restan.
export function dayToDay(month = finMonthOf(today())) {
  const m = money();
  const s = monthSummary(month);
  const income = s.income || Number(m.income) || 0;
  if (!income) return null;
  const before = Number(m.startBalance?.[month]) || 0;
  const fixedLeft = m.fixed.length && !m.fixedAdded?.[month] ? m.fixed.reduce((a, f) => a + (Number(f.amount) || 0), 0) : 0;
  const owed = transfersFor(month).filter((t) => !t.done && !t.skipped && (t.goal || t.cat));
  const free = income + before - s.spent - s.saved - fixedLeft - owed.reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const end = periodEnd(month);
  const from = today() > periodStart(month) ? today() : periodStart(month);
  const days = Math.max(1, diffDays(end, from) + 1);
  return { income, realIncome: !!s.income, before, spent: s.spent, saved: s.saved, fixedLeft, owed, free, end, perWeek: Math.max(0, Math.round((free / days) * 7)) };
}
