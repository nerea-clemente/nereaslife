// The Monthly Edit: el mes contado con tus fotos y tus datos reales. Se edita, se guarda y se exporta.
// Nada se inventa: una cifra a cero no sale.

import { state, save, flush, peekDay, dayHasData } from '../store.js';
import { today, addDays, MONTHS } from '../dates.js';
import { esc, toast, rerender, shareFile } from '../ui.js';
import { getPhoto } from '../photos.js';
import { memories, FULL, fillThumbs } from '../memories.js';
import { challengeStatsBetween } from './challenge.js';
import { getJsPDF } from '../pdf.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const monthLabel = (ym) => cap(MONTHS[Number(ym.slice(5, 7)) - 1]);
const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const shift = (ym, k) => { const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const lastDay = (ym) => { const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0); return `${ym}-${String(d.getDate()).padStart(2, '0')}`; };

// El edit que toca ver: el del mes pasado hasta el día 7, luego el del mes en curso.
export function defaultEditMonth(t = today()) {
  return Number(t.slice(8)) <= 7 ? shift(t.slice(0, 7), -1) : t.slice(0, 7);
}

function edit(ym) {
  state.edits ||= {};
  state.edits[ym] ||= { subtitle: '', note: '', photos: null, hidden: [] };
  return state.edits[ym];
}

export const peekEdit = (ym) => state.edits?.[ym];

// Cifras del mes, solo las que tienen algo.
export function monthStats(ym) {
  const from = `${ym}-01`;
  const t = today();
  const to = lastDay(ym) < t ? lastDay(ym) : t;
  const out = [];
  if (from > t) return out;
  const mem = memories().filter((m) => m.date >= from && m.date <= to);
  if (mem.length) out.push({ key: 'mem', label: mem.length === 1 ? 'recuerdo' : 'recuerdos', value: mem.length });
  const places = new Set(mem.map((m) => (m.place || '').trim().toLowerCase()).filter(Boolean)).size;
  if (places) out.push({ key: 'places', label: places === 1 ? 'lugar en tus fotos' : 'lugares en tus fotos', value: places });
  // Para mí: cada cosa con su nombre.
  const log = (state.forMe?.log || []).filter((l) => l.date >= from && l.date <= to);
  for (const it of state.forMe?.items || []) {
    const n = log.filter((l) => l.item === it.id).length;
    if (n) out.push({ key: `fm-${it.id}`, label: it.name.replace(/^(un|una) /i, '').toLowerCase(), value: n });
  }
  let gym = 0, steps = 0, logged = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const day = peekDay(d);
    if (day?.gym?.done === true) gym++;
    steps += day?.steps || 0;
    if (dayHasData(day)) logged++;
  }
  if (gym) out.push({ key: 'gym', label: gym === 1 ? 'entreno' : 'entrenos', value: gym });
  if (steps) out.push({ key: 'steps', label: 'pasos', value: fmt(steps) });
  for (const c of challengeStatsBetween(from, to)) {
    if (c.full) out.push({ key: `ch-${c.name}`, label: `días con todo hecho en ${c.name}`, value: c.full });
  }
  if (logged) out.push({ key: 'logged', label: logged === 1 ? 'día apuntado en el Diario' : 'días apuntados en el Diario', value: logged });
  return out;
}

function chosenPhotos(ym, e) {
  const from = `${ym}-01`, to = lastDay(ym);
  const mem = memories().filter((m) => m.date >= from && m.date <= to);
  if (e.photos) return e.photos.filter((id) => mem.some((m) => m.id === id));
  const favs = mem.filter((m) => m.fav);
  const rest = mem.filter((m) => !m.fav).sort((a, b) => b.date.localeCompare(a.date));
  return [...favs, ...rest].slice(0, 3).map((m) => m.id);
}

const TILT = [-3, 4, -2, 3];

let editing = false;

