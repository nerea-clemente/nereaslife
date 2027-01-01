// Memorias: Life lately. Muro de polaroids de la semana y el resto por meses.

import { save, flush } from '../store.js';
import { today, mondayOf, addDays, shortDate, MONTHS } from '../dates.js';
import { esc, sheet, toast, rerender } from '../ui.js';
import { memories, sortedMemories, memoriesBetween, addMemory, removeMemory, fillThumbs, fullURL } from '../memories.js';

const TILT = [-4, 3, -2, 5, -3, 2];
const TAPE = ['butter', 'pink', 'matcha', 'lavender'];

export const heartSvg = `<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 46 C14 36 10 28 13 21 C16 14 24 15 28 22 C32 15 40 14 43 21 C46 28 42 36 28 46 Z"/></svg>`;
export const cameraSvg = `<svg viewBox="0 0 56 56" aria-hidden="true"><rect x="8" y="18" width="40" height="28" rx="5"/><path d="M19 18 L22 12 H34 L37 18"/><circle cx="28" cy="32" r="8"/></svg>`;

export function polaroidHtml(m, i, { caption = true } = {}) {
  return `
    <button type="button" class="polaroid" style="--tilt:${TILT[i % TILT.length]}deg" data-mem="${esc(m.id)}">
      ${i % 3 === 1 ? `<i class="tape ${TAPE[i % TAPE.length]}"></i>` : ''}
      <img alt="${esc(m.title || 'Recuerdo del ' + shortDate(m.date))}" data-mem-thumb="${esc(m.id)}">
      ${caption ? `<span class="polaroid-cap">${esc(m.title || shortDate(m.date))}</span>` : ''}
      ${m.fav ? `<span class="polaroid-fav">${heartSvg}</span>` : ''}
    </button>`;
}

// Botones para añadir: cámara y galería. Comparten el mismo manejador (bindAddMemory).
export function addButtonsHtml() {
  return `
    <div class="mem-add">
      <label class="btn">Hacer foto<input type="file" accept="image/*" capture="environment" hidden data-memadd="camera"></label>
      <label class="btn ghost">De la galería<input type="file" accept="image/*" multiple hidden data-memadd="gallery"></label>
    </div>`;
}

export function bindAddMemory(view) {
  view.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-memadd]');
    if (!input || !input.files.length) return;
    const files = [...input.files];
    const camera = input.dataset.memadd === 'camera';
    input.value = '';
    toast(files.length > 1 ? `Guardando ${files.length} fotos…` : 'Guardando…');
    let last = null;
    for (const f of files) {
      try { last = await addMemory(f, { fromCamera: camera }); } catch { toast('No se ha podido guardar una foto'); }
    }
    rerender();
    if (last && files.length === 1) openMemory(last.id, { fresh: true });
    else if (last) toast(`${files.length} recuerdos guardados`);
  });
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mem]');
    if (b) openMemory(b.dataset.mem);
  });
}

