// Fotos de las comidas. Van en IndexedDB (localStorage se queda corto),
// comprimidas a JPEG para que cada una ocupe unos 100–200 KB.

const DB_NAME = 'nereaslife-photos';
const STORE = 'photos';
let dbPromise = null;

function db() {
  dbPromise ||= new Promise((res, rej) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
  return dbPromise;
}

async function tx(mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
}

export const putPhoto = (id, blob) => tx('readwrite', (s) => { s.put(blob, id); });
export const getPhoto = (id) => tx('readonly', (s) => s.get(id));
export const deletePhoto = (id) => {
  const url = urls.get(id);
  if (url) { URL.revokeObjectURL(url); urls.delete(id); }
  return tx('readwrite', (s) => { s.delete(id); });
};

export async function allPhotos() {
  const keys = await tx('readonly', (s) => s.getAllKeys());
  const out = [];
  for (const k of keys) out.push({ id: k, blob: await getPhoto(k) });
  return out;
}

const urls = new Map();
export async function photoURL(id) {
  if (urls.has(id)) return urls.get(id);
  const blob = await getPhoto(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  urls.set(id, url);
  return url;
}

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('No se ha podido leer la imagen'));
    img.src = src;
  });
}

export async function compress(file, max = 1280, quality = 0.8) {
  const src = URL.createObjectURL(file);
  try {
    const img = await loadImage(src);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    return await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
  } finally {
    URL.revokeObjectURL(src);
  }
}

export function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

// Para el PDF: dataURL más tamaño en píxeles.
export async function photoForPdf(id) {
  const blob = await getPhoto(id);
  if (!blob) return null;
  const data = await blobToDataURL(blob);
  const img = await loadImage(data);
  return { data, w: img.naturalWidth, h: img.naturalHeight };
}
