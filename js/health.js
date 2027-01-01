// Datos que llegan de Salud a través del atajo "Salud Nereas", copiados al portapapeles.
// El atajo copia un texto así (los entrenos y el tipo son opcionales):
//   pasos 8421
//   entrenos 1
//   tipo Fuerza tradicional
// Si solo llega un número, son pasos.

import { getDay, save } from './store.js';
import { toast } from './ui.js';

export const SHORTCUT = 'Salud Nereas';
export const shortcutURL = () => `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}`;

const TYPES = [
  [/fuerza|strength|pesas|core/i, 'Fuerza'],
  [/pilates|yoga|estiramiento|flexib|mindful/i, 'Pilates / yoga'],
  [/caminar|caminata|walk|senderismo|hiking/i, 'Paseo largo'],
  [/baile|danza|dance|clase|barre|boxeo|kickboxing/i, 'Clase'],
  [/correr|carrera|run|ciclismo|bici|cycl|elíptica|eliptica|hiit|interval|nadar|nataci|swim|remo|row|cardio|escaleras|stair/i, 'Cardio'],
];

const num = (s) => {
  const n = Number(String(s || '').replace(/[^\d]/g, ''));
  return Number.isFinite(n) ? n : null;
};

export function parseHealth(txt) {
  const text = String(txt || '').trim();
  if (!text) return null;
  const labelled = /pasos|entrenos/i.test(text);
  if (!labelled) {
    const n = num(text);
    return n && n <= 200000 ? { steps: n } : null;
  }
  const out = {};
  const steps = text.match(/pasos\D*?([\d.,\s]+)/i);
  if (steps) { const n = num(steps[1].split('\n')[0]); if (n != null && n <= 200000) out.steps = n; }
  const count = text.match(/entrenos\D*?(\d+)/i);
  if (count) out.workouts = Number(count[1]);
  const kind = text.match(/tipo([\s\S]*)$/i);
  if (kind && out.workouts) {
    const found = TYPES.find(([re]) => re.test(kind[1]));
    out.type = found ? found[1] : 'Otro';
  }
  return Object.keys(out).length ? out : null;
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
  save();
  toast(said.length ? `Guardado: ${said.join(' y ')}` : 'Nada nuevo');
  return true;
}
