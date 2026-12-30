// Tickets: se leen en el propio móvil con Tesseract (sin enviar la foto a ningún sitio)
// y se sacan la tienda, la fecha, el total y las líneas de producto.
import { money } from './money.js';

const BASE = new URL('../vendor/tesseract/', import.meta.url).href;
let loading = null;

function loadLib() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = BASE + 'tesseract.min.js';
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => { loading = null; reject(new Error('No he podido cargar el lector de tickets. ¿Tienes conexión?')); };
    document.head.appendChild(s);
  });
  return loading;
}

// Gris, más contraste y tamaño cómodo para leer: el papel térmico sale flojo en las fotos.
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(2, 1800 / bmp.width);
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = g;
    sum += g;
  }
  const mean = sum / (d.length / 4);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, (d[i] - mean) * 1.6 + 150));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export async function ocrReceipt(file, onProgress = () => {}) {
  const T = await loadLib();
  const worker = await T.createWorker('dan', 1, {
    workerPath: BASE + 'worker.min.js',
    corePath: BASE,
    langPath: BASE + 'lang',
    gzip: true,
    logger: (m) => { if (m.status === 'recognizing text') onProgress(m.progress); },
  });
  try {
    const canvas = await prepare(file);
    const { data } = await worker.recognize(canvas);
    return data.text || '';
  } finally {
    worker.terminate();
  }
}

const norm = (s) => String(s).toLowerCase()
  .replace(/æ/g, 'ae').replace(/[øœ]/g, 'o').replace(/å/g, 'aa')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const PRICE = /(-?\d{1,3}(?:[.\s]\d{3})*[.,] ?\d{2})\s*-?\s*[a-z]?\s*$/i;
const toNum = (s) => Number(s.replace(/\s/g, '').replace(/[.](?=\d{3}\b)/g, '').replace(',', '.'));
const TOTAL = /\b(total|totalt|i alt|at betale|til betaling|beloeb|belob|sum|subtotal|a pagar|importe)\b/;
const NOT_ITEM = /\b(total|totalt|i alt|at betale|til betaling|moms|vat|iva|kort|card|dankort|visa|mastercard|kontant|byttepenge|retur|change|beloeb|belob|sum|subtotal|bonus|saldo|cvr|tlf|telefon|kvittering|ekspedient|terminal|godkendt|auth)\b/;
const DISCOUNT = /\b(rabat|tilbud|discount|descuento|pant retur)\b/;

function findDate(text) {
  const m = text.match(/\b(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})\b/) || null;
  if (m) {
    let [, d, mo, y] = m.map(Number);
    if (y < 100) y += 2000;
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y > 2000) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const i = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  return i ? `${i[1]}-${i[2]}-${i[3]}` : null;
}

// Busca la tienda entre las que tienes guardadas (las primeras líneas pesan más).
export function guessStore(text) {
  const stores = money().stores || [];
  const lines = String(text).split('\n').map(norm);
  const head = lines.slice(0, 10).join(' ');
  const all = lines.join(' ');
  for (const where of [head, all]) {
    for (const s of stores) {
      const words = norm(s.name).split(/\s+/).filter((w) => w.length > 2 && !/^\d+$/.test(w));
      if (words.length && words.some((w) => new RegExp(`\\b${w}`).test(where))) return s.name;
    }
  }
  return '';
}

export function parseReceipt(text) {
  const lines = String(text).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  let total = null;
  const items = [];
  let biggest = 0;
  for (const raw of lines) {
    const n = norm(raw);
    const pm = raw.match(PRICE);
    if (!pm) continue;
    const price = toNum(pm[1]);
    if (!Number.isFinite(price)) continue;
    biggest = Math.max(biggest, price);
    if (TOTAL.test(n) && !/\b(moms|vat|iva|subtotal)\b/.test(n)) {
      // "At betale" / "Total" gana; si hay varios, el más grande (el total, no el de la tarjeta de puntos).
      if (total == null || price > total) total = price;
      continue;
    }
    const name = raw.slice(0, pm.index).replace(/\b\d+\s*[x×*]\s*[\d.,]+\b/i, '').replace(/[^\p{L}\d %&.,/-]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (DISCOUNT.test(n) || price < 0) {
      const prev = items[items.length - 1];
      if (prev) prev.price = Math.round((prev.price - Math.abs(price)) * 100) / 100;
      continue;
    }
    if (NOT_ITEM.test(n) || name.replace(/[^\p{L}]/gu, '').length < 2) continue;
    items.push({ name: name.replace(/^./, (c) => c.toUpperCase()), price });
  }
  if (total == null && biggest) total = biggest;
  return { store: guessStore(text), date: findDate(text), total, items: items.slice(0, 60) };
}
