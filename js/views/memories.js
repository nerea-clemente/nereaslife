// Memorias: Life lately. Vistas: hoy, semana, mes, calendario, línea de tiempo, favoritas y un día como hoy.

import { state, save, flush } from '../store.js';
import { today, mondayOf, addDays, shortDate, longDate, iso, parse, diffDays, MONTHS, WEEKDAYS_SHORT, weekdayIndex } from '../dates.js';
import { esc, sheet, toast, rerender, shareFile } from '../ui.js';
import { getPhoto } from '../photos.js';
import { memories, sortedMemories, addMemory, removeMemory, fillThumbs, fullURL, FULL, memoryCats, MOODS } from '../memories.js';

const TILT = [-4, 3, -2, 5, -3, 2];
const TAPE = ['butter', 'pink', 'matcha', 'lavender'];
const VIEWS = [['hoy', 'Hoy'], ['semana', 'Esta semana'], ['mes', 'Este mes'], ['calendario', 'Calendario'], ['linea', 'Línea de tiempo'], ['favoritas', 'Favoritas'], ['dia', 'Un día como hoy']];

export const heartSvg = `<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 46 C14 36 10 28 13 21 C16 14 24 15 28 22 C32 15 40 14 43 21 C46 28 42 36 28 46 Z"/></svg>`;
export const cameraSvg = `<svg viewBox="0 0 56 56" aria-hidden="true"><rect x="8" y="18" width="40" height="28" rx="5"/><path d="M19 18 L22 12 H34 L37 18"/><circle cx="28" cy="32" r="8"/></svg>`;
const flowerSvg = `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="6" class="fill-butter"/><path d="M28 22 C22 12 34 12 28 22 M34 28 C44 22 44 34 34 28 M28 34 C34 44 22 44 28 34 M22 28 C12 34 12 22 22 28"/></svg>`;

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const monthName = (ym) => `${cap(MONTHS[Number(ym.slice(5, 7)) - 1])} ${ym.slice(0, 4)}`;

// Lo que se ha elegido en la pantalla (no se guarda: al volver empieza en "Esta semana").
let ui = { view: 'semana', cat: null, month: null };

export function polaroidHtml(m, i, { caption = true } = {}) {
  return `
    <button type="button" class="polaroid" style="--tilt:${TILT[i % TILT.length]}deg" data-mem="${esc(m.id)}">
      ${i % 3 === 1 ? `<i class="tape ${TAPE[i % TAPE.length]}"></i>` : ''}
      <img alt="${esc(m.title || 'Recuerdo del ' + shortDate(m.date))}" data-mem-thumb="${esc(m.id)}">
      ${caption ? `<span class="polaroid-cap">${esc(m.title || shortDate(m.date))}</span>` : ''}
      ${m.fav ? `<span class="polaroid-fav">${heartSvg}</span>` : ''}
    </button>`;
}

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

// ---------- Ficha de un recuerdo ----------

