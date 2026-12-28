// Dinero: movimientos, presupuesto por categorías, gastos fijos y planes de ahorro.
import { state } from './store.js';

export const DEFAULT_CATEGORIES = [
  { id: 'casa', name: 'Casa', budget: null },
  { id: 'super', name: 'Supermercado', budget: null },
  { id: 'fuera', name: 'Comer fuera', budget: null },
  { id: 'transporte', name: 'Transporte', budget: null },
  { id: 'salud', name: 'Salud y belleza', budget: null },
  { id: 'ropa', name: 'Ropa', budget: null },
  { id: 'ocio', name: 'Ocio y planes', budget: null },
  { id: 'suscripciones', name: 'Suscripciones', budget: null },
  { id: 'viajes', name: 'Viajes', budget: null },
  { id: 'otros', name: 'Otros', budget: null },
];

export const CURRENCIES = [
  { id: 'EUR', symbol: '€', name: 'Euro' },
  { id: 'DKK', symbol: 'kr', name: 'Corona danesa' },
  { id: 'SEK', symbol: 'kr', name: 'Corona sueca' },
  { id: 'NOK', symbol: 'kr', name: 'Corona noruega' },
  { id: 'GBP', symbol: '£', name: 'Libra' },
  { id: 'USD', symbol: '$', name: 'Dólar' },
  { id: 'CHF', symbol: 'CHF', name: 'Franco suizo' },
];

export function money() {
  state.money ||= {};
  const m = state.money;
  m.currency ||= 'EUR';
  m.alt ??= '';
  m.altRate ??= null;
  m.income ??= null;
  m.categories ||= DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  m.tx ||= [];
  m.fixed ||= [];
  m.fixedAdded ||= {};
  m.goals ||= [];
  return m;
}

const fmtNum = (n, dec) => n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' });

// 1234.5 → "1.234,50 €". Con otra moneda configurada añade el equivalente: "8.500 kr (1.140 €)".
export function fmtMoney(n, { alt = true, dec } = {}) {
  const m = money();
  const cur = CURRENCIES.find((c) => c.id === m.currency) || CURRENCIES[0];
  const d = dec ?? (Math.abs(n) >= 1000 || Number.isInteger(n) ? 0 : 2);
  const main = `${fmtNum(n, d)} ${cur.symbol}`;
  if (!alt || !m.alt || !m.altRate || m.alt === m.currency) return main;
  const a = CURRENCIES.find((c) => c.id === m.alt);
  return `${main} <small class="alt">(${fmtNum(n * m.altRate, 0)} ${a?.symbol || m.alt})</small>`;
}

export const symbol = () => (CURRENCIES.find((c) => c.id === money().currency) || CURRENCIES[0]).symbol;

export function monthTx(month) {
  return money().tx.filter((t) => t.date.startsWith(month));
}

export function monthSummary(month) {
  const m = money();
  const tx = monthTx(month);
  const income = tx.filter((t) => t.type === 'ingreso').reduce((a, t) => a + t.amount, 0);
  const spent = tx.filter((t) => t.type === 'gasto').reduce((a, t) => a + t.amount, 0);
  const saved = tx.filter((t) => t.type === 'ahorro').reduce((a, t) => a + t.amount, 0);
  const byCat = m.categories.map((c) => ({
    ...c,
    spent: tx.filter((t) => t.type === 'gasto' && t.cat === c.id).reduce((a, t) => a + t.amount, 0),
  }));
  const budget = m.categories.reduce((a, c) => a + (Number(c.budget) || 0), 0);
  return { tx, income, spent, saved, byCat, budget };
}

// Cuánto hay que apartar al mes para llegar a la meta en la fecha.
export function goalPlan(g, from = new Date()) {
  const saved = (Number(g.initial) || 0) + money().tx.filter((t) => t.type === 'ahorro' && t.goal === g.id).reduce((a, t) => a + t.amount, 0);
  const left = Math.max(0, (Number(g.target) || 0) - saved);
  let months = null;
  if (g.deadline) {
    const [y, mo] = g.deadline.split('-').map(Number);
    months = Math.max(1, (y - from.getFullYear()) * 12 + (mo - 1 - from.getMonth()) + 1);
  }
  return { saved, left, months, perMonth: months ? left / months : null, pct: g.target ? Math.min(100, Math.round((saved / g.target) * 100)) : 0 };
}
