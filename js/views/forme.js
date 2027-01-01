// "Para mí": planes con contador por semana o por mes, sin rachas ni avisos.
// Cine con lista de pelis vistas y pelis pendientes.
import { state, save, uid } from '../store.js';
import { today, addDays, mondayOf, shortDate } from '../dates.js';
import { esc, sheet, toast, rerender } from '../ui.js';

export function forMe() {
  state.forMe ||= {};
  const f = state.forMe;
  f.items ||= [];
  f.log ||= [];
  f.wishes ||= [];
  return f;
}

export const hasForMe = () => (state.forMe?.items || []).length > 0;

const periodOf = (per, date) => per === 'week'
  ? { from: mondayOf(date), to: addDays(mondayOf(date), 6), label: 'esta semana' }
  : { from: `${date.slice(0, 7)}-01`, to: `${date.slice(0, 7)}-31`, label: 'este mes' };

const active = (it, date) => (!it.from || it.from <= date.slice(0, it.from.length)) && (!it.to || it.to >= date.slice(0, it.to.length));

// Objetivo de este periodo: el último tramo del plan que ya ha empezado.
function targetOf(it, date) {
  if (!it.steps?.length) return Number(it.target) || 1;
  const ym = date.slice(0, 7);
  const step = [...it.steps].sort((a, b) => a.from.localeCompare(b.from)).filter((s) => s.from <= ym).pop();
  return step ? Number(step.target) : Number(it.target) || 1;
}

function countOf(it, date) {
  const p = periodOf(it.per, date);
  const logs = forMe().log.filter((l) => l.item === it.id && l.date >= p.from && l.date <= p.to);
  return { n: logs.length, sub: logs.filter((l) => l.sub).length, label: p.label };
}

function counterRows(date) {
  return forMe().items.filter((it) => active(it, date)).map((it) => {
    const c = countOf(it, date);
    const t = targetOf(it, date);
    const met = c.n >= t;
    return `
      <div class="fm-row ${met ? 'met' : ''}">
        <div class="fm-text">
          <b>${esc(it.name)}</b>
          <small>${c.n} de ${t} ${c.label}${it.subLabel ? ` | ${esc(it.subLabel)} ${c.sub} de ${it.subTarget || 1}` : ''}</small>
        </div>
        <button type="button" class="fm-plus" data-fmadd="${esc(it.id)}" aria-label="Apuntar ${esc(it.name)}">+</button>
      </div>`;
  }).join('');
}

export function forMeCardHtml(date = today()) {
  return `
    <section class="area forme" data-forme>
      <div class="card-head"><div><span class="hand">Just for joy</span><h2>Para mí</h2></div><a class="link" href="#/parami">Ver ›</a></div>
      ${counterRows(date)}
    </section>`;
}

function addLog(itemId, extra = {}) {
  const it = forMe().items.find((x) => x.id === itemId);
  forMe().log.push({ id: uid(), item: itemId, date: today(), ...extra });
  save();
  toast(`${it?.name || 'Hecho'}: apuntado`);
  rerender();
}

function openFilm(itemId, wish) {
  const it = forMe().items.find((x) => x.id === itemId);
  const wishes = forMe().wishes;
  const { node, close } = sheet(`
    <h2>${esc(it.name)}</h2>
    ${wishes.length && !wish ? `
      <div class="row-label">De tu lista</div>
      <div class="chips">${wishes.map((w) => `<button type="button" class="chip" data-pick="${esc(w.id)}">${esc(w.title)}</button>`).join('')}</div>` : ''}
    <div class="row-label">Película</div>
    <input class="field" data-title value="${esc(wish?.title || '')}" placeholder="Título">
    <div class="row-label">Nota</div>
    <textarea class="field" rows="3" data-note placeholder="Qué te ha parecido">${esc(wish?.note || '')}</textarea>
    <div class="row-label">Fecha</div>
    <input class="field" type="date" data-date value="${today()}">
    ${it.subLabel ? `<label class="check"><input type="checkbox" data-sub><span class="box"></span><span>${esc(it.subLabel[0].toUpperCase() + it.subLabel.slice(1))}</span></label>` : ''}
    <div class="actions"><button type="button" class="btn" data-save>Guardar</button><button type="button" class="btn ghost" data-close>Cancelar</button></div>
  `);
  let picked = wish?.id || null;
  node.addEventListener('click', (e) => {
    const p = e.target.closest('[data-pick]');
    if (p) {
      const w = wishes.find((x) => x.id === p.dataset.pick);
      picked = w.id;
      node.querySelector('[data-title]').value = w.title;
      node.querySelectorAll('[data-pick]').forEach((b) => b.classList.toggle('on', b === p));
      return;
    }
    if (!e.target.closest('[data-save]')) return;
    const title = node.querySelector('[data-title]').value.trim();
    forMe().log.push({
      id: uid(), item: itemId, date: node.querySelector('[data-date]').value || today(),
      title, note: node.querySelector('[data-note]').value.trim(), sub: !!node.querySelector('[data-sub]')?.checked,
    });
    if (picked) forMe().wishes = wishes.filter((w) => w.id !== picked);
    save(); close(); toast('Película apuntada'); rerender();
  });
}

