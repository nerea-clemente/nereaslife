// Rutina de mañana y de noche (piel, luz...). Solo para ti: no sale en el informe.
import { state, getDay, peekDay, save } from './store.js';
import { today, addDays, mondayOf } from './dates.js';
import { esc, sheet, toast, rerender } from './ui.js';

export function routine() {
  state.settings.routine ||= { morning: [], night: [], retinalNight: [], plan: [], mode: 'plan', patch: null };
  return state.settings.routine;
}

export const hasRoutine = () => {
  const r = state.settings.routine;
  return !!r && (r.morning?.length || r.night?.length);
};

let partPick = null;
const dayR = (date) => peekDay(date)?.routine || {};
const isRetinal = (date) => !!dayR(date).retinal;

function retinalCount(date) {
  const mon = mondayOf(date);
  let n = 0;
  for (let i = 0; i < 7; i++) if (isRetinal(addDays(mon, i))) n++;
  return n;
}

// Noches de retinal que tocan esta semana según el plan del mes.
function weeklyTarget(date) {
  const r = routine();
  if (r.mode === 'pausa') return 0;
  if (r.mode === 'alternas') return null;
  const ym = date.slice(0, 7);
  const step = [...(r.plan || [])].sort((a, b) => a.from.localeCompare(b.from)).filter((p) => p.from <= ym).pop();
  return step ? Number(step.perWeek) : 0;
}

function retinalLine(date) {
  const r = routine();
  if (!r.retinalNight?.length) return '';
  if (r.mode === 'pausa') return 'Retinal en pausa';
  const n = retinalCount(date);
  if (r.mode === 'alternas') return isRetinal(addDays(date, -1)) ? 'Retinal: hoy descansas' : 'Retinal: hoy toca';
  const t = weeklyTarget(date);
  return t ? `Retinal: ${n} de ${t} esta semana` : '';
}

function list(date, key, steps) {
  const done = dayR(date)[key] || {};
  return steps.map((s, i) => `
    <label class="check ${done[i] ? 'done' : ''}">
      <input type="checkbox" data-rstep="${key}.${i}" ${done[i] ? 'checked' : ''}>
      <span class="box"></span><span>${esc(s)}</span>
    </label>`).join('');
}

export function routineHtml(date = today()) {
  const r = routine();
  const hour = new Date().getHours();
  const part = partPick?.date === date ? partPick.part : hour < 15 ? 'm' : 'n';
  const retinal = isRetinal(date);
  const nightSteps = retinal && r.retinalNight?.length ? r.retinalNight : r.night;
  const steps = part === 'm' ? r.morning : nightSteps;
  const key = part === 'm' ? 'm' : retinal ? 'nr' : 'n';
  const doneCount = Object.values(dayR(date)[key] || {}).filter(Boolean).length;
  const everRetinal = Object.values(state.days).some((d) => d?.routine?.retinal);
  return `
    <section class="card routine" data-routine="${date}">
      <div class="card-head"><h2>Rutina</h2><button type="button" class="link" data-redit>Editar ›</button></div>
      <nav class="segmented">
        <button type="button" class="${part === 'm' ? 'on' : ''}" data-rpart="m">Mañana</button>
        <button type="button" class="${part === 'n' ? 'on' : ''}" data-rpart="n">Noche${retinal ? ' de retinal' : ''}</button>
      </nav>
      ${steps.length ? list(date, key, steps) : '<p class="muted small">Sin pasos todavía.</p>'}
      ${steps.length && doneCount >= steps.length ? '<p class="small routine-done">Hecha</p>' : ''}
      ${part === 'n' && r.retinalNight?.length ? `
        <div class="routine-foot">
          <span class="muted small">${retinalLine(date)}</span>
          ${r.mode !== 'pausa' ? `<button type="button" class="link" data-rretinal>${retinal ? 'Hoy no hay retinal' : 'Esta noche retinal'}</button>` : ''}
        </div>
        ${!r.patch && !everRetinal && r.mode !== 'pausa' ? `
          <div class="routine-foot">
            <span class="small">Antes de la primera vez, prueba detrás de la oreja un par de días.</span>
            <button type="button" class="link" data-rpatch>Hecha</button>
          </div>` : ''}` : ''}
    </section>`;
}

