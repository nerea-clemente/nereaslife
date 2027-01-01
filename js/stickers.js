// Stickers: logros pequeños que se ganan con lo que ya apuntas. Sin rachas, sin puntos, sin perderlos.
// Cuando se gana uno se guarda la fecha y no se quita aunque luego cambien los datos.

import { state, save, dayHasData } from './store.js';
import { today, addDays } from './dates.js';
import { esc, sheet } from './ui.js';

const D = {
  camera: '<rect x="8" y="18" width="40" height="28" rx="5"/><path d="M19 18 L22 12 H34 L37 18"/><circle cx="28" cy="32" r="8"/>',
  polaroid: '<rect x="12" y="8" width="32" height="40" rx="2"/><rect x="17" y="13" width="22" height="22"/><path d="M22 41 H34"/>',
  heart: '<path d="M28 46 C14 36 10 28 13 21 C16 14 24 15 28 22 C32 15 40 14 43 21 C46 28 42 36 28 46 Z"/>',
  clapper: '<rect x="9" y="22" width="38" height="24" rx="3"/><path d="M9 22 L45 12 M17 20 L21 14 M27 17 L31 11 M37 14 L41 8"/>',
  pin: '<path d="M28 48 C18 36 14 29 14 23 A14 14 0 0 1 42 23 C42 29 38 36 28 48 Z"/><circle cx="28" cy="23" r="5"/>',
  flower: '<circle cx="28" cy="28" r="6"/><path d="M28 22 C22 12 34 12 28 22 M34 28 C44 22 44 34 34 28 M28 34 C34 44 22 44 28 34 M22 28 C12 34 12 22 22 28"/>',
  sparkle: '<path d="M28 8 L32 24 L48 28 L32 32 L28 48 L24 32 L8 28 L24 24 Z"/>',
  steps: '<path d="M14 30 C12 22 14 14 20 14 C26 14 27 22 25 30 C24 35 16 35 14 30 Z M16 39 C17 43 23 43 24 39"/><path d="M32 22 C30 14 32 8 38 8 C44 8 45 14 43 22 C42 27 34 27 32 22 Z M34 31 C35 35 41 35 42 31"/>',
  drop: '<path d="M28 8 C20 20 15 27 15 33 C15 41 21 46 28 46 C35 46 41 41 41 33 C41 27 36 20 28 8 Z"/>',
  moon: '<path d="M38 10 C25 12 17 22 19 34 C21 44 33 48 43 42 C31 42 25 30 29 20 C31 15 34 12 38 10 Z"/>',
  book: '<path d="M28 16 C22 12 14 12 8 14 V44 C14 42 22 42 28 46 C34 42 42 42 48 44 V14 C42 12 34 12 28 16 Z M28 16 V46"/>',
  star: '<path d="M28 8 L33.5 20.5 L47 22 L37 31.5 L40 45 L28 38 L16 45 L19 31.5 L9 22 L22.5 20.5 Z"/>',
};

const days = () => Object.values(state.days || {});
const mems = () => state.memories || [];
const forMeLog = () => state.forMe?.log || [];
const forMeItems = () => state.forMe?.items || [];

// Hitos de los retos: cuentan cuando ya ha pasado ese día del reto.
function milestoneReached(m) {
  const t = today();
  return (state.challenges || []).some((c) => m <= c.days && (c.celebrated?.[m] || addDays(c.start, m - 1) <= t));
}