export function openMemory(id, { fresh = false } = {}) {
  const m = memories().find((x) => x.id === id);
  if (!m) return;
  m.cats ||= [];
  const cats = memoryCats();
  const { node, close } = sheet(`
    <img class="photo-full" alt="" data-full>
    ${fresh ? '<p class="small"><b>Guardada.</b> Si quieres, añade algo más. Todo es opcional.</p>' : ''}
    <label class="stack">Título<input class="field" data-f="title" value="${esc(m.title)}" placeholder="A sunny walk"></label>
    <label class="stack">Nota<textarea data-f="note" placeholder="Qué pasó, con quién, cómo estabas…">${esc(m.note)}</textarea></label>
    <label class="stack">Lugar<input class="field" data-f="place" value="${esc(m.place)}" placeholder="Aarhus"></label>
    <div class="inline-field"><label>Fecha y hora</label>
      <span class="mem-when"><input type="date" class="field" data-f="date" value="${m.date}" max="${today()}"><input type="time" class="field" data-f="time" value="${m.time || ''}"></span>
    </div>
    <div class="row-label">Cómo estaba</div>
    <div class="chips">${MOODS.map((x) => `<button type="button" class="chip ${m.mood === x ? 'on' : ''}" data-mood="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <div class="row-label">Categorías</div>
    <div class="chips">${cats.map((x) => `<button type="button" class="chip ${m.cats.includes(x) ? 'on' : ''}" data-cat="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <label class="check" style="margin-top:16px"><input type="checkbox" data-f="fav" ${m.fav ? 'checked' : ''}><span class="box"></span><span>Favorita</span></label>
    <div class="actions" style="margin-top:16px">
      <button type="button" class="btn" data-close>Listo</button>
      <button type="button" class="btn ghost" data-share>Guardar en Fotos</button>
    </div>
    <button type="button" class="link" data-del style="color:var(--period)">Borrar recuerdo</button>
  `);
  fullURL(id).then((url) => { if (url) node.querySelector('[data-full]').src = url; });
  node.addEventListener('input', (e) => {
    const f = e.target.dataset.f;
    if (!f) return;
    if (f === 'fav') m.fav = e.target.checked;
    else if (f === 'date') m.date = e.target.value || m.date;
    else m[f] = e.target.value;
    save();
  });
  node.addEventListener('click', async (e) => {
    const mood = e.target.closest('[data-mood]');
    if (mood) {
      m.mood = m.mood === mood.dataset.mood ? null : mood.dataset.mood;
      node.querySelectorAll('[data-mood]').forEach((c) => c.classList.toggle('on', c.dataset.mood === m.mood));
      save(); return;
    }
    const cat = e.target.closest('[data-cat]');
    if (cat) {
      const c = cat.dataset.cat;
      m.cats = m.cats.includes(c) ? m.cats.filter((x) => x !== c) : [...m.cats, c];
      cat.classList.toggle('on', m.cats.includes(c));
      save(); return;
    }
    if (e.target.closest('[data-share]')) {
      const blob = await getPhoto(FULL(id));
      if (blob) await shareFile(blob, `recuerdo-${m.date}.jpg`, m.title || 'Recuerdo');
      return;
    }
    if (e.target.closest('[data-close]')) { flush(); rerender(); }
    if (e.target.closest('[data-del]')) {
      if (!confirm('¿Borrar este recuerdo y su foto?')) return;
      await removeMemory(id);
      close();
      rerender();
    }
  });
  node.parentElement.addEventListener('click', (e) => { if (e.target === node.parentElement) { flush(); rerender(); } });
}

function openCats() {
  const { node, close } = sheet(`
    <h2>Categorías</h2>
    <p class="muted small">Una por línea. Si cambias un nombre, los recuerdos que la tenían la conservan con el nombre nuevo.</p>
    <textarea data-cats rows="8">${esc(memoryCats().join('\n'))}</textarea>
    <div class="actions" style="margin-top:16px"><button type="button" class="btn" data-savecats>Guardar</button></div>
  `);
  node.querySelector('[data-savecats]').addEventListener('click', () => {
    const before = memoryCats();
    const after = node.querySelector('[data-cats]').value.split('\n').map((x) => x.trim()).filter(Boolean);
    // Renombrados en la misma posición: se actualizan en los recuerdos.
    const rename = new Map();
    before.forEach((c, i) => { if (after[i] && after[i] !== c && !after.includes(c)) rename.set(c, after[i]); });
    for (const m of memories()) {
      m.cats = (m.cats || []).map((c) => rename.get(c) || c).filter((c) => after.includes(c));
    }
    state.memoryCats = after;
    if (ui.cat && !after.includes(ui.cat)) ui.cat = null;
    flush(); close(); rerender();
  });
}

// ---------- Vistas ----------

function wall(list, empty) {
  return list.length
    ? `<div class="wall">${list.map((m, i) => polaroidHtml(m, i)).join('')}</div>`
    : `<p class="muted small mem-empty">${empty}</p>`;
}

function statsHtml(list) {
  if (!list.length) return '';
  const places = new Set(list.map((m) => (m.place || '').trim().toLowerCase()).filter(Boolean)).size;
  const favs = list.filter((m) => m.fav).length;
  const days = new Set(list.map((m) => m.date)).size;
  return `
    <div class="mem-stats">
      <span><b>${list.length}</b> ${list.length === 1 ? 'foto' : 'fotos'}</span>
      <span><b>${days}</b> ${days === 1 ? 'día' : 'días'}</span>
      ${places ? `<span><b>${places}</b> ${places === 1 ? 'lugar' : 'lugares'}</span>` : ''}
      ${favs ? `<span><b>${favs}</b> ${favs === 1 ? 'favorita' : 'favoritas'}</span>` : ''}
    </div>`;
}

function calendarHtml(list, ym) {
  const first = `${ym}-01`;
  const d0 = parse(first);
  const daysIn = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
  const lead = weekdayIndex(first);
  const byDay = {};
  for (const m of list) if (m.date.startsWith(ym)) (byDay[m.date] ||= []).push(m);
  const t = today();
  const prev = iso(new Date(d0.getFullYear(), d0.getMonth() - 1, 1)).slice(0, 7);
  const next = iso(new Date(d0.getFullYear(), d0.getMonth() + 1, 1)).slice(0, 7);
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let n = 1; n <= daysIn; n++) {
    const date = `${ym}-${String(n).padStart(2, '0')}`;
    const items = byDay[date] || [];
    const last = items[0];
    cells.push(last
      ? `<button type="button" class="cal-day has" data-calday="${date}" aria-label="${longDate(date)}, ${items.length} ${items.length === 1 ? 'foto' : 'fotos'}"><img alt="" data-mem-thumb="${esc(last.id)}"><span>${n}</span>${items.length > 1 ? `<i>${items.length}</i>` : ''}</button>`
      : `<span class="cal-day ${date > t ? 'future' : ''} ${date === t ? 'today' : ''}"><span>${n}</span></span>`);
  }
  const count = Object.values(byDay).reduce((a, x) => a + x.length, 0);
  return `
    <div class="cal-head">
      <button type="button" class="icon-btn" data-calmonth="${prev}" aria-label="Mes anterior">‹</button>
      <h2>${monthName(ym)}</h2>
      <button type="button" class="icon-btn" data-calmonth="${next}" aria-label="Mes siguiente" ${next > t.slice(0, 7) ? 'disabled' : ''}>›</button>
    </div>
    <div class="cal-grid">${WEEKDAYS_SHORT.map((w) => `<small>${w}</small>`).join('')}${cells.join('')}</div>
    <p class="muted small" style="margin-top:12px">${count ? `${count} ${count === 1 ? 'recuerdo' : 'recuerdos'} este mes` : 'Este mes aún no hay fotos.'}</p>`;
}

function timelineHtml(list) {
  if (!list.length) return '<p class="muted small mem-empty">Aún no hay recuerdos.</p>';
  const out = [];
  let lastMonth = null, lastDay = null;
  for (const m of list) {
    const ym = m.date.slice(0, 7);
    if (ym !== lastMonth) { out.push(`<h2 class="tl-month">${monthName(ym)}</h2>`); lastMonth = ym; lastDay = null; }
    if (m.date !== lastDay) { out.push(`<div class="tl-day">${longDate(m.date)}</div>`); lastDay = m.date; }
    const meta = [m.time, m.place, m.mood].filter(Boolean).map(esc).join(' | ');
    out.push(`
      <button type="button" class="tl-item" data-mem="${esc(m.id)}">
        <img alt="" data-mem-thumb="${esc(m.id)}">
        <span>
          <b>${esc(m.title || 'Sin título')}${m.fav ? ' <i class="tl-fav">' + heartSvg + '</i>' : ''}</b>
          ${meta ? `<small>${meta}</small>` : ''}
          ${m.note ? `<span class="tl-note">${esc(m.note)}</span>` : ''}
          ${(m.cats || []).length ? `<span class="tl-cats">${m.cats.map(esc).join(', ')}</span>` : ''}
        </span>
      </button>`);
  }
  return `<div class="timeline">${out.join('')}</div>`;
}

function onThisDayHtml(all, t) {
  const md = t.slice(5);
  const years = {};
  for (const m of all) if (m.date.slice(5) === md && m.date.slice(0, 4) < t.slice(0, 4)) (years[m.date.slice(0, 4)] ||= []).push(m);
  const keys = Object.keys(years).sort().reverse();
  if (!keys.length) {
    return `
      <section class="empty-state">
        <span class="page-doodle">${flowerSvg}</span>
        <h2>Un día como hoy</h2>
        <p class="muted">Aquí verás lo que guardaste un ${Number(t.slice(8))} de ${MONTHS[Number(t.slice(5, 7)) - 1]} de otros años. Este es el primero: ya irá llenándose.</p>
      </section>`;
  }
  return keys.map((y) => {
    const n = Number(t.slice(0, 4)) - Number(y);
    return `<h2 class="tl-month">Hace ${n} ${n === 1 ? 'año' : 'años'}</h2>${wall(years[y], '')}`;
  }).join('');
}

function backupNudge(count) {
  if (!count) return '';
  const last = state.settings.lastBackup;
  const days = last ? diffDays(today(), iso(new Date(last))) : null;
  if (days != null && days < 30) return '';
  return `
    <a class="nudge" href="#/ajustes">
      <b>${days == null ? 'Aún no has hecho ninguna copia' : `Tu última copia es de hace ${days} días`}</b>
      <span>Tus fotos viven solo en este iPhone. Haz una copia con fotos y guárdala en iCloud Drive ›</span>
    </a>`;
}

export function renderMemories(view) {
  const t = today();
  const allSorted = sortedMemories();
  // En el filtro solo salen las categorías que ya usa algún recuerdo.
  const cats = memoryCats().filter((c) => allSorted.some((m) => (m.cats || []).includes(c)));
  const all = ui.cat ? allSorted.filter((m) => (m.cats || []).includes(ui.cat)) : allSorted;
  const mon = mondayOf(t);
  const ym = ui.month || t.slice(0, 7);

  let body = '';
  switch (ui.view) {
    case 'hoy': {
      const list = all.filter((m) => m.date === t);
      body = `<section class="mem-week"><div class="card-head"><h2>${cap(longDate(t))}</h2></div>${wall(list, 'Hoy aún no hay fotos.')}</section>`;
      break;
    }
    case 'mes': {
      const list = all.filter((m) => m.date.startsWith(t.slice(0, 7)));
      body = `<section class="mem-week"><div class="card-head"><h2>${monthName(t.slice(0, 7))}</h2></div>${wall(list, 'Este mes aún no hay fotos.')}${statsHtml(list)}</section>`;
      break;
    }
    case 'calendario':
      body = `<section class="mem-cal">${calendarHtml(all, ym)}</section>`;
      break;
    case 'linea':
      body = timelineHtml(all);
      break;
    case 'favoritas': {
      const list = all.filter((m) => m.fav);
      body = `<section class="mem-week"><div class="card-head"><h2>Favoritas</h2><span class="count">${list.length}</span></div>${wall(list, 'Marca una foto como favorita y aparecerá aquí.')}</section>`;
      break;
    }
    case 'dia':
      body = onThisDayHtml(allSorted, t);
      break;
    default: {
      const list = all.filter((m) => m.date >= mon && m.date <= addDays(mon, 6));
      body = `<section class="mem-week"><div class="card-head"><h2>Esta semana</h2><span class="count">${shortDate(mon)} – ${shortDate(addDays(mon, 6))}</span></div>${wall(list, 'Esta semana aún no hay fotos. Cualquier cosa pequeña vale.')}${statsHtml(list)}</section>`;
    }
  }

  view.innerHTML = `
    <header class="page-hello">
      <h1>Life lately</h1>
      <p class="hand">Small moments, big happiness.</p>
      <span class="page-doodle lavender">${cameraSvg}</span>
    </header>

    ${addButtonsHtml()}

    ${allSorted.length ? `
    <nav class="view-chips" aria-label="Vistas">${VIEWS.map(([k, l]) => `<button type="button" class="chip ${ui.view === k ? 'on' : ''}" data-mview="${k}">${l}</button>`).join('')}</nav>
    ${ui.view !== 'dia' && cats.length ? `
    <nav class="view-chips cats" aria-label="Categorías">
      <button type="button" class="chip small ${!ui.cat ? 'on' : ''}" data-mcat="">Todas</button>
      ${cats.map((c) => `<button type="button" class="chip small ${ui.cat === c ? 'on' : ''}" data-mcat="${esc(c)}">${esc(c)}</button>`).join('')}
    </nav>` : ''}
    ${body}
    ${backupNudge(allSorted.length)}
    ` : `
    <section class="empty-state">
      <span class="page-doodle lavender">${cameraSvg}</span>
      <h2>Aún no hay recuerdos</h2>
      <p class="muted">Un café, un paseo, una peli. Haz una foto y, si quieres, ponle título. Nada más.</p>
    </section>`}

    <div class="mem-foot">
      <button type="button" class="link" data-editcats>Editar categorías</button>
      <p class="muted small">Las fotos se guardan en este iPhone, en dos tamaños. La copia de seguridad de Ajustes las incluye.</p>
    </div>
  `;

  bindAddMemory(view);
  view.addEventListener('click', (e) => {
    const v = e.target.closest('[data-mview]');
    if (v) { ui.view = v.dataset.mview; ui.month = null; rerender(); return; }
    const c = e.target.closest('[data-mcat]');
    if (c) { ui.cat = c.dataset.mcat || null; rerender(); return; }
    const mo = e.target.closest('[data-calmonth]');
    if (mo) { ui.month = mo.dataset.calmonth; rerender(); return; }
    const day = e.target.closest('[data-calday]');
    if (day) { openDay(day.dataset.calday, all); return; }
    if (e.target.closest('[data-editcats]')) openCats();
  });
  fillThumbs(view);
}

function openDay(date, all) {
  const list = all.filter((m) => m.date === date);
  if (list.length === 1) return openMemory(list[0].id);
  const { node, close } = sheet(`<h2>${cap(longDate(date))}</h2>${wall(list, '')}`);
  fillThumbs(node);
  node.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mem]');
    if (b) { close(); openMemory(b.dataset.mem); }
  });
}
