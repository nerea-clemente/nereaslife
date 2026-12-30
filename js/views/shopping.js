import { state, save, MENU_SLOTS, uid } from '../store.js';
import { today, addDays, mondayOf, rangeLabel } from '../dates.js';
import { esc, toast, rerender, shareText, sheet } from '../ui.js';
import { money, fmtMoney, symbol } from '../money.js';
import { productKey, rememberPrice, openReceipt } from './receipt.js';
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
  const m = money();
  const monday = params.get('w') || mondayOf(today());
  const list = (state.shopping[monday] ||= { checked: {}, hidden: {}, extra: [] });
  const pantry = (state.pantry ||= {});
  const where = (m.where ||= {});
  const all = weekItems(monday).filter((it) => !list.hidden[it.key]);
  const items = all.filter((it) => !pantry[it.key]);
  const atHome = all.filter((it) => pantry[it.key]);
  const extra = list.extra;
  const total = items.length + extra.length;
  const bought = items.filter((it) => list.checked[it.key]).length + extra.filter((x) => x.done).length;
  const priceOf = (name, store) => m.prices?.[productKey(name)]?.stores?.[store]?.price ?? null;

  // Todo lo que falta, con su súper y su precio conocido.
  const entries = [
    ...items.map((it) => ({ key: it.key, name: it.name, count: it.count, section: it.section, done: !!list.checked[it.key], isExtra: false })),
    ...extra.map((x) => ({ key: x.id, name: x.text, count: 1, section: sectionOf(x.text), done: x.done, isExtra: true })),
  ].map((x) => {
    const store = where[productKey(x.name)] || '';
    return { ...x, store, price: store ? priceOf(x.name, store) : null };
  });
  const stores = [...new Set(entries.filter((x) => x.store).map((x) => x.store))];
  const pending = entries.filter((x) => !x.done);
  const est = pending.reduce((a, x) => a + (x.price || 0), 0);
  const withPrice = pending.filter((x) => x.price != null).length;
  const storeOrder = [...(m.stores || []).map((s) => s.name).filter((n) => stores.includes(n)), ...stores.filter((n) => !(m.stores || []).some((s) => s.name === n))];

  const row = (x) => `
    <div class="shop-item ${x.done ? 'done' : ''}">
      <label class="check">
        <input type="checkbox" ${x.isExtra ? `data-extra="${esc(x.key)}"` : `data-item="${esc(x.key)}"`} ${x.done ? 'checked' : ''}>
        <span class="box"></span>
      </label>
      <button type="button" class="shop-name" data-prod="${esc(x.name)}">${esc(x.name)}${x.count > 1 ? ` <small>×${x.count}</small>` : ''}${x.isExtra ? ' <span class="tag">extra</span>' : ''}${x.price != null ? ` <small class="price">${fmtMoney(x.price, { alt: false, dec: 2 })}</small>` : ''}</button>
      ${x.isExtra ? '' : `<button type="button" class="icon-btn small" data-pantry="${esc(x.key)}" aria-label="Lo tengo en casa" title="Lo tengo en casa">⌂</button>`}
      <button type="button" class="icon-btn small" ${x.isExtra ? `data-delextra="${esc(x.key)}"` : `data-hide="${esc(x.key)}"`} aria-label="Quitar de la lista">×</button>
    </div>`;

  const bySection = (xs) => ALL_SECTIONS.map((sec) => {
    const its = xs.filter((x) => x.section === sec.id).sort((a, b) => a.name.localeCompare(b.name, 'es'));
    return its.length ? `<div class="row-label sub">${sec.name}</div>${its.map(row).join('')}` : '';
  }).join('');

  const groups = [...storeOrder.map((st) => ({ title: st, xs: entries.filter((x) => x.store === st) })), { title: stores.length ? 'Sin súper asignado' : '', xs: entries.filter((x) => !x.store) }]
    .filter((g) => g.xs.length)
    .map((g) => {
      const sub = g.xs.filter((x) => !x.done && x.price != null).reduce((a, x) => a + x.price, 0);
      return `<div class="shop-store">${g.title ? `<div class="store-head"><h3>${esc(g.title)}</h3>${sub ? `<span>${fmtMoney(sub, { alt: false })}</span>` : ''}</div>` : ''}${bySection(g.xs)}</div>`;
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
      <a href="#/precios">Precios</a>
    </nav>

    ${pending.length ? `
      <section class="card shop-summary">
        <div><small>Total estimado</small><b>${withPrice ? fmtMoney(est, { alt: false }) : '—'}</b></div>
        <p class="muted small">${withPrice ? `Con los precios que conoces (${withPrice} de ${pending.length} productos).` : 'Toca un producto para decir dónde lo compras y a qué precio.'} No me invento precios: salen de lo que apuntas o de tus tickets.</p>
        ${stores.length > 2 ? `<p class="small warn">Esta semana salen ${stores.length} súpers (${stores.map(esc).join(', ')}). Intenta dejarlo en dos.</p>` : ''}
      </section>` : ''}

    <section class="card">
      <div class="card-head"><h2>Lista de la semana</h2><span class="count">${total ? `${bought} de ${total}` : ''}</span></div>
      ${all.length || extra.length
        ? `<p class="muted small">Sale sola del menú, sumando lo que se repite. Toca un producto para elegir súper y precio; ⌂ si ya lo tienes en casa.</p>${groups}`
        : `<p class="muted small">Cuando haya menú para esta semana, aquí aparecerá la lista con sus ingredientes. <a class="link" href="#/menu?w=${monday}">Ir al menú</a></p>`}
      <form class="capture" data-addextra>
        <input type="text" placeholder="Añadir algo que no está en el menú" aria-label="Añadir a la lista" enterkeyhint="done">
        <button type="submit" aria-label="Añadir">+</button>
      </form>
      <div class="actions tight shop-actions">
        ${total ? '<button type="button" class="btn small" data-finish>He terminado la compra</button>' : ''}
        ${total ? '<button type="button" class="btn small ghost" data-share>Compartir lista</button>' : ''}
        ${bought ? '<button type="button" class="btn small ghost" data-uncheck>Desmarcar todo</button>' : ''}
        ${hiddenCount ? `<button type="button" class="btn small ghost" data-unhide>Recuperar quitados (${hiddenCount})</button>` : ''}
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>Despensa</h2><span class="count">${Object.keys(pantry).length || ''}</span></div>
      <p class="muted small">Lo que ya tienes en casa no sale en la lista. Quítalo cuando se acabe.</p>
      <div class="pantry">${Object.entries(pantry).sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([k, n]) => `<span class="pantry-chip">${esc(n)}<button type="button" data-unpantry="${esc(k)}" aria-label="Se ha acabado">×</button></span>`).join('')}</div>
      <form class="capture" data-addpantry>
        <input type="text" placeholder="Añadir a la despensa (arroz, aceite…)" aria-label="Añadir a la despensa" enterkeyhint="done">
        <button type="submit" aria-label="Añadir">+</button>
      </form>
      ${atHome.length ? `<p class="muted small">Esta semana no compras: ${atHome.map((x) => esc(x.name)).join(', ')}.</p>` : ''}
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
    const f = e.target.closest('[data-addextra],[data-addpantry]');
    if (!f) return;
    e.preventDefault();
    const text = f.querySelector('input').value.trim();
    if (!text) return;
    if (f.hasAttribute('data-addpantry')) pantry[keyOf(text)] = text.replace(/^./, (c) => c.toUpperCase());
    else extra.push({ id: uid(), text, done: false });
    save();
    rerender();
  });

  view.addEventListener('click', (e) => {
    const w = e.target.closest('[data-week]');
    if (w) { location.hash = `#/compra?w=${addDays(monday, Number(w.dataset.week))}`; return; }
    const h = e.target.closest('[data-hide]');
    if (h) { list.hidden[h.dataset.hide] = true; save(); return rerender(); }
    const pa = e.target.closest('[data-pantry]');
    if (pa) { const it = all.find((x) => x.key === pa.dataset.pantry); pantry[it.key] = it.name; save(); toast(`${it.name}: en la despensa`); return rerender(); }
    const up = e.target.closest('[data-unpantry]');
    if (up) { delete pantry[up.dataset.unpantry]; save(); return rerender(); }
    const pr = e.target.closest('[data-prod]');
    if (pr) return openProduct(pr.dataset.prod);
    const d = e.target.closest('[data-delextra]');
    if (d) { list.extra = extra.filter((x) => x.id !== d.dataset.delextra); save(); return rerender(); }
    if (e.target.closest('[data-uncheck]')) {
      list.checked = {};
      extra.forEach((x) => { x.done = false; });
      save();
      return rerender();
    }
    if (e.target.closest('[data-unhide]')) { list.hidden = {}; save(); return rerender(); }
    if (e.target.closest('[data-finish]')) return openFinish(entries, storeOrder);
    if (e.target.closest('[data-share]')) {
      const lines = [];
      for (const g of [...storeOrder, '']) {
        const xs = entries.filter((x) => !x.done && x.store === g);
        if (!xs.length) continue;
        lines.push(`${g || (storeOrder.length ? 'Sin súper' : 'Lista')}:`, ...xs.map((x) => `- ${x.name}${x.isExtra ? ' (extra)' : ''}`), '');
      }
      shareText(`Lista de la compra (${rangeLabel(monday, addDays(monday, 6))})`, lines.join('\n').trim());
    }
  });
}

