import { state } from './store.js';
import { addDays, diffDays } from './dates.js';

export const FLOWS = [
  { id: 'manchado', name: 'Manchado' },
  { id: 'ligero', name: 'Ligero' },
  { id: 'medio', name: 'Medio' },
  { id: 'abundante', name: 'Abundante' },
];

export const SYMPTOMS = [
  'Dolor de regla', 'Hinchazón', 'Acné', 'Antojos', 'Cansancio', 'Cambios de humor',
  'Ansiedad', 'Dolor de cabeza', 'Pecho sensible', 'Flujo', 'Libido alta', 'Insomnio',
];

const isBleeding = (c) => c && c.flow && c.flow !== 'manchado';

// Primer día de cada regla: día con sangrado sin sangrado en los 3 días anteriores.
export function periodStarts() {
  const days = state.cycle.days;
  const dates = Object.keys(days).filter((d) => isBleeding(days[d])).sort();
  const starts = [];
  for (const d of dates) {
    const prevBleed = [1, 2, 3].some((n) => isBleeding(days[addDays(d, -n)]));
    if (!prevBleed) starts.push(d);
  }
  return starts;
}

function periodLengthFrom(start) {
  const days = state.cycle.days;
  let n = 0;
  let d = start;
  while (isBleeding(days[d]) && n < 15) { n++; d = addDays(d, 1); }
  return n;
}

const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const median = (a) => {
  const v = [...a].sort((x, y) => x - y);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

// Tiene en cuenta todos los ciclos registrados, también los muy largos.
// Si varían mucho entre sí, el ciclo se considera irregular y las previsiones son solo orientativas.
export function stats() {
  const starts = periodStarts();
  const lengths = [];
  for (let i = 1; i < starts.length; i++) {
    const l = diffDays(starts[i], starts[i - 1]);
    if (l >= 10) lengths.push(l);
  }
  const recent = lengths.slice(-12);
  const cycleLength = recent.length ? Math.round(avg(recent)) : Number(state.settings.cycleLength) || 28;
  const pls = starts.slice(-6).map(periodLengthFrom).filter((n) => n >= 2);
  const periodLength = pls.length ? Math.round(avg(pls)) : Number(state.settings.periodLength) || 5;
  const shortest = lengths.length ? Math.min(...lengths) : null;
  const longest = lengths.length ? Math.max(...lengths) : null;
  const irregular = recent.length >= 2 && (Math.max(...recent) - Math.min(...recent) > 20 || Math.max(...recent) > 45);
  return {
    starts,
    lengths,
    cycleLength,
    typical: recent.length ? Math.round(median(recent)) : null,
    periodLength,
    fromData: recent.length > 0,
    irregular,
    shortest,
    longest,
  };
}

export function phaseFor(day, cycleLength, periodLength) {
  const ov = cycleLength - 14;
  if (day <= periodLength) return { id: 'menstrual', name: 'Menstrual' };
  if (day > cycleLength) return { id: 'tarde', name: 'Lútea (la regla se retrasa)' };
  if (day >= ov - 1 && day <= ov + 1) return { id: 'ovulacion', name: 'Ovulación (estimada)' };
  if (day < ov - 1) return { id: 'folicular', name: 'Folicular' };
  return { id: 'lutea', name: 'Lútea' };
}

// Información del ciclo para una fecha concreta.
export function infoFor(date, s = stats()) {
  const prev = s.starts.filter((d) => d <= date);
  if (!prev.length) return null;
  const start = prev[prev.length - 1];
  const day = diffDays(date, start) + 1;
  const nextStart = addDays(start, s.cycleLength);
  if (s.irregular) {
    const phase = day <= s.periodLength
      ? { id: 'menstrual', name: 'Menstrual' }
      : { id: 'irregular', name: 'Ciclo irregular' };
    return { start, day, nextStart, phase, cycleLength: s.cycleLength, late: 0, irregular: true, overAverage: day > s.cycleLength };
  }
  const phase = phaseFor(day, s.cycleLength, s.periodLength);
  return { start, day, nextStart, phase, cycleLength: s.cycleLength, late: Math.max(0, day - s.cycleLength) };
}

// Marcas para el calendario: reglas previstas y ventana fértil estimada.
export function predictions(s = stats(), horizonDays = 120) {
  const predicted = new Set();
  const fertile = new Set();
  const ovulation = new Set();
  if (!s.starts.length) return { predicted, fertile, ovulation };
  const last = s.starts[s.starts.length - 1];
  if (s.irregular) {
    // Con ciclos irregulares solo se marca la próxima regla orientativa, sin ventana fértil.
    const next = addDays(last, s.cycleLength);
    for (let i = 0; i < s.periodLength; i++) predicted.add(addDays(next, i));
    return { predicted, fertile, ovulation };
  }
  const addCycle = (start) => {
    const ov = addDays(start, s.cycleLength - 14);
    for (let i = -5; i <= 1; i++) fertile.add(addDays(ov, i));
    ovulation.add(ov);
  };
  addCycle(last);
  let start = addDays(last, s.cycleLength);
  let covered = 0;
  while (covered < horizonDays) {
    for (let i = 0; i < s.periodLength; i++) predicted.add(addDays(start, i));
    addCycle(start);
    start = addDays(start, s.cycleLength);
    covered += s.cycleLength;
  }
  return { predicted, fertile, ovulation };
}
