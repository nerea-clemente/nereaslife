// Rutina: cada mañana, cada noche y tareas de la semana, cada dos semanas o del mes.
// Solo para ti: no sale en el informe.
import { state, getDay, peekDay, save } from './store.js';
import { today, addDays, mondayOf, shortDate, WEEKDAYS, weekdayIndex } from './dates.js';
import { esc, sheet, toast, rerender } from './ui.js';

const LISTS = ['morning', 'night', 'retinalNight', 'weekly', 'biweekly', 'monthly', 'badDay'];

export function routine() {
  state.settings.routine ||= {};
  const r = state.settings.routine;
  for (const k of LISTS) r[k] ||= [];
  r.plan ||= [];
  r.mode ||= 'plan';
  r.done ||= {};
  return r;
}

export const hasRoutine = () => {
  const r = state.settings.routine;
  return !!r && LISTS.some((k) => r[k]?.length);
};

let partPick = null;
const dayR = (date) => peekDay(date)?.routine || {};
const isRetinal = (date) => !!dayR(date).retinal;
const taskId = (every, text) => `${every}:${text.toLowerCase().replace(/[^a-z0-9áéíóúñü]+/g, '-').slice(0, 40)}`;

// ---------- Retinal ----------

function retinalCount(date) {
  const mon = mondayOf(date);
  let n = 0;
  for (let i = 0; i < 7; i++) if (isRetinal(addDays(mon, i))) n++;
  return n;
}

function weeklyTarget(date) {
  const r = routine();
  if (r.mode === 'pausa') return 0;
  if (r.mode === 'alternas') return null;
  const ym = date.slice(0, 7);
  const step = [...r.plan].sort((a, b) => a.from.localeCompare(b.from)).filter((p) => p.from <= ym).pop();
  return step ? Number(step.perWeek) : 0;
}

function retinalLine(date) {
  const r = routine();
  if (r.mode === 'pausa') return 'Retinal en pausa';
  if (r.mode === 'alternas') return isRetinal(addDays(date, -1)) ? 'Retinal: hoy descansas' : 'Retinal: hoy toca';
  const t = weeklyTarget(date);
  return t ? `Retinal: ${retinalCount(date)} de ${t} esta semana` : '';
}

// ---------- Tareas con frecuencia ----------

// Inicio del periodo actual de cada tarea: lunes, lunes de hace una semana (cada dos) o día 1.
function periodStart(every, date) {
  if (every === 'week') return mondayOf(date);
  if (every === '2weeks') return addDays(mondayOf(date), -7);
  return `${date.slice(0, 7)}-01`;
}

function taskState(every, text, date) {
  const rec = routine().done[taskId(every, text)];
  const last = rec?.date || null;
  return { last, done: !!last && last >= periodStart(every, date) && last <= date, thisWeek: !!last && last >= mondayOf(date) };
}

function periodicRows(every, steps, date) {
  return steps.map((s) => {
    const st = taskState(every, s, date);
    // Cada dos semanas: si se hizo la semana pasada, aún no toca.
    const resting = every === '2weeks' && st.done && !st.thisWeek;
    const note = st.done ? (resting ? `hecha el ${shortDate(st.last)}, toca la semana que viene` : st.thisWeek ? WEEKDAYS[weekdayIndex(st.last)].toLowerCase() : `hecha el ${shortDate(st.last)}`) : '';
    return `
      <label class="check ${st.done ? 'done' : ''}">
        <input type="checkbox" data-rtask="${every}" data-rtext="${esc(s)}" ${st.done ? 'checked' : ''}>
        <span class="box"></span><span>${esc(s)}${note ? ` <small class="muted">${note}</small>` : ''}</span>
      </label>`;
  }).join('');
}

function periodicCount(date) {
  const r = routine();
  let total = 0, done = 0;
  for (const [every, key] of [['week', 'weekly'], ['2weeks', 'biweekly'], ['month', 'monthly']]) {
    for (const s of r[key]) { total++; if (taskState(every, s, date).done) done++; }
  }
  return { total, done };
}

// ---------- Tarjeta ----------

function dailyRows(date, key, steps) {
  const done = dayR(date)[key] || {};
  return steps.map((s, i) => `
    <label class="check ${done[i] ? 'done' : ''}">
      <input type="checkbox" data-rstep="${key}.${i}" ${done[i] ? 'checked' : ''}>
      <span class="box"></span><span>${esc(s)}</span>
    </label>`).join('');
}

