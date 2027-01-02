// Datos que llegan de Salud a través del atajo "Salud Nereas", copiados al portapapeles.
// El atajo copia un texto así (los entrenos y el tipo son opcionales):
//   pasos 8421
//   entrenos 1
//   tipo Fuerza tradicional
//   sueño 26100
//   ejercicio 42   (minutos de ejercicio del Apple Watch; no marca el entreno, solo lo enseña)
// El sueño puede llegar en horas, minutos o segundos (según el iPhone), o como "7 h 15 min".
// Si solo llega un número, son pasos.

import { getDay, save } from './store.js';
import { toast, sheet, rerender } from './ui.js';
import { GYM_TYPES } from './views/today.js';

export const SHORTCUT = 'Salud Nereas';
export const shortcutURL = () => `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}`;

const TYPES = [
  [/fuerza|strength|pesas|core/i, 'Fuerza'],
  [/pilates|yoga|estiramiento|flexib|mindful/i, 'Pilates / yoga'],
  [/caminar|caminata|walk|senderismo|hiking/i, 'Paseo largo'],
  [/baile|danza|dance|clase|barre|boxeo|kickboxing/i, 'Clase'],
  [/correr|carrera|run|ciclismo|bici|cycl|elíptica|eliptica|hiit|interval|nadar|nataci|swim|remo|row|cardio|escaleras|stair/i, 'Cardio'],
];

// Número tal como lo da el atajo: 8421, 8.421, 8,421 o 8421.0 (con decimales se redondea).
const num = (s) => {
  const t = (String(s || '').match(/\d[\d.,]*/) || [''])[0];
  if (!t) return null;
  const dec = t.match(/^(.*?)[.,](\d{1,2})$/);
  const n = dec ? Math.round(Number(`${dec[1].replace(/[.,]/g, '')}.${dec[2]}`)) : Number(t.replace(/[.,]/g, ''));
  return Number.isFinite(n) ? n : null;
};

export function parseHealth(txt) {
  const text = String(txt || '').trim();
  if (!text) return null;
  const labelled = /pasos|entrenos|ejercicio|sue(ñ|n)o|sleep/i.test(text);
  if (!labelled) {
    const n = num(text);
    return n && n <= 200000 ? { steps: n } : null;
  }
  const out = {};
  const steps = text.match(/pasos\D*?([\d.,\s]+)/i);
  if (steps) { const n = num(steps[1].split('\n')[0]); if (n != null && n <= 200000) out.steps = n; }
  const count = text.match(/entrenos\D*?(\d+)/i);
  if (count) out.workouts = Number(count[1]);
  const ex = text.match(/ejercicio[ \t:]*([\d.,]+)/i);
  if (ex) { const m = num(ex[1]); if (m != null && m <= 1440) out.exercise = m; }
  const sleep = text.match(/(?:sue(?:ñ|n)o|sleep)[ \t:]*([^\n]*)/i);
  if (sleep) { const h = sleepHours(sleep[1]); if (h) out.sleep = h; }
  const kind = text.match(/tipo([\s\S]*?)(?:\n\s*(?:sue(?:ñ|n)o|sleep)|$)/i);
  if (kind && out.workouts) {
    const found = TYPES.find(([re]) => re.test(kind[1]));
    out.type = found ? found[1] : 'Otro';
  }
  return Object.keys(out).length ? out : null;
}

function sleepHours(raw) {
  const txt = String(raw || '').trim().toLowerCase();
  if (!txt) return null;
  const hm = txt.match(/(\d+)\s*h(?:\D+(\d+)\s*m)?/);
  let h;
  if (hm) h = Number(hm[1]) + (Number(hm[2]) || 0) / 60;
  else {
    const n = Number(txt.replace(/[^\d.,]/g, '').replace(',', '.'));
    if (!n) return null;
    h = n <= 24 ? n : n <= 1440 ? n / 60 : n / 3600; // horas, minutos o segundos
  }
  return h >= 1 && h <= 16 ? Math.round(h * 10) / 10 : null;
}

// Lee lo copiado y lo guarda en el día. Devuelve true si ha guardado algo.
export async function pasteHealth(date) {
  let txt = '';
  try { txt = await navigator.clipboard.readText(); } catch { toast('No he podido leer lo copiado'); return false; }
  const h = parseHealth(txt);
  if (!h) { toast('No hay datos de Salud copiados'); return false; }
  const day = getDay(date);
  const said = [];
  if (h.steps != null) { day.steps = h.steps; said.push(`${h.steps.toLocaleString('es-ES')} pasos`); }
  if (h.workouts) {
    day.gym ||= { done: null, type: null };
    day.gym.done = true;
    if (h.type && !day.gym.type) day.gym.type = h.type;
    said.push(h.workouts === 1 ? `entreno${h.type ? ` de ${h.type.toLowerCase()}` : ''}` : `${h.workouts} entrenos`);
  }
  if (h.exercise != null) {
    day.exerciseMin = h.exercise;
    if (h.exercise) said.push(`${h.exercise} min de ejercicio`);
  }
  if (h.sleep) {
    day.sleep ||= { hours: null, quality: null };
    day.sleep.hours = h.sleep;
    said.push(`${String(h.sleep).replace('.', ',')} h de sueño`);
  }
  save();
  if (h.exercise >= 20 && !h.workouts && day.gym?.done == null) { setTimeout(() => askWorkout(date, h.exercise), 350); return true; }
  toast(said.length ? `Guardado: ${said.length > 1 ? `${said.slice(0, -1).join(', ')} y ${said.at(-1)}` : said[0]}` : 'Nada nuevo');
  return true;
}

// El reloj no dice si era un entreno: se pregunta, con un toque.
function askWorkout(date, minutes) {
  const { node, close } = sheet(`
    <span class="hand">Apple Watch</span>
    <h2>${minutes} min de ejercicio hoy</h2>
    <p class="muted small">Se han guardado los pasos, el sueño y los minutos. ¿Has ido además a entrenar?</p>
    <div class="actions" style="margin:14px 0 18px"><button type="button" class="btn" data-gt="">No, no he entrenado</button></div>
    <div class="row-label">Sí, he hecho…</div>
    <div class="chips">${GYM_TYPES.map((g) => `<button type="button" class="chip" data-gt="${g}">${g}</button>`).join('')}</div>`);
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-gt]');
    if (!b) return;
    const day = getDay(date);
    day.gym ||= { done: null, type: null };
    if (b.dataset.gt) { day.gym.done = true; day.gym.type = b.dataset.gt; }
    save(); close(); rerender();
  });
}