export function bindRoutine(view) {
  view.addEventListener('change', (e) => {
    const input = e.target.closest('[data-rstep]');
    if (!input) return;
    const date = input.closest('[data-routine]').dataset.routine;
    const [key, i] = input.dataset.rstep.split('.');
    const day = getDay(date);
    day.routine ||= {};
    day.routine[key] ||= {};
    day.routine[key][i] = input.checked;
    save();
    rerender();
  });
  view.addEventListener('click', (e) => {
    const box = e.target.closest('[data-routine]');
    if (!box) return;
    const date = box.dataset.routine;
    const part = e.target.closest('[data-rpart]');
    if (part) { partPick = { date, part: part.dataset.rpart }; rerender(); return; }
    if (e.target.closest('[data-rretinal]')) {
      const day = getDay(date);
      day.routine ||= {};
      day.routine.retinal = !day.routine.retinal;
      save(); rerender(); return;
    }
    if (e.target.closest('[data-rpatch]')) { routine().patch = today(); save(); rerender(); return; }
    if (e.target.closest('[data-redit]')) openRoutineEdit();
  });
}

const MODES = [['plan', 'Según el plan'], ['alternas', 'Noches alternas'], ['pausa', 'En pausa']];

export function openRoutineEdit() {
  const r = routine();
  const { node, close } = sheet(`
    <h2>Rutina</h2>
    <p class="muted small">Un paso por línea.</p>
    <label class="row-label">Mañana</label>
    <textarea class="field" rows="5" data-f="morning">${esc(r.morning.join('\n'))}</textarea>
    <label class="row-label">Noche</label>
    <textarea class="field" rows="4" data-f="night">${esc(r.night.join('\n'))}</textarea>
    <label class="row-label">Noche de retinal</label>
    <textarea class="field" rows="5" data-f="retinalNight">${esc((r.retinalNight || []).join('\n'))}</textarea>
    <label class="row-label">Retinal</label>
    <div class="chips">${MODES.map(([v, l]) => `<button type="button" class="chip ${r.mode === v ? 'on' : ''}" data-mode="${v}">${l}</button>`).join('')}</div>
    <label class="row-label">Plan: noches por semana desde cada mes</label>
    <textarea class="field" rows="3" data-f="plan" placeholder="2027-01 1">${esc((r.plan || []).map((p) => `${p.from} ${p.perWeek}`).join('\n'))}</textarea>
    <div class="actions"><button type="button" class="btn" data-save>Guardar</button><button type="button" class="btn ghost" data-close>Cancelar</button></div>
  `);
  let mode = r.mode || 'plan';
  node.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { mode = m.dataset.mode; node.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === m)); return; }
    if (!e.target.closest('[data-save]')) return;
    const lines = (f) => node.querySelector(`[data-f="${f}"]`).value.split('\n').map((s) => s.trim()).filter(Boolean);
    r.morning = lines('morning');
    r.night = lines('night');
    r.retinalNight = lines('retinalNight');
    r.plan = lines('plan').map((l) => l.match(/^(\d{4}-\d{2})\s+(\d+)/)).filter(Boolean).map((m) => ({ from: m[1], perWeek: Number(m[2]) }));
    r.mode = mode;
    save(); close(); toast('Rutina guardada'); rerender();
  });
}

// Importar desde un archivo { kind: 'nereaslife-routine', routine: {...} }.
export function importRoutine(data) {
  const r = routine();
  for (const k of ['morning', 'night', 'retinalNight', 'plan', 'mode']) if (data.routine?.[k] !== undefined) r[k] = data.routine[k];
  save();
}