const allDone = (date, key, steps) => steps.length > 0 && steps.every((_, i) => dayR(date)[key]?.[i]);

export function routineHtml(date = today()) {
  const r = routine();
  const bad = !!dayR(date).bad;
  const head = `
    <div class="card-head"><div><span class="hand">Little rituals</span><h2>Rutina</h2></div><button type="button" class="link" data-redit>Editar ›</button></div>`;

  if (bad) {
    return `
    <section class="area pink routine" data-routine="${date}">
      ${head}
      <p class="small routine-note">Slow day. Con esto cuenta como hecho, y lo que no hagas no se acumula para mañana.</p>
      ${dailyRows(date, 'bad', r.badDay)}
      ${allDone(date, 'bad', r.badDay) ? '<p class="small routine-done">Hecho</p>' : ''}
      <div class="routine-foot"><span></span><button type="button" class="link" data-rbad>Volver al día normal</button></div>
    </section>`;
  }

  const hour = new Date().getHours();
  const part = partPick?.date === date ? partPick.part : hour < 15 ? 'm' : 'n';
  const retinal = isRetinal(date);
  const pc = periodicCount(date);
  const everRetinal = Object.values(state.days).some((d) => d?.routine?.retinal);
  let body = '';
  if (part === 'm') {
    body = r.morning.length ? dailyRows(date, 'm', r.morning) : '<p class="muted small">Sin pasos todavía.</p>';
    if (allDone(date, 'm', r.morning)) body += '<p class="small routine-done">Hecha</p>';
  } else if (part === 'n') {
    const steps = retinal && r.retinalNight.length ? r.retinalNight : r.night;
    const key = retinal ? 'nr' : 'n';
    body = steps.length ? dailyRows(date, key, steps) : '<p class="muted small">Sin pasos todavía.</p>';
    if (allDone(date, key, steps)) body += '<p class="small routine-done">Hecha</p>';
    if (r.retinalNight.length) {
      body += `
        <div class="routine-foot">
          <span class="muted small">${retinalLine(date)}</span>
          ${r.mode !== 'pausa' ? `<button type="button" class="link" data-rretinal>${retinal ? 'Hoy no hay retinal' : 'Esta noche retinal'}</button>` : ''}
        </div>`;
      if (!r.patch && !everRetinal && r.mode !== 'pausa') {
        body += `
        <div class="routine-foot">
          <span class="small">Antes de la primera vez, prueba detrás de la oreja un par de días.</span>
          <button type="button" class="link" data-rpatch>Hecha</button>
        </div>`;
      }
    }
  } else {
    const group = (label, every, key) => r[key].length ? `<div class="row-label">${label}</div>${periodicRows(every, r[key], date)}` : '';
    body = `
      ${group('Esta semana, el día que te venga bien', 'week', 'weekly')}
      ${group('Cada dos semanas', '2weeks', 'biweekly')}
      ${group('Este mes', 'month', 'monthly')}`;
  }

  return `
    <section class="area pink routine" data-routine="${date}">
      ${head}
      <nav class="segmented">
        <button type="button" class="${part === 'm' ? 'on' : ''}" data-rpart="m">Mañana</button>
        <button type="button" class="${part === 'n' ? 'on' : ''}" data-rpart="n">Noche${retinal ? ' de retinal' : ''}</button>
        ${pc.total ? `<button type="button" class="${part === 's' ? 'on' : ''}" data-rpart="s">Semana <small>${pc.done}/${pc.total}</small></button>` : ''}
      </nav>
      ${body}
    </section>`;
}

export const isSlowDay = (date = today()) => !!peekDay(date)?.routine?.bad;

// Lista corta del slow day, con la misma lógica de casillas que la rutina.
export function slowListHtml(date = today()) {
  const r = routine();
  const steps = r.badDay.length ? r.badDay : ['Comer algo que te siente bien', 'Agua', 'Limpiar la cara'];
  return `
    <div class="slow-list" data-routine="${date}">
      ${dailyRows(date, 'bad', steps)}
    </div>`;
}