function openWish() {
  const { node, close } = sheet(`
    <h2>Quiero ver</h2>
    <div class="row-label">Película</div>
    <input class="field" data-title placeholder="Título">
    <div class="row-label">Nota</div>
    <input class="field" data-note placeholder="Dónde la echan, quién la recomendó...">
    <div class="actions"><button type="button" class="btn" data-save>Añadir</button><button type="button" class="btn ghost" data-close>Cancelar</button></div>
  `);
  setTimeout(() => node.querySelector('[data-title]').focus(), 50);
  node.addEventListener('click', (e) => {
    if (!e.target.closest('[data-save]')) return;
    const title = node.querySelector('[data-title]').value.trim();
    if (!title) return;
    forMe().wishes.push({ id: uid(), title, note: node.querySelector('[data-note]').value.trim(), added: today() });
    save(); close(); rerender();
  });
}

export function bindForMe(view) {
  view.addEventListener('click', (e) => {
    const add = e.target.closest('[data-fmadd]');
    if (add) {
      const it = forMe().items.find((x) => x.id === add.dataset.fmadd);
      if (it?.kind === 'film') openFilm(it.id);
      else addLog(add.dataset.fmadd);
      return;
    }
    const del = e.target.closest('[data-fmdel]');
    if (del && confirm('¿Quitar esta entrada?')) {
      forMe().log = forMe().log.filter((l) => l.id !== del.dataset.fmdel);
      save(); rerender(); return;
    }
    if (e.target.closest('[data-wishadd]')) return openWish();
    const wd = e.target.closest('[data-wishdel]');
    if (wd) { forMe().wishes = forMe().wishes.filter((w) => w.id !== wd.dataset.wishdel); save(); rerender(); return; }
    const ws = e.target.closest('[data-wishseen]');
    if (ws) {
      const film = forMe().items.find((x) => x.kind === 'film');
      if (film) openFilm(film.id, forMe().wishes.find((w) => w.id === ws.dataset.wishseen));
    }
  });
}

export function renderForMe(view) {
  const f = forMe();
  const t = today();
  const film = f.items.find((x) => x.kind === 'film');
  const films = film ? f.log.filter((l) => l.item === film.id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const recent = f.log.filter((l) => l.item !== film?.id && l.date >= addDays(t, -30)).sort((a, b) => b.date.localeCompare(a.date));
  const nameOf = (id) => f.items.find((x) => x.id === id)?.name || '';

  view.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="#/mas" aria-label="Volver">‹</a>
      <div class="top-title"><h1>Para mí</h1></div>
      <span style="width:38px"></span>
    </header>

    <section class="card forme">${counterRows(t)}</section>

    ${film ? `
    <section class="card">
      <div class="card-head"><h2>Quiero ver</h2><button type="button" class="link" data-wishadd>+ Añadir</button></div>
      ${f.wishes.length ? f.wishes.map((w) => `
        <div class="fm-item">
          <div><b>${esc(w.title)}</b>${w.note ? `<small>${esc(w.note)}</small>` : ''}</div>
          <span class="fm-actions"><button type="button" class="link" data-wishseen="${esc(w.id)}">Vista</button><button type="button" class="link muted" data-wishdel="${esc(w.id)}" aria-label="Quitar">×</button></span>
        </div>`).join('') : '<p class="muted small">Nada todavía.</p>'}
    </section>

    <section class="card">
      <div class="card-head"><h2>Películas vistas</h2></div>
      ${films.length ? films.map((l) => `
        <div class="fm-item">
          <div><b>${esc(l.title || 'Sin título')}</b><small>${shortDate(l.date)}${l.sub && film.subLabel ? ` | ${esc(film.subLabel)}` : ''}${l.note ? ` | ${esc(l.note)}` : ''}</small></div>
          <button type="button" class="link muted" data-fmdel="${esc(l.id)}" aria-label="Quitar">×</button>
        </div>`).join('') : '<p class="muted small">Aún ninguna.</p>'}
    </section>` : ''}

    ${recent.length ? `
    <section class="card">
      <div class="card-head"><h2>Últimos 30 días</h2></div>
      ${recent.map((l) => `
        <div class="fm-item">
          <div><b>${esc(nameOf(l.item))}</b><small>${shortDate(l.date)}</small></div>
          <button type="button" class="link muted" data-fmdel="${esc(l.id)}" aria-label="Quitar">×</button>
        </div>`).join('')}
    </section>` : ''}
  `;
  bindForMe(view);
}

// Importar desde un archivo { kind: 'nereaslife-forme', items: [...] }.
export function importForMe(data) {
  const f = forMe();
  for (const it of data.items || []) {
    const i = f.items.findIndex((x) => x.id === it.id);
    if (i >= 0) f.items[i] = it; else f.items.push(it);
  }
  if (data.order) f.items.sort((a, b) => data.order.indexOf(a.id) - data.order.indexOf(b.id));
  save();
}
