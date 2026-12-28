import { state, MEAL_SLOTS } from '../store.js';
import { today, addDays } from '../dates.js';
import { esc } from '../ui.js';
import { extractIngredients, keyOf } from '../ingredients.js';
import { periodStarts } from '../cycle.js';

const MIN_DAYS = 7;
const RANGES = [
  { id: '30', name: '30 días', days: 30 },
  { id: '90', name: '3 meses', days: 90 },
  { id: 'todo', name: 'Todo', days: 3650 },
];

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// Un día "con molestias": hinchazón o gases moderados o más, o alguna comida que sentó mal.
function dayInfo(d) {
  const g = d.digestion || {};
  const hasDigestion = g.hinchazon != null || g.gases != null || MEAL_SLOTS.some((s) => d.meals?.[s.id]?.feel);
  if (!hasDigestion) return null;
  const bad = Number(g.hinchazon) >= 2 || Number(g.gases) >= 2 || MEAL_SLOTS.some((s) => d.meals?.[s.id]?.feel === 'mal');
  return { bad, bloat: Number(g.hinchazon) >= 2 };
}

export function analyse(days) {
  const t = today();
  const from = addDays(t, -days + 1);
  const dates = Object.keys(state.days).filter((d) => d >= from && d <= t).sort();
  const rows = [];
  for (const date of dates) {
    const d = state.days[date];
    const info = dayInfo(d);
    if (!info) continue;
    rows.push({ date, d, ...info });
  }
  const badDays = rows.filter((r) => r.bad).length;
  const base = rows.length ? badDays / rows.length : 0;

  // Alimentos: en cuántos días salen y cuántos de esos días hubo molestias.
  const foods = new Map();
  const mealBad = new Map();
  for (const r of rows) {
    const seen = new Set();
    for (const s of MEAL_SLOTS) {
      const m = r.d.meals?.[s.id];
      for (const name of extractIngredients(m?.text)) {
        const k = keyOf(name);
        if (!seen.has(k)) {
          seen.add(k);
          const f = foods.get(k) || { name, days: 0, bad: 0 };
          f.days++;
          if (r.bad) f.bad++;
          foods.set(k, f);
        }
        if (m.feel) {
          const mb = mealBad.get(k) || { name, times: 0, mal: 0 };
          mb.times++;
          if (m.feel === 'mal') mb.mal++;
          mealBad.set(k, mb);
        }
      }
    }
  }
  const list = [...foods.values()].filter((f) => f.days >= 3);
  const suspects = list
    .map((f) => ({ ...f, rate: f.bad / f.days, mal: mealBad.get(keyOf(f.name))?.mal || 0 }))
    .filter((f) => f.bad >= 2 && f.rate >= base + 0.2)
    .sort((a, b) => b.rate - a.rate || b.days - a.days)
    .slice(0, 6);
  const safe = list
    .filter((f) => f.bad === 0 || f.bad / f.days <= Math.max(0, base - 0.25))
    .sort((a, b) => b.days - a.days)
    .slice(0, 6);

  // Otros factores: compara el % de días con molestias en cada grupo.
  const starts = new Set(periodStarts());
  const onPeriod = (date) => {
    const c = state.cycle.days[date];
    return !!(c && c.flow && c.flow !== 'manchado') || [...starts].some((s) => s <= date && addDays(s, 5) > date);
  };
  const lateDinner = (r) => {
    const time = r.d.meals?.cena?.time;
    return time ? time >= '22:00' : null;
  };
  const factors = [
    { name: 'Dormir menos de 6,5 h', test: (r) => (r.d.sleep?.hours == null ? null : r.d.sleep.hours < 6.5) },
    { name: 'Estrés alto (4 o 5)', test: (r) => (r.d.stress == null ? null : r.d.stress >= 4) },
    { name: 'Días de regla', test: (r) => onPeriod(r.date) },
    { name: 'Cenar a partir de las 22:00', test: lateDinner },
    { name: 'Días de gimnasio', test: (r) => (r.d.gym?.done == null ? null : r.d.gym.done === true) },
    { name: 'Menos de 2 owalas de agua', test: (r) => (r.d.water == null ? null : r.d.water < 2) },
  ].map((f) => {
    const yes = rows.filter((r) => f.test(r) === true);
    const no = rows.filter((r) => f.test(r) === false);
    return {
      name: f.name,
      yes: yes.length,
      no: no.length,
      yesRate: pct(yes.filter((r) => r.bad).length, yes.length),
      noRate: pct(no.filter((r) => r.bad).length, no.length),
    };
  }).filter((f) => f.yes >= 3 && f.no >= 3);

  // Deposiciones según la escala de Bristol.
  const bristol = Array(7).fill(0);
  for (const r of rows) for (const dp of r.d.digestion?.deposiciones || []) if (dp.bristol) bristol[dp.bristol - 1]++;
  const depTotal = bristol.reduce((a, b) => a + b, 0);

  // Dónde se nota la hinchazón (lo que escribes en "¿dónde y cuándo?").
  const where = rows.filter((r) => r.bloat && r.d.digestion?.hinchazonDonde).map((r) => r.d.digestion.hinchazonDonde);

  return { rows, badDays, base, suspects, safe, factors, bristol, depTotal, where };
}