function openProduct(name) {
  const m = money();
  const k = productKey(name);
  const known = m.prices?.[k]?.stores || {};
  const sel = { store: m.where?.[k] || '' };
  const names = (m.stores || []).map((s) => s.name);
  const { node, close } = sheet(`
    <h2>${esc(name)}</h2>
    <div class="row-label">Dónde lo compras</div>
    ${names.length ? `<div class="chips" data-group="store">${names.map((n) => `<button type="button" class="chip ${n === sel.store ? 'on' : ''}" data-v="${esc(n)}">${esc(n)}${m.stores.find((s) => s.name === n)?.note ? ` <small>${esc(m.stores.find((s) => s.name === n).note)}</small>` : ''}</button>`).join('')}</div>` : ''}
    <input class="field" data-store value="${esc(names.includes(sel.store) ? '' : sel.store)}" placeholder="${names.length ? 'Otro súper' : 'Súper'}">
    <label class="stack">Precio en ese súper (${symbol()}) <small>(si lo sabes)</small><input type="text" inputmode="decimal" class="field" data-price value="${sel.store && known[sel.store] ? known[sel.store].price : ''}"></label>
    ${Object.keys(known).length ? `<div class="row-label">Precios que conoces</div>${Object.entries(known).sort((a, b) => a[1].price - b[1].price).map(([st, v]) => `<div class="tx"><span class="tx-main"><b>${esc(st)}</b><small>${esc(v.date || '')}</small></span><span class="tx-amount">${fmtMoney(v.price, { alt: false, dec: 2 })}</span></div>`).join('')}` : ''}
    <div class="actions" style="margin-top:12px"><button type="button" class="btn" data-save>Guardar</button></div>`);
  node.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-group] .chip');
    if (chip) {
      chip.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === chip));
      sel.store = chip.dataset.v;
      node.querySelector('[data-store]').value = '';
      node.querySelector('[data-price]').value = known[sel.store]?.price ?? '';
      return;
    }
    if (!e.target.closest('[data-save]')) return;
    const typed = node.querySelector('[data-store]').value.trim();
    if (typed) sel.store = typed;
    m.where ||= {};
    if (sel.store) m.where[k] = sel.store; else delete m.where[k];
    const price = parseAmount(node.querySelector('[data-price]').value);
    if (sel.store && price > 0) rememberPrice(name, sel.store, price);
    save(); close(); rerender();
  });
}