export function openMemory(id, { fresh = false } = {}) {
  const m = memories().find((x) => x.id === id);
  if (!m) return;
  const { node, close } = sheet(`
    <img class="photo-full" alt="" data-full>
    ${fresh ? '<p class="small"><b>Guardada.</b> Si quieres, añade algo más. Todo es opcional.</p>' : ''}
    <label class="stack">Título<input class="field" data-f="title" value="${esc(m.title)}" placeholder="A sunny walk"></label>
    <label class="stack">Nota<textarea data-f="note" placeholder="Qué pasó, con quién, cómo estabas…">${esc(m.note)}</textarea></label>
    <label class="stack">Lugar<input class="field" data-f="place" value="${esc(m.place)}" placeholder="Aarhus"></label>
    <div class="inline-field"><label>Fecha</label><input type="date" class="field" style="width:auto" data-f="date" value="${m.date}" max="${today()}"></div>
    <label class="check" style="margin-top:12px"><input type="checkbox" data-f="fav" ${m.fav ? 'checked' : ''}><span class="box"></span><span>Favorita</span></label>
    <div class="actions" style="margin-top:16px">
      <button type="button" class="btn" data-close>Listo</button>
    </div>
    <button type="button" class="link" data-del style="color:var(--period)">Borrar recuerdo</button>
  `);
  fullURL(id).then((url) => { if (url) node.querySelector('[data-full]').src = url; });
  node.addEventListener('input', (e) => {
    const f = e.target.dataset.f;
    if (!f) return;
    m[f] = f === 'fav' ? e.target.checked : e.target.value;
    if (f === 'date' && !m.date) m.date = today();
    save();
  });
  node.addEventListener('change', (e) => {
    if (e.target.dataset.f === 'fav') { m.fav = e.target.checked; save(); }
  });
  node.addEventListener('click', async (e) => {
    if (e.target.closest('[data-close]')) { flush(); rerender(); }
    if (e.target.closest('[data-del]')) {
      if (!confirm('¿Borrar este recuerdo y su foto?')) return;
      await removeMemory(id);
      close();
      rerender();
    }
  });
  // Al cerrar tocando fuera también se guarda y se redibuja.
  node.parentElement.addEventListener('click', (e) => { if (e.target === node.parentElement) { flush(); rerender(); } });
}

export function renderMemories(view) {
  const t = today();
  const mon = mondayOf(t);
  const week = memoriesBetween(mon, addDays(mon, 6));
  const all = sortedMemories();
  const older = all.filter((m) => m.date < mon);
  const favs = all.filter((m) => m.fav).length;
  const places = new Set(week.map((m) => m.place.trim().toLowerCase()).filter(Boolean)).size;

  // Agrupa lo anterior por mes.
  const byMonth = [];
  for (const m of older) {
    const key = m.date.slice(0, 7);
    let g = byMonth.find((x) => x.key === key);
    if (!g) byMonth.push((g = { key, items: [] }));
    g.items.push(m);
  }

  view.innerHTML = `
    <header class="page-hello">
      <h1>Life lately</h1>
      <p class="hand">Small moments, big happiness.</p>
      <span class="page-doodle lavender">${cameraSvg}</span>
    </header>

    ${addButtonsHtml()}

    ${all.length ? `
    <section class="mem-week">
      <div class="card-head"><h2>Esta semana</h2><span class="count">${week.length} ${week.length === 1 ? 'recuerdo' : 'recuerdos'}</span></div>
      ${week.length
        ? `<div class="wall">${week.map((m, i) => polaroidHtml(m, i)).join('')}</div>
           <div class="mem-stats">
             <span><b>${week.length}</b> fotos</span>
             ${places ? `<span><b>${places}</b> ${places === 1 ? 'lugar' : 'lugares'}</span>` : ''}
             ${favs ? `<span><b>${favs}</b> favoritas en total</span>` : ''}
           </div>`
        : '<p class="muted small">Esta semana aún no hay fotos. Cualquier cosa pequeña vale.</p>'}
    </section>

    ${byMonth.map((g) => `
    <section class="mem-month">
      <div class="card-head"><h2>${MONTHS[Number(g.key.slice(5)) - 1][0].toUpperCase() + MONTHS[Number(g.key.slice(5)) - 1].slice(1)} ${g.key.slice(0, 4)}</h2><span class="count">${g.items.length}</span></div>
      <div class="mem-grid">${g.items.map((m) => `
        <button type="button" data-mem="${esc(m.id)}" aria-label="${esc(m.title || shortDate(m.date))}"><img alt="" data-mem-thumb="${esc(m.id)}"></button>`).join('')}</div>
    </section>`).join('')}
    ` : `
    <section class="empty-state">
      <span class="page-doodle lavender">${cameraSvg}</span>
      <h2>Aún no hay recuerdos</h2>
      <p class="muted">Un café, un paseo, una peli. Haz una foto y, si quieres, ponle título. Nada más.</p>
    </section>`}

    <p class="muted small mem-foot">Las fotos se guardan en este iPhone. Entran en la copia de seguridad de Ajustes si marcas "incluir fotos".</p>
  `;

  bindAddMemory(view);
  fillThumbs(view);
}