export function renderPatterns(view, params) {
  const rangeId = params.get('r') || '90';
  const range = RANGES.find((r) => r.id === rangeId) || RANGES[1];
  const a = analyse(range.days);
  const enough = a.rows.length >= MIN_DAYS;

  const bar = (label, value, max, extra = '') => `
    <div class="pbar"><span>${label}</span><div class="pbar-track"><i style="width:${max ? Math.round((value / max) * 100) : 0}%"></i></div><b>${extra || value}</b></div>`;

  view.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="#/hoy" aria-label="Volver">‹</a>
      <div class="top-title"><h1>Patrones</h1><p>Digestión y lo que comes</p></div>
      <span style="width:38px"></span>
    </header>
    <nav class="month-chips">
      ${RANGES.map((r) => `<a class="chip ${r.id === range.id ? 'on' : ''}" href="#/patrones?r=${r.id}">${r.name}</a>`).join('')}
    </nav>

    ${!enough ? `
      <section class="card">
        <h2>Aún faltan datos</h2>
        <p>Llevas ${a.rows.length} ${a.rows.length === 1 ? 'día' : 'días'} con la digestión apuntada en este periodo. A partir de ${MIN_DAYS} empiezo a buscar patrones, y cuantos más días, más fiables.</p>
        <div class="progress"><i style="width:${pct(a.rows.length, MIN_DAYS)}%"></i></div>
        <p class="muted small" style="margin-top:12px">Lo que más ayuda: apuntar lo que comes, marcar cómo te ha sentado cada comida y la hinchazón y los gases del día.</p>
      </section>` : `
      <section class="card">
        <h2>Resumen</h2>
        <div class="stats">
          <div><b>${a.rows.length}</b><small>días analizados</small></div>
          <div><b>${a.badDays}</b><small>días con molestias</small></div>
          <div><b>${pct(a.badDays, a.rows.length)}%</b><small>del total</small></div>
        </div>
        <p class="muted small">Cuento como día con molestias el que tiene hinchazón o gases moderados o más, o alguna comida que te sentó mal.</p>
      </section>

      <section class="card">
        <h2>Coinciden con molestias</h2>
        ${a.suspects.length ? a.suspects.map((f) => `
          <div class="food-row">
            <div><b>${esc(f.name)}</b><small>${f.bad} de ${f.days} días con molestias${f.mal ? ` · te sentó mal ${f.mal} ${f.mal === 1 ? 'vez' : 'veces'}` : ''}</small></div>
            <span class="rate">${pct(f.bad, f.days)}%</span>
          </div>`).join('')
        : '<p class="muted small">Ningún alimento destaca por ahora. Es buena señal, o que aún hay pocos datos.</p>'}
        <p class="muted small food-note">Tu media es ${pct(a.badDays, a.rows.length)}% de días con molestias. Aquí salen los alimentos que comes a menudo y que coinciden con bastantes más molestias que tu media.</p>
      </section>

      <section class="card">
        <h2>Te suelen sentar bien</h2>
        ${a.safe.length ? a.safe.map((f) => `
          <div class="food-row">
            <div><b>${esc(f.name)}</b><small>${f.days} días · ${f.bad ? `${f.bad} con molestias` : 'sin molestias'}</small></div>
            <span class="rate ok">${pct(f.bad, f.days)}%</span>
          </div>`).join('')
        : '<p class="muted small">Todavía no hay alimentos con suficientes días para decirlo.</p>'}
      </section>

      ${a.factors.length ? `
      <section class="card">
        <h2>Otros factores</h2>
        <p class="muted small">Porcentaje de días con molestias cuando pasa esto y cuando no.</p>
        ${a.factors.map((f) => `
          <div class="factor">
            <div class="factor-name">${f.name}</div>
            ${bar('Sí', f.yesRate, 100, `${f.yesRate}%`)}
            ${bar('No', f.noRate, 100, `${f.noRate}%`)}
          </div>`).join('')}
      </section>` : ''}

      ${a.depTotal ? `
      <section class="card">
        <h2>Deposiciones</h2>
        <p class="muted small">${a.depTotal} apuntadas. Los tipos 3 y 4 son los habituales: ${pct(a.bristol[2] + a.bristol[3], a.depTotal)}% de las tuyas.</p>
        ${a.bristol.map((n, i) => bar(`Tipo ${i + 1}`, n, Math.max(...a.bristol))).join('')}
      </section>` : ''}

      ${a.where.length ? `
      <section class="card">
        <h2>Dónde lo notas</h2>
        ${(() => {
          const counts = new Map();
          for (const w of a.where) {
            const k = w.trim().toLowerCase();
            const c = counts.get(k) || { text: w.trim(), n: 0 };
            c.n++;
            counts.set(k, c);
          }
          return [...counts.values()].sort((x, y) => y.n - x.n).slice(0, 6)
            .map((c) => `<div class="food-row"><div><b>${esc(c.text)}</b></div><span class="count">${c.n} ${c.n === 1 ? 'vez' : 'veces'}</span></div>`).join('');
        })()}
      </section>` : ''}

      <p class="muted small center">Son coincidencias, no diagnósticos. Úsalo para comentarlo con tu coach.</p>
    `}
  `;
}
