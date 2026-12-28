// Todo se guarda en este dispositivo (localStorage). Nada sale del móvil
// salvo cuando exportas un PDF o una copia de seguridad.

const KEY = 'nereaslife:v1';

export const MEAL_SLOTS = [
  { id: 'desayuno', name: 'Desayuno' },
  { id: 'comida', name: 'Comida' },
  { id: 'snack', name: 'Snack' },
  { id: 'cena', name: 'Cena' },
  { id: 'extra', name: 'Otros / picoteo' },
];

// Las franjas que vienen en el menú semanal (sin "otros").
export const MENU_SLOTS = MEAL_SLOTS.filter((s) => s.id !== 'extra');

export const MOMENTS = [
  { id: 'manana', name: 'Por la mañana' },
  { id: 'comida', name: 'Con la comida' },
  { id: 'cena', name: 'Con la cena' },
  { id: 'cualquiera', name: 'En algún momento del día' },
  { id: 'dormir', name: 'Antes de dormir' },
];

const DEFAULT_SUPPLEMENTS = [
  { id: 'inositol-am', name: 'Inositol', dose: '2 cápsulas', moment: 'manana' },
  { id: 'omega3', name: 'Omega 3', dose: '', moment: 'comida' },
  { id: 'inositol-pm', name: 'Inositol', dose: '2 cápsulas', moment: 'cena' },
  { id: 'vitd3', name: 'Vitamina D3', dose: '', moment: 'cualquiera' },
  { id: 'magnesio', name: 'Magnesio', dose: '', moment: 'dormir' },
  // Nombre genérico a propósito: el código es público. Se cambia en Ajustes.
  { id: 'medicacion', name: 'Medicación', dose: '', moment: 'cualquiera' },
];

const DEFAULT_HABITS = [
  { id: 'estirar', name: 'Estirar 10 minutos' },
  { id: 'leer', name: 'Leer antes de dormir' },
  { id: 'pantallas', name: 'Sin móvil en la cama' },
];

// Hora a la que salta el recordatorio de cada momento del día.
export const DEFAULT_SUPP_TIMES = { manana: '08:30', comida: '14:00', cena: '21:00', cualquiera: '12:00', dormir: '23:00' };

export function defaultState() {
  return {
    version: 1,
    settings: {
      name: 'Nerea',
      coachName: '',
      cycleLength: 28,
      periodLength: 5,
      supplements: DEFAULT_SUPPLEMENTS.map((s) => ({ ...s })),
      lastBackup: null,
      bottleMl: 750,
      waterGoal: 3,
      habits: DEFAULT_HABITS.map((h) => ({ ...h })),
      suppTimes: { ...DEFAULT_SUPP_TIMES },
    },
    days: {},
    cycle: { days: {} },
    menus: {},
    plan: { years: {} },
    inbox: [],
    events: [],
    shopping: {},
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const data = JSON.parse(raw);
    return migrate(data);
  } catch (e) {
    console.error('No se pudo leer el guardado', e);
    return defaultState();
  }
}

function migrate(data) {
  const base = defaultState();
  return {
    ...base,
    ...data,
    settings: { ...base.settings, ...(data.settings || {}) },
    cycle: { days: {}, ...(data.cycle || {}) },
    days: data.days || {},
    menus: data.menus || {},
    plan: { years: {}, ...(data.plan || {}) },
    inbox: data.inbox || [],
    events: data.events || [],
    shopping: data.shopping || {},
  };
}

export let state = load();

let timer = null;
export function save() {
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}

export function flush() {
  clearTimeout(timer);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    alert('No se ha podido guardar. ¿Queda espacio en el móvil?');
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
});
window.addEventListener('pagehide', flush);

export function emptyDay() {
  const meals = {};
  for (const s of MEAL_SLOTS) meals[s.id] = { time: '', text: '', feel: null, photos: [] };
  return {
    meals,
    supps: {},
    digestion: { hinchazon: null, hinchazonDonde: '', gases: null, deposiciones: [] },
    sleep: { hours: null, quality: null },
    stress: null,
    gym: { done: null, type: null },
    steps: null,
    water: null,
    habits: {},
    notes: '',
  };
}

export function getDay(date) {
  if (!state.days[date]) state.days[date] = emptyDay();
  const d = state.days[date];
  // Por si se añaden campos en versiones nuevas.
  const e = emptyDay();
  for (const k of Object.keys(e)) if (d[k] === undefined) d[k] = e[k];
  for (const s of MEAL_SLOTS) if (!d.meals[s.id]) d.meals[s.id] = e.meals[s.id];
  return d;
}

export function peekDay(date) {
  return state.days[date] || null;
}

export function getCycleDay(date) {
  if (!state.cycle.days[date]) state.cycle.days[date] = { flow: null, symptoms: [] };
  return state.cycle.days[date];
}

export function peekCycleDay(date) {
  return state.cycle.days[date] || null;
}

export function dayHasData(d) {
  if (!d) return false;
  if (d.water) return true;
  if (d.habits && Object.values(d.habits).some(Boolean)) return true;
  if (MEAL_SLOTS.some((s) => d.meals?.[s.id]?.text || d.meals?.[s.id]?.time || d.meals?.[s.id]?.photos?.length)) return true;
  if (Object.values(d.supps || {}).some(Boolean)) return true;
  const g = d.digestion || {};
  if (g.hinchazon != null || g.gases != null || g.deposiciones?.length) return true;
  if (d.sleep?.hours != null || d.sleep?.quality != null || d.stress != null) return true;
  if (d.gym?.done != null || d.steps != null || d.notes) return true;
  return false;
}

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {};
    o = o[keys[i]];
  }
  o[keys[keys.length - 1]] = value;
}

export function replaceState(data) {
  state = migrate(data);
  flush();
}

export function exportBackup() {
  state.settings.lastBackup = new Date().toISOString();
  flush();
  return JSON.stringify(state, null, 2);
}

export function uid() {
  return Math.random().toString(36).slice(2, 9);
}