function openFinish(entries, storeOrder) {
  const m = money();
  const used = storeOrder.length ? storeOrder : [''];
  const estFor = (st) => entries.filter((x) => x.store === st && x.price != null).reduce((a, x) => a + x.price, 0);
  const superCat = m.categories.find((c) => c.id === 'super') ? 'super' : m.categories[0]?.id;
  const { node, close } = sheet(`
    <h2>Compra hecha</h2>
    <p class="muted small">Pon lo que has pagado en cada súper y lo apunto en ${esc(m.categories.find((c) => c.id === superCat)?.name || 'el súper')}. Si tienes el ticket, mejor hazle una foto: así guardo también los precios.</p>
    ${used.map((st, i) => `
      <div class="inline-field"><label>${esc(st || 'Total')}</label><input type="text" inputmode="decimal" class="field num wide" data-paid="${i}" placeholder="${estFor(st) ? String(Math.round(estFor(st))) : '0'}"></div>`).join('')}
    <label class="btn ghost block">Foto del ticket<input type="file" accept="image/*" hidden data-receipt></label>
    <div class="actions" style="margin-top:12px"><button type="button" class="btn" data-save>Apuntar</button></div>`);
  node.addEventListener('change', (e) => {
    const rc = e.target.closest('[data-receipt]');
    if (rc?.files?.[0]) { const f = rc.files[0]; close(); openReceipt(f); }
  });
  node.addEventListener('click', (e) => {
    if (!e.target.closest('[data-save]')) return;
    let n = 0;
    used.forEach((st, i) => {
      const a = parseAmount(node.querySelector(`[data-paid="${i}"]`).value);
      if (!(a > 0)) return;
      const cat = m.stores?.find((s) => s.name === st)?.cat || superCat;
      m.tx.push({ id: uid(), date: today(), amount: a, type: 'gasto', cat, note: st || 'Compra', store: st || undefined, source: 'compra' });
      n++;
    });
    if (!n) return toast('Escribe lo que has pagado');
    save(); close(); toast('Apuntado en tus gastos'); rerender();
  });
}