export function renderEdit(view, params) {
  const t = today();
  const ym = /^\d{4}-\d{2}$/.test(params.get('m') || '') ? params.get('m') : defaultEditMonth(t);
  const e = edit(ym);
  const live = monthStats(ym);
  const stats = (e.savedAt && e.snapshot ? e.snapshot : live).filter((s) => editing || !e.hidden.includes(s.key));
  const photos = chosenPhotos(ym, e);
  const monthMem = memories().filter((m) => m.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date));
  const canNext = shift(ym, 1) <= t.slice(0, 7);
  const empty = !live.length && !monthMem.length && !e.note;

  view.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="#/edit?m=${shift(ym, -1)}" aria-label="Mes anterior">‹</a>
      <div class="top-title"><h1>${monthLabel(ym)}</h1><p>${ym.slice(0, 4)}${e.savedAt ? ' | guardado' : ''}</p></div>
      ${canNext ? `<a class="icon-btn" href="#/edit?m=${shift(ym, 1)}" aria-label="Mes siguiente">›</a>` : '<span style="width:44px"></span>'}
    </header>

    ${empty ? `
    <section class="empty-state">
      <h2>Aún no hay nada de ${monthLabel(ym).toLowerCase()}</h2>
      <p class="muted">El edit se hace con tus fotos y con lo que apuntas. Cuando haya algo, aparecerá aquí.</p>
    </section>` : `
    <article class="edit-page" id="edit-page">
      <p class="hand edit-sub">${esc(e.subtitle || 'A month in moments.')}</p>
      ${photos.length ? `<div class="edit-photos n${photos.length}">${photos.map((id, i) => `
        <figure class="polaroid" style="--tilt:${TILT[i % 4]}deg"><img alt="" data-mem-thumb="${esc(id)}">
        <figcaption class="polaroid-cap">${esc(memories().find((m) => m.id === id)?.title || '')}</figcaption></figure>`).join('')}</div>` : ''}
      ${stats.length ? `<ul class="edit-stats">${stats.map((s) => `
        <li class="${e.hidden.includes(s.key) ? 'is-hidden' : ''}"><b>${s.value}</b><span>${esc(s.label)}</span>
        ${editing ? `<button type="button" class="link" data-hide="${esc(s.key)}">${e.hidden.includes(s.key) ? 'Mostrar' : 'Ocultar'}</button>` : ''}</li>`).join('')}</ul>` : ''}
      ${e.note ? `<p class="edit-note hand">${esc(e.note)}</p>` : ''}
      <p class="edit-foot">nerea's life.</p>
    </article>`}

    ${editing ? `
    <section class="card">
      <h2>Editar</h2>
      <label class="stack">Frase de arriba<input class="field" data-e="subtitle" value="${esc(e.subtitle)}" placeholder="A month in moments."></label>
      <label class="stack">Cómo ha sido el mes<textarea data-e="note" placeholder="Enero fue más tranquilo de lo que esperaba…">${esc(e.note)}</textarea></label>
      ${monthMem.length ? `
      <div class="row-label">Fotos <small>(hasta 4)</small></div>
      <div class="edit-pick">${monthMem.map((m) => `<button type="button" class="${photos.includes(m.id) ? 'on' : ''}" data-pick="${esc(m.id)}" aria-label="${esc(m.title || m.date)}"><img alt="" data-mem-thumb="${esc(m.id)}"></button>`).join('')}</div>` : ''}
      <div class="actions" style="margin-top:16px">
        <button type="button" class="btn" data-save>Guardar</button>
      </div>
      ${e.savedAt ? '<button type="button" class="link" data-refresh>Volver a contar con los datos de ahora</button>' : ''}
    </section>` : empty ? '' : `
    <div class="actions">
      <button type="button" class="btn ghost" data-editmode>Editar</button>
      ${e.savedAt ? '' : '<button type="button" class="btn" data-save>Guardar</button>'}
    </div>
    <div class="actions">
      <button type="button" class="btn ghost" data-png>Imagen</button>
      <button type="button" class="btn ghost" data-pdf>PDF</button>
    </div>`}
  `;

  fillThumbs(view);

  view.addEventListener('input', (ev) => {
    const k = ev.target.dataset.e;
    if (k) { e[k] = ev.target.value; save(); }
  });
  view.addEventListener('click', async (ev) => {
    if (ev.target.closest('[data-editmode]')) { editing = true; rerender(); return; }
    const hide = ev.target.closest('[data-hide]');
    if (hide) { const k = hide.dataset.hide; e.hidden = e.hidden.includes(k) ? e.hidden.filter((x) => x !== k) : [...e.hidden, k]; save(); rerender(); return; }
    const pick = ev.target.closest('[data-pick]');
    if (pick) {
      const id = pick.dataset.pick;
      let list = chosenPhotos(ym, e);
      list = list.includes(id) ? list.filter((x) => x !== id) : [...list, id].slice(-4);
      e.photos = list; save(); rerender(); return;
    }
    if (ev.target.closest('[data-save]')) {
      e.snapshot = live; e.savedAt = t; e.photos = chosenPhotos(ym, e);
      editing = false; flush(); toast('Edit guardado'); rerender(); return;
    }
    if (ev.target.closest('[data-refresh]')) { e.snapshot = live; flush(); rerender(); return; }
    if (ev.target.closest('[data-png]')) {
      toast('Preparando la imagen…');
      const blob = await drawEdit(ym, e, stats, photos);
      await shareFile(blob, `monthly-edit-${ym}.png`, `The Monthly Edit | ${monthLabel(ym)}`);
      return;
    }
    if (ev.target.closest('[data-pdf]')) {
      toast('Preparando el PDF…');
      const blob = await drawEdit(ym, e, stats, photos, 'image/jpeg');
      const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
      const JsPDF = await getJsPDF();
      const doc = new JsPDF({ unit: 'pt', format: [540, 960] });
      doc.addImage(url, 'JPEG', 0, 0, 540, 960);
      await shareFile(doc.output('blob'), `monthly-edit-${ym}.pdf`, `The Monthly Edit | ${monthLabel(ym)}`);
    }
  });
}

// Al salir de la pantalla se deja de editar.
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/edit')) editing = false; });

// ---------- Imagen 1080 × 1920 ----------

function loadImg(blob) {
  return new Promise((res) => {
    if (!blob) return res(null);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = url;
  });
}

function wrap(ctx, text, maxW) {
  const words = text.split(/\s+/); const lines = []; let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function drawEdit(ym, e, stats, photos, type = 'image/png') {
  await Promise.all([
    document.fonts.load('500 160px "Playfair Display"'), document.fonts.load('italic 500 60px "Playfair Display"'),
    document.fonts.load('500 60px Caveat'), document.fonts.load('500 40px Inter'),
  ]).catch(() => {});
  const W = 1080, H = 1920;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const navy = '#1E2C40';
  ctx.fillStyle = '#F8F3E9'; ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = navy;
  ctx.font = 'italic 500 52px "Playfair Display", serif';
  ctx.fillText('The Monthly Edit', 90, 150);
  ctx.font = '500 190px "Playfair Display", serif';
  ctx.fillText(monthLabel(ym), 80, 340);
  ctx.font = '500 64px Caveat, cursive';
  ctx.fillText(e.subtitle || 'A month in moments.', 90, 430);

  // Polaroids
  let y = 500;
  const imgs = await Promise.all(photos.slice(0, 4).map(async (id) => loadImg(await getPhoto(FULL(id)))));
  const slots = [
    { x: 90, y: 0, w: 470, r: -3 }, { x: 560, y: 40, w: 420, r: 4 },
    { x: 150, y: 470, w: 400, r: 3 }, { x: 570, y: 500, w: 380, r: -2 },
  ];
  const drawn = imgs.filter(Boolean);
  if (drawn.length) {
    drawn.forEach((img, i) => {
      const s = slots[i];
      ctx.save();
      ctx.translate(s.x + s.w / 2, y + s.y + s.w / 2);
      ctx.rotate((s.r * Math.PI) / 180);
      ctx.shadowColor = 'rgba(30,44,64,0.18)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 12;
      ctx.fillStyle = '#FFFFFF';
      const pad = 22, bottom = 70;
      ctx.fillRect(-s.w / 2, -s.w / 2, s.w, s.w + bottom - pad);
      ctx.shadowColor = 'transparent';
      const side = s.w - pad * 2;
      const sc = Math.max(side / img.naturalWidth, side / img.naturalHeight);
      const sw = side / sc, sh = side / sc;
      ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, -s.w / 2 + pad, -s.w / 2 + pad, side, side);
      if (i === 1) { ctx.fillStyle = 'rgba(233,188,195,0.92)'; ctx.fillRect(-55, -s.w / 2 - 18, 110, 36); }
      ctx.restore();
    });
    y += drawn.length > 2 ? 1060 : 640;
  }

  // Cifras
  ctx.fillStyle = navy;
  const shown = stats.filter((s) => !e.hidden.includes(s.key)).slice(0, 8);
  const colW = (W - 180) / 2;
  shown.forEach((s, i) => {
    const cx = 90 + (i % 2) * (colW + 0);
    const cy = y + Math.floor(i / 2) * 92;
    ctx.font = '500 56px "Playfair Display", serif';
    const v = String(s.value);
    ctx.fillText(v, cx, cy);
    const vw = ctx.measureText(v).width;
    ctx.font = '400 30px Inter, sans-serif';
    const label = s.label.length > 26 ? s.label.slice(0, 25) + '…' : s.label;
    ctx.fillText(label, cx + vw + 16, cy - 4);
  });
  y += Math.ceil(shown.length / 2) * 92 + 30;

  if (e.note) {
    ctx.font = '500 58px Caveat, cursive';
    for (const line of wrap(ctx, e.note, W - 180).slice(0, Math.max(1, Math.floor((H - 160 - y) / 66)))) { ctx.fillText(line, 90, y); y += 66; }
  }

  ctx.font = '600 36px "Playfair Display", serif';
  ctx.fillText("nerea's life.", 90, H - 90);
  return new Promise((res) => cv.toBlob(res, type, 0.9));
}
