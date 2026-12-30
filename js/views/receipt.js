// Foto del ticket → gasto apuntado, con la foto guardada y los precios recordados por tienda.
import { save, uid } from '../store.js';
import { today } from '../dates.js';
import { esc, sheet, toast, rerender } from '../ui.js';
import { money, symbol, fmtMoney } from '../money.js';
import { compress, putPhoto } from '../photos.js';
import { ocrReceipt, parseReceipt } from '../receipt.js';

const parseAmount = (v) => {
  const n = Number(String(v).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};
export const productKey = (name) => String(name).toLowerCase()
  .replace(/æ/g, 'ae').replace(/[øœ]/g, 'o').replace(/å/g, 'aa')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Guarda el último precio de cada producto en cada tienda.
export function rememberPrice(name, store, price, date = today()) {
  if (!name || !store || !(price > 0)) return;
  const m = money();
  m.prices ||= {};
  const k = productKey(name);
  if (!k) return;
  const p = (m.prices[k] ||= { name, stores: {} });
  p.stores[store] = { price, date };
}

export function openReceipt(file, { business = false } = {}) {
  const m = money();
  const preview = URL.createObjectURL(file);
  const data = { store: '', date: today(), total: null, items: [], cat: null, business };
  const { node, close } = sheet(`
    <h2>Ticket</h2>
    <div class="receipt-top">
      <img class="receipt-thumb" src="${preview}" alt="Foto del ticket">
      <div class="receipt-status" data-status><b>Leyendo el ticket…</b><small>Se lee en tu móvil, la foto no sale de aquí.</small><div class="progress"><i data-prog style="width:5%"></i></div></div>
    </div>
    <div data-form hidden></div>`);

  let photoId = null;
  const photoReady = compress(file, 1600, 0.75).then(async (blob) => {
    photoId = `ticket-${uid()}`;
    await putPhoto(photoId, blob);
  }).catch(() => { photoId = null; });

  const storeOpts = () => (m.stores || []).map((s) => s.name);
  const catOf = (store) => m.stores?.find((s) => s.name === store)?.cat || (m.categories.some((c) => c.id === 'super') ? 'super' : m.categories[0]?.id);

  const renderForm = (note) => {
    const form = node.querySelector('[data-form]');
    form.hidden = false;
    data.cat ||= catOf(data.store);
    const names = storeOpts();
    form.innerHTML = `
      ${note ? `<p class="muted small">${note}</p>` : ''}
      <div class="row-label">Tienda</div>
      <div class="chips" data-group="store">${names.map((n) => `<button type="button" class="chip ${n === data.store ? 'on' : ''}" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <input class="field" data-f="store" value="${esc(names.includes(data.store) ? '' : data.store)}" placeholder="${names.length ? 'Otra tienda' : 'Tienda'}">
      <div class="range">
        <label>Total (${symbol()})<input type="text" inputmode="decimal" class="field" data-f="total" value="${data.total ?? ''}"></label>
        <label>Día<input type="date" class="field" data-f="date" value="${data.date}"></label>
      </div>
      <div class="row-label">Categoría</div>
      <div class="chips" data-group="cat">${m.categories.map((c) => `<button type="button" class="chip ${c.id === data.cat ? 'on' : ''}" data-v="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>
      ${m.businessName ? `<label class="check toggle-line"><input type="checkbox" data-f="business" ${data.business ? 'checked' : ''}><span class="box"></span><span>Es de ${esc(m.businessName)}</span></label>` : ''}
      <div class="row-label">Productos <small>· para comparar precios entre súpers</small></div>
      <div class="receipt-items">${data.items.map((it, i) => `
        <div class="receipt-item">
          <input class="field" data-in="${i}" value="${esc(it.name)}">
          <input type="text" inputmode="decimal" class="field num" data-ip="${i}" value="${it.price}">
          <button type="button" class="icon-btn small" data-idel="${i}" aria-label="Quitar">×</button>
        </div>`).join('') || '<p class="muted small">No he sacado productos. Puedes guardarlo solo con el total.</p>'}</div>
      ${data.items.length ? `<p class="muted small" data-sum></p>` : ''}
      <div class="actions" style="margin-top:12px"><button type="button" class="btn ghost" data-cancel>Cancelar</button><button type="button" class="btn" data-save>Guardar gasto</button></div>`;
    sum();
  };

  const readForm = () => {
    const f = (k) => node.querySelector(`[data-f="${k}"]`);
    const typed = f('store').value.trim();
    if (typed) data.store = typed;
    data.total = parseAmount(f('total').value);
    data.date = f('date').value || today();
    if (f('business')) data.business = f('business').checked;
    node.querySelectorAll('[data-in]').forEach((i) => { data.items[Number(i.dataset.in)].name = i.value.trim(); });
    node.querySelectorAll('[data-ip]').forEach((i) => { data.items[Number(i.dataset.ip)].price = parseAmount(i.value); });
  };

  const sum = () => {
    const el = node.querySelector('[data-sum]');
    if (!el) return;
    const s = data.items.reduce((a, it) => a + (Number(it.price) || 0), 0);
    el.textContent = `Suman ${fmtMoney(s, { alt: false })}${data.total && Math.abs(s - data.total) > 1 ? `; el total es ${fmtMoney(data.total, { alt: false })}. Puede faltar o sobrar alguna línea, no pasa nada.` : '.'}`;
  };

  node.addEventListener('input', (e) => { if (e.target.closest('[data-ip],[data-f="total"]')) { readForm(); sum(); } });

  node.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-group] .chip');
    if (chip) {
      const g = chip.parentElement.dataset.group;
      chip.parentElement.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === chip));
      if (g === 'store') {
        data.store = chip.dataset.v;
        node.querySelector('[data-f="store"]').value = '';
        const cat = catOf(data.store);
        if (cat) { data.cat = cat; node.querySelectorAll('[data-group="cat"] .chip').forEach((c) => c.classList.toggle('on', c.dataset.v === cat)); }
      } else data.cat = chip.dataset.v;
      return;
    }
    const d = e.target.closest('[data-idel]');
    if (d) { readForm(); data.items.splice(Number(d.dataset.idel), 1); return renderForm(); }
    if (e.target.closest('[data-cancel]')) { URL.revokeObjectURL(preview); return close(); }
    if (!e.target.closest('[data-save]')) return;
    readForm();
    if (!(data.total > 0)) return toast('Escribe el total');
    await photoReady;
    const items = data.items.filter((it) => it.name && it.price > 0);
    m.tx.push({ id: uid(), date: data.date, amount: data.total, type: 'gasto', cat: data.cat, note: data.store || 'Ticket', store: data.store || undefined, photo: photoId || undefined, business: data.business || undefined, items: items.length ? items : undefined, source: 'ticket' });
    if (data.store && !data.business) for (const it of items) rememberPrice(it.name, data.store, it.price, data.date);
    save();
    URL.revokeObjectURL(preview);
    close();
    toast(`Apuntado: ${fmtMoney(data.total, { alt: false })}${data.store ? ` en ${data.store}` : ''}`);
    rerender();
  });

  ocrReceipt(file, (p) => { const bar = node.querySelector('[data-prog]'); if (bar) bar.style.width = `${Math.max(5, Math.round(p * 100))}%`; })
    .then((text) => {
      const r = parseReceipt(text);
      Object.assign(data, { store: r.store || '', date: r.date && r.date <= today() ? r.date : today(), total: r.total, items: r.items });
      node.querySelector('[data-status]').innerHTML = '<b>Revisa que esté bien</b><small>Corrige lo que haga falta antes de guardar.</small>';
      renderForm();
    })
    .catch((err) => {
      node.querySelector('[data-status]').innerHTML = `<b>No he podido leerlo</b><small>${esc(err.message || '')} Rellena el total a mano.</small>`;
      renderForm();
    });
}