export const STICKERS = [
  { id: 'first-moment', name: 'First little moment', how: 'Tu primer recuerdo en Memorias', icon: 'camera', color: 'lavender', check: () => mems().length >= 1 },
  { id: 'memory-maker', name: 'Memory maker', how: '50 recuerdos guardados', icon: 'polaroid', color: 'lavender', check: () => mems().length >= 50 },
  { id: 'favourite-things', name: 'Favourite things', how: '10 recuerdos favoritos', icon: 'heart', color: 'pink', check: () => mems().filter((m) => m.fav).length >= 10 },
  { id: 'cinema-lover', name: 'Cinema lover', how: '5 películas apuntadas en Para mí', icon: 'clapper', color: 'butter',
    check: () => { const films = forMeItems().filter((i) => i.kind === 'film').map((i) => i.id); return forMeLog().filter((l) => films.includes(l.item)).length >= 5; } },
  { id: 'little-adventure', name: 'First little adventure', how: 'Tu primer sitio nuevo en Para mí', icon: 'pin', color: 'matcha',
    check: () => { const ids = forMeItems().filter((i) => /sitio/i.test(i.name)).map((i) => i.id); return forMeLog().some((l) => ids.includes(l.item)); } },
  { id: 'just-for-joy', name: 'Just for joy', how: '25 cosas apuntadas en Para mí', icon: 'flower', color: 'pink', check: () => forMeLog().length >= 25 },
  { id: 'showing-up', name: 'One month of showing up', how: '30 días con algo apuntado en el Diario, aunque no sean seguidos', icon: 'sparkle', color: 'butter', check: () => days().filter(dayHasData).length >= 30 },
  { id: 'ten-k', name: '10k club', how: '10 días de 10.000 pasos o más', icon: 'steps', color: 'matcha', check: () => days().filter((d) => (d.steps || 0) >= 10000).length >= 10 },
  { id: 'well-watered', name: 'Well watered', how: '20 días con el agua cumplida', icon: 'drop', color: 'matcha',
    check: () => { const g = Number(state.settings.waterGoal) || 3; return days().filter((d) => (d.water || 0) >= g).length >= 20; } },
  { id: 'gentle', name: 'Gentle with myself', how: 'Tu primer slow day', icon: 'moon', color: 'lavender', check: () => days().some((d) => d.routine?.bad) },
  { id: 'editor', name: 'Editor in chief', how: 'Tu primer Monthly Edit guardado', icon: 'book', color: 'butter', check: () => Object.values(state.edits || {}).some((e) => e.savedAt) },
  { id: 'hito-15', name: 'Primer hito', how: 'Día 15 de un reto', icon: 'star', color: 'butter', check: () => milestoneReached(15) },
  { id: 'hito-30', name: 'Constancia', how: 'Día 30 de un reto', icon: 'star', color: 'butter', check: () => milestoneReached(30) },
  { id: 'hito-45', name: 'Mitad del reto', how: 'Día 45 de un reto', icon: 'star', color: 'butter', check: () => milestoneReached(45) },
  { id: 'hito-60', name: 'Casi ahí', how: 'Día 60 de un reto', icon: 'star', color: 'butter', check: () => milestoneReached(60) },
  { id: 'hito-75', name: 'Reto completado', how: 'Terminar un reto de 75 días', icon: 'star', color: 'butter', check: () => milestoneReached(75) },
];

export function stickerSvg(s, { earned = true } = {}) {
  return `<span class="sticker ${earned ? s.color : 'locked'}" style="--tilt:${(s.id.length % 5) * 2 - 4}deg"><svg viewBox="0 0 56 56" aria-hidden="true">${D[s.icon]}</svg></span>`;
}

export function earned() {
  state.stickers ||= {};
  return state.stickers;
}

// Revisa si hay alguno nuevo. Devuelve los recién ganados y los guarda.
export function checkStickers() {
  const got = earned();
  const fresh = [];
  for (const s of STICKERS) {
    if (got[s.id]) continue;
    try { if (s.check()) { got[s.id] = today(); fresh.push(s); } } catch { /* datos incompletos: se mira otro día */ }
  }
  if (fresh.length) save();
  return fresh;
}

// Se llama tras cada pantalla. La primera vez que se corre (datos antiguos) se guardan sin avisar.
let queue = [];
let waiting = false;

export function announceStickers() {
  const first = !state.stickersInit;
  const fresh = checkStickers();
  if (first) { state.stickersInit = true; save(); return; }
  queue.push(...fresh);
  showQueued();
}

// Nunca encima de otra hoja abierta: espera a que se cierre.
function showQueued() {
  if (!queue.length || waiting) return;
  if (document.querySelector('.sheet-back, .toast.show')) {
    waiting = true;
    setTimeout(() => { waiting = false; showQueued(); }, 1200);
    return;
  }
  const fresh = queue; queue = [];
  const s = fresh[0];
  sheet(`
    <div class="sticker-pop">
      ${stickerSvg(s)}
      <span class="hand">Nuevo sticker</span>
      <h2>${esc(s.name)}</h2>
      <p class="muted">${esc(s.how)}${fresh.length > 1 ? `. Y ${fresh.length - 1} más en tu colección.` : '.'}</p>
      <div class="actions"><a class="btn ghost" href="#/stickers" data-close>Ver colección</a><button type="button" class="btn" data-close>Qué bien</button></div>
    </div>`);
}