// Activa o quita el slow day de un día.
export function setSlowDay(date, on) {
  const day = getDay(date);
  day.routine ||= {};
  day.routine.bad = on;
  save();
}

export function bindRoutine(view) {
  view.addEventListener('change', (e) => {
    const box = e.target.closest('[data-routine]');
    if (!box) return;
    const date = box.dataset.routine;
    const step = e.target.closest('[data-rstep]');
    if (step) {
      const [key, i] = step.dataset.rstep.split('.');
      const day = getDay(date);
      day.routine ||= {};
      day.routine[key] ||= {};
      day.routine[key][i] = step.checked;
      save(); rerender(); return;
    }
    const task = e.target.closest('[data-rtask]');
    if (task) {
      const r = routine();
      const id = taskId(task.dataset.rtask, task.dataset.rtext);
      const rec = r.done[id];
      if (task.checked) r.done[id] = { date, prev: rec?.date || null };
      else if (rec?.prev) r.done[id] = { date: rec.prev, prev: null };
      else delete r.done[id];
      save(); rerender();
    }
  });
  view.addEventListener('click', (e) => {
    const box = e.target.closest('[data-routine]');
    if (!box) return;
    const date = box.dataset.routine;
    const part = e.target.closest('[data-rpart]');
    if (part) { partPick = { date, part: part.dataset.rpart }; rerender(); return; }
    const flip = (k) => { const day = getDay(date); day.routine ||= {}; day.routine[k] = !day.routine[k]; save(); rerender(); };
    if (e.target.closest('[data-rretinal]')) return flip('retinal');
    if (e.target.closest('[data-rbad]')) return flip('bad');
    if (e.target.closest('[data-rpatch]')) { routine().patch = today(); save(); rerender(); return; }
    if (e.target.closest('[data-redit]')) openRoutineEdit();
  });
}

// ---------- Editar ----------

const MODES = [['plan', 'Según el plan'], ['alternas', 'Noches alternas'], ['pausa', 'En pausa']];
const FIELDS = [
  ['morning', 'Cada mañana', 4], ['night', 'Cada noche', 5], ['weekly', 'Una vez por semana', 6],
  ['biweekly', 'Cada dos semanas', 2], ['monthly', 'Una vez al mes', 3], ['badDay', 'Slow day', 4],
  ['retinalNight', 'Noche de retinal', 5],
];

export function openRoutineEdit() {
  const r = routine();
  const { node, close } = sheet(`
    <h2>Rutina</h2>
    <p class="muted small">Un paso por línea.</p>
    ${FIELDS.map(([k, l, rows]) => `
      <div class="row-label">${l}</div>
      <textarea class="field" rows="${rows}" data-f="${k}">${esc(r[k].join('\n'))}</textarea>`).join('')}
    <div class="row-label">Retinal</div>
    <div class="chips">${MODES.map(([v, l]) => `<button type="button" class="chip ${r.mode === v ? 'on' : ''}" data-mode="${v}">${l}</button>`).join('')}</div>
    <div class="row-label">Plan: noches por semana desde cada mes</div>
    <textarea class="field" rows="3" data-f="plan" placeholder="2027-01 1">${esc(r.plan.map((p) => `${p.from} ${p.perWeek}`).join('\n'))}</textarea>
    <div class="actions"><button type="button" class="btn" data-save>Guardar</button><button type="button" class="btn ghost" data-close>Cancelar</button></div>
  `);
  let mode = r.mode;
  node.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; node.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === m)); return; }
    if (!e.target.closest('[data-save]')) return;
    const lines = (f) => node.querySelector(`[data-f="${f}"]`).value.split('\n').map((s) => s.trim()).filter(Boolean);
    for (const [k] of FIELDS) r[k] = lines(k);
    r.plan = lines('plan').map((l) => l.match(/^(\d{4}-\d{2})\s+(\d+)/)).filter(Boolean).map((x) => ({ from: x[1], perWeek: Number(x[2]) }));
    r.mode = mode;
    save(); close(); toast('Rutina guardada'); rerender();
  });
}

// Importar desde un archivo { kind: 'nereaslife-routine', routine: {...} }.
export function importRoutine(data) {
  const r = routine();
  for (const k of [...LISTS, 'plan', 'mode']) if (data.routine?.[k] !== undefined) r[k] = data.routine[k];
  save();
}
