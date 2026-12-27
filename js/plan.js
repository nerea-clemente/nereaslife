import { state, uid } from './store.js';

export const DEFAULT_AREAS = [
  ['Salud y bienestar', 'Entreno, sueño, alimentación, piel'],
  ['Trabajo y dinero', 'Ingresos, ahorro, proyectos'],
  ['Relaciones', 'Familia, amigos, pareja'],
  ['Crecimiento personal', 'Libros, aprender, hábitos'],
  ['Viajes y planes', 'Escapadas, citas, experiencias'],
  ['Hogar', 'Orden, decoración, rutinas de casa'],
];

export const MONTHS_CAP = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// En diciembre ya se planifica el año que viene.
export function defaultPlanYear() {
  const d = new Date();
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
}

export function peekYear(y) {
  return state.plan.years[y] || null;
}

export function getYear(y) {
  if (!state.plan.years[y]) {
    state.plan.years[y] = {
      word: '',
      reflection: { wins: '', lessons: '', leave: '' },
      areas: DEFAULT_AREAS.map(([name, hint]) => ({ id: uid(), name, hint, goals: [] })),
      quarters: {},
      months: {},
      vision: [],
    };
  }
  return state.plan.years[y];
}

export function getMonth(yearObj, m) {
  yearObj.months[m] ||= { focus: '', steps: [], review: { check: '', adjust: '', celebrate: '' } };
  const mo = yearObj.months[m];
  mo.steps ||= [];
  mo.review ||= { check: '', adjust: '', celebrate: '' };
  return mo;
}

export function goalStats(yearObj) {
  const goals = (yearObj?.areas || []).flatMap((a) => a.goals.filter((g) => g.text));
  return { total: goals.length, done: goals.filter((g) => g.done).length };
}

// Primer domingo del mes de una fecha dada.
export function isFirstSunday(d = new Date()) {
  return d.getDay() === 0 && d.getDate() <= 7;
}
