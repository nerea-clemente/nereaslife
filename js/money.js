// Dinero: movimientos, presupuesto por categorías, gastos fijos y planes de ahorro.
import { state } from './store.js';
import { inFinMonth } from './finmonth.js';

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
  { id: 'PLN', symbol: 'zł', name: 'Esloti' },
  { id: 'MXN', symbol: '$', name: 'Peso mexicano' },
  { id: 'CAD', symbol: '$', name: 'Dólar canadiense' },
  { id: 'AUD', symbol: '$', name: 'Dólar australiano' },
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
  m.stores ||= [];
  m.transfers ||= [];
  m.trips ||= [];
  m.wishes ||= [];
  m.reviews ||= {};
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
  return money().tx.filter((t) => inFinMonth(t.date, month));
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

// Clasificación de movimientos importados del banco.
const KEYWORDS = [
  ['super', /\b(lidl|aldi|mercadona|carrefour|dia\b|alcampo|eroski|consum|coop|spar|tesco|sainsbury|supermerc|supermarket|grocer|market|hipercor|el corte ingles super)/],
  ['fuera', /\b(restaur|cafe|caf[eé]|coffee|starbucks|mcdonald|burger|kfc|pizza|sushi|bar\b|cervec|bakery|panader|wolt|just ?eat|glovo|uber ?eats|deliveroo|too good to go)/],
  ['transporte', /\b(uber(?! ?eats)|bolt|cabify|taxi|metro|renfe|bus\b|train|tren|parking|aparcamiento|gasolin|shell|repsol|cepsa|bp\b|esso|fuel)/],
  ['suscripciones', /\b(netflix|spotify|hbo|max\.com|disney|prime video|amazon prime|apple\.com|icloud|itunes|youtube|google (one|storage)|chatgpt|openai|adobe|canva|audible|patreon|dropbox)/],
  ['salud', /\b(farmacia|pharmacy|sephora|druni|douglas|primor|rituals|lush|clinic|cl[ií]nica|dentist|dental|fisio|physio|gym|fitness|yoga|pilates|peluquer|hair|nails|u[ñn]as)/],
  ['ropa', /\b(zara|h&m|h & m|hm\.com|mango|cos\b|arket|uniqlo|primark|zalando|pull ?& ?bear|bershka|stradivarius|massimo dutti|asos|vinted|nike|adidas|& other stories)/],
  ['viajes', /\b(ryanair|vueling|iberia|easyjet|norwegian|sas\b|klm|lufthansa|air ?france|booking\.com|airbnb|hotel|hostel|expedia|skyscanner|aena|airport)/],
  ['casa', /\b(ikea|jysk|leroy|bauhaus|alquiler|rent\b|electric|luz\b|iberdrola|endesa|naturgy|agua\b|internet|fibra|movistar|vodafone|orange|seguro|insurance|comunidad)/],
  ['ocio', /\b(cine|cinema|teatro|theatre|museo|museum|concert|ticketmaster|entradas|bowling|libreria|bookstore|fnac|steam|playstation|nintendo)/],
];

export function merchantKey(text) {
  return String(text).toLowerCase()
    .replace(/æ/g, 'ae').replace(/[øœ]/g, 'o').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(compra|compra tarj\.?|tarj\.?|pago|card|visa|mastercard|pos|purchase|nota)\b/g, ' ')
    .replace(/[^a-z& ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .split(' ').slice(0, 3).join(' ');
}

export function categorize(text) {
  const m = money();
  const k = merchantKey(text);
  if (k && m.rules) {
    if (m.rules[k]) return m.rules[k];
    // Una regla corta ("netto") vale para "netto calle mayor".
    const hit = Object.keys(m.rules).filter((r) => k.startsWith(r + ' ')).sort((a, b) => b.length - a.length)[0];
    if (hit) return m.rules[hit];
  }
  const n = String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const [cat, rx] of KEYWORDS) if (rx.test(n) && m.categories.some((c) => c.id === cat)) return cat;
  return m.categories.some((c) => c.id === 'otros') ? 'otros' : m.categories[m.categories.length - 1]?.id || 'otros';
}

export function learnRule(text, cat) {
  const m = money();
  const k = merchantKey(text);
  if (!k) return;
  m.rules ||= {};
  m.rules[k] = cat;
}

export function looksLikeTransfer(text) {
  if (/\b(traspaso|transfer(encia)? (a|entre) (mis|cuentas)|own account|savings|ahorro)/i.test(text)) return true;
  const k = merchantKey(text);
  return (money().transferWords || []).some((w) => w && (` ${k} `).includes(` ${merchantKey(w)}`));
}

export const looksLikeRefund = (text) => /\b(devoluci|reembolso|abono|refund|refus|retur|tilbagebetal|kreditering)/i.test(merchantKey(text) + ' ' + String(text).toLowerCase());