const parseAmount = (v) => {
  const n = Number(String(v).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};

// Precios: dónde gastas más y qué súper sale más barato para cada producto.
export function renderPrices(view) {
  const m = money();
  const since = addDays(today(), -90);
  const tickets = m.tx.filter((t) => t.type === 'gasto' && t.store && !t.business && t.date >= since);
  const byStore = {};
  for (const t of tickets) {
    const s = (byStore[t.store] ||= { name: t.store, total: 0, n: 0 });
    s.total += t.amount;
    s.n++;
  }
  const stores = Object.values(byStore).sort((a, b) => b.total - a.total);
  const max = stores[0]?.total || 1;
  const prods = Object.values(m.prices || {});
  const compare = prods.filter((p) => Object.keys(p.stores).length >= 2).map((p) => {
    const list = Object.entries(p.stores).sort((a, b) => a[1].price - b[1].price);
    return { name: p.name, list, diff: list[list.length - 1][1].price - list[0][1].price };
  }).sort((a, b) => b.diff - a.diff);
  // Qué súper sale más barato más veces.
  const wins = {};
  for (const c of compare) wins[c.list[0][0]] = (wins[c.list[0][0]] || 0) + 1;

  view.innerHTML = `
    <header class="top">
      <span class="icon-btn ghost-btn"></span>
      <div class="top-title"><h1>Precios</h1><p>Últimos 3 meses</p></div>
      <span class="icon-btn ghost-btn"></span>
    </header>
    <nav class="segmented">
      <a href="#/menu">Menú</a>
      <a href="#/compra">Compra</a>
      <a class="on" href="#/precios">Precios</a>
    </nav>

    <section class="card">
      <h2>Dónde gastas</h2>
      ${stores.length ? stores.map((s) => `
        <div class="cat-row">
          <div class="cat-top"><span>${esc(s.name)} <small>${s.n} ${s.n === 1 ? 'compra' : 'compras'} · media ${fmtMoney(s.total / s.n, { alt: false, dec: 0 })}</small></span><span>${fmtMoney(s.total, { alt: false })}</span></div>
          <div class="progress"><i style="width:${Math.round((s.total / max) * 100)}%"></i></div>
        </div>`).join('') : '<p class="muted small">Cuando hagas fotos de tus tickets o cierres la lista de la compra, aquí verás cuánto gastas en cada súper.</p>'}
    </section>

    <section class="card">
      <h2>Qué súper sale más barato</h2>
      ${compare.length ? `
        ${Object.keys(wins).length ? `<p class="small">De los productos que has comprado en más de un sitio, el más barato suele ser ${Object.entries(wins).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<b>${esc(s)}</b> (${n})`).join(', ')}.</p>` : ''}
        ${compare.slice(0, 40).map((c) => `
          <div class="price-row">
            <b>${esc(c.name)}</b>
            <div>${c.list.map(([s, v], i) => `<span class="${i === 0 ? 'cheap' : ''}">${esc(s)} ${fmtMoney(v.price, { alt: false, dec: 2 })}</span>`).join('')}</div>
          </div>`).join('')}`
        : '<p class="muted small">Para comparar necesito el mismo producto en al menos dos súpers. Se va llenando con tus tickets y con los precios que apuntas en la lista. En los tickets cada súper llama a los productos a su manera, así que hará falta un par de meses para que salgan comparaciones.</p>'}
    </section>

    ${prods.length ? `
      <section class="card">
        <h2>Todos los precios</h2>
        ${prods.sort((a, b) => a.name.localeCompare(b.name, 'es')).slice(0, 200).map((p) => `
          <div class="price-row"><b>${esc(p.name)}</b><div>${Object.entries(p.stores).map(([s, v]) => `<span>${esc(s)} ${fmtMoney(v.price, { alt: false, dec: 2 })}</span>`).join('')}</div></div>`).join('')}
      </section>` : ''}
  `;
}
