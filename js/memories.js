// Life lately: recuerdos con foto.
// Las fotos van en IndexedDB, cada una en dos tamaños: una grande para verla (1600 px)
// y una miniatura para las cuadrículas (480 px). Aquí solo queda lo pequeño: fecha, título, nota…
// Las fotos de progreso del reto NO pasan por aquí: tienen su propio prefijo y nunca se listan.

import { state, save, uid } from './store.js';
import { putPhoto, deletePhoto, photoURL, compress } from './photos.js';
import { today, nowTime } from './dates.js';

const FULL = (id) => `mem-${id}`;
const THUMB = (id) => `mem-${id}-t`;

export function memories() {
  state.memories ||= [];
  return state.memories;
}

// Más recientes primero.
export function sortedMemories() {
  return [...memories()].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
}

export const memoriesBetween = (from, to) => sortedMemories().filter((m) => m.date >= from && m.date <= to);

// Fecha de la foto: la del archivo si es de hoy o anterior; si no, hoy.
function fileDate(file) {
  const t = today();
  if (!file.lastModified) return { date: t, time: nowTime() };
  const d = new Date(file.lastModified);
  const pad = (n) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (date > t) return { date: t, time: nowTime() };
  return { date, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

export async function addMemory(file, { fromCamera = false } = {}) {
  const id = uid();
  const [full, thumb] = await Promise.all([compress(file, 1600, 0.82), compress(file, 480, 0.78)]);
  await putPhoto(FULL(id), full);
  await putPhoto(THUMB(id), thumb);
  const when = fromCamera ? { date: today(), time: nowTime() } : fileDate(file);
  const m = { id, ...when, title: '', note: '', place: '', fav: false };
  memories().push(m);
  save();
  return m;
}

export async function removeMemory(id) {
  state.memories = memories().filter((m) => m.id !== id);
  save();
  await deletePhoto(FULL(id)).catch(() => {});
  await deletePhoto(THUMB(id)).catch(() => {});
}

export const thumbURL = (id) => photoURL(THUMB(id));
export const fullURL = (id) => photoURL(FULL(id));

// Rellena las <img data-mem-thumb="id"> de un bloque cuando ya está en pantalla.
export function fillThumbs(root) {
  root.querySelectorAll('[data-mem-thumb]').forEach(async (img) => {
    const url = await thumbURL(img.dataset.memThumb);
    if (url) img.src = url;
  });
}
