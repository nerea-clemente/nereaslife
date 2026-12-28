import { state, save, MENU_SLOTS, uid } from '../store.js';
import { today, addDays, mondayOf, rangeLabel } from '../dates.js';
import { esc, toast, rerender, shareText } from '../ui.js';
import { extractIngredients, keyOf, sectionOf, SECTIONS } from '../ingredients.js';

const ALL_SECTIONS = [...SECTIONS, { id: 'otros', name: 'Otros' }];

// Ingredientes de toda la semana, agrupados y con cuántas veces salen.
export function weekItems(monday) {
  const menu = state.menus[monday];
  const map = new Map();
  if (!menu) return [];
  menu.days.forEach((d) => {
    for (const s of MENU_SLOTS) {
      for (const name of extractIngredients(d[s.id])) {
        const k = keyOf(name);
        const it = map.get(k) || { key: k, name, count: 0 };
        it.count++;
        map.set(k, it);
      }
    }
  });
  return [...map.values()].map((it) => ({ ...it, section: sectionOf(it.name) }));
}

export function renderShopping(view, params) {
  const monday = params.get('w') || mondayOf(today());
  const list = (state.shopping[monday] ||= { checked: {}, hidden: {}, extra: [] });
  const items = weekItems(monday).filter((it) => !list.hidden[it.key]);
  const extra = list.extra;
  const total = items.length + extra.length;
  const bought = items.filter((it) => list.checked[it.key]).length + extra.filter((x) => x.done).length;

  const row = (key, name, count, on, isExtra) => `
    <div class="shop-item ${on ? 'done' : ''}">
      <label class="check">
        <input type="checkbox" ${isExtra ? `data-extra="${esc(key)}"` : `data-item="${esc(key)}"`} ${on ? 'checked' : ''}>
        <span class="box"></span>
        <span>${esc(name)}${count > 1 ? ` <small>×${count}</small>` : ''}</span>
      </label>
      <button type="button" class="icon-btn small" ${isExtra ? `data-delextra="${esc(key)}"` : `data-hide="${esc(key)}"`} aria-label="Quitar de la lista">×</button>
    </div>`;

  const sections = ALL_SECTIONS.map((sec) => {
    const its = items.filter((it) => it.section === sec.id).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    if (!its.length) return '';
    return `<div class="shop-section"><div class="row-label">${sec.name}</div>${its.map((it) => row(it.key, it.name, it.count, !!list.checked[it.key])).join('')}</div>`;
  }).join('');

  const hiddenCount = Object.keys(list.hidden).length;

  view.innerHTML = `
    <header class="top">
      <button type="button" class="icon-btn" data-week="-7" aria-label="Semana anterior">‹</button>
      <div class="top-title">
        <h1>Compra</h1>
        <p>${rangeLabel(monday, addDays(monday, 6))}</p>
      </div>
      <button type="button" class="icon-btn" data-week="7" aria-label="Semana siguiente">›</button>
    </header>
    <nav class="segmented">
      <a href="#/menu?w=${monday}">Menú</a>
      <a class="on" href="#/compra?w=${monday}">Compra</a>
    </nav>

    <section class="card">
      <div class="card-head"><h2>Lista de la semana</h2><span class="count">${total ? `${bought} de ${total}` : ''}</span></div>
      ${items.length
        ? `<p class="muted small">Sale sola del menú de la semana. Marca lo que ya tienes o has comprado y quita con × lo que no necesites.</p>${sections}`
        : `<p class="muted small">Cuando haya menú para esta semana, aquí aparecerá la lista con sus ingredientes. <a class="link" href="#/menu?w=${monday}">Ir al menú</a></p>`}
      <div class="shop-section">
        <div class="row-label">Añadido por ti</div>
        ${extra.map((x) => row(x.id, x.text, 1, x.done, true)).join('')}
        <form class="capture" data-addextra>
          <input type="text" placeholder="Añadir algo más" aria-label="Añadir a la lista" enterkeyhint="done">
          <button type="submit" aria-label="Añadir">+</button>
        </form>
      </div>
      <div class="actions tight shop-actions">
        ${total ? '<button type="button" class="btn small" data-share>Compartir lista</button>' : ''}
        ${bought ? '<button type="button" class="btn small ghost" data-uncheck>Desmarcar todo</button>' : ''}
        ${hiddenCount ? `<button type="button" class="btn small ghost" data-unhide>Recuperar quitados (${hiddenCount})</button>` : ''}
      </div>
    </section>
  `;

  view.addEventListener('change', (e) => {
    const it = e.target.closest('[data-item]');
    if (it) { list.checked[it.dataset.item] = it.checked; save(); return rerender(); }
    const ex = e.target.closest('[data-extra]');
    if (ex) {
      const x = extra.find((y) => y.id === ex.dataset.extra);
      if (x) x.done = ex.checked;
      save();
      rerender();
    }
  });

  view.addEventListener('submit', (e) => {
    if (!e.target.closest('[data-addextra]')) return;
    e.preventDefault();
    const input = e.target.querySelector('input');
    const text = input.value.trim();
    if (!text) return;
    extra.push({ id: uid(), text, done: false });
    save();
    rerender();
  });

  view.addEventListener('click', (e) => {
    const w = e.target.closest('[data-week]');
    if (w) { location.hash = `#/compra?w=${addDays(monday, Number(w.dataset.week))}`; return; }
    const h = e.target.closest('[data-hide]');
    if (h) { list.hidden[h.dataset.hide] = true; save(); return rerender(); }
    const d = e.target.closest('[data-delextra]');
    if (d) { list.extra = extra.filter((x) => x.id !== d.dataset.delextra); save(); return rerender(); }
    if (e.target.closest('[data-uncheck]')) {
      list.checked = {};
      extra.forEach((x) => { x.done = false; });
      save();
      return rerender();
    }
    if (e.target.closest('[data-unhide]')) { list.hidden = {}; save(); return rerender(); }
    if (e.target.closest('[data-share]')) {
      const lines = [];
      for (const sec of ALL_SECTIONS) {
        const its = items.filter((it) => it.section === sec.id && !list.checked[it.key]);
        if (its.length) lines.push(`${sec.name}:`, ...its.map((it) => `- ${it.name}`), '');
      }
      const ex = extra.filter((x) => !x.done);
      if (ex.length) lines.push('Otros:', ...ex.map((x) => `- ${x.text}`));
      shareText(`Lista de la compra (${rangeLabel(monday, addDays(monday, 6))})`, lines.join('\n').trim());
    }
  });
}
