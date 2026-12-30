import { save, uid } from '../store.js';
import { today, MONTHS } from '../dates.js';
import { esc, sheet, toast, rerender } from '../ui.js';
import { money, fmtMoney, monthSummary, goalPlan, symbol, CURRENCIES, categorize, learnRule, looksLikeTransfer, merchantKey } from '../money.js';
import { readStatement } from '../statement.js';

const TABS = [
  { id: 'resumen', name: 'Resumen' },
  { id: 'movimientos', name: 'Movimientos' },
  { id: 'ahorro', name: 'Ahorro' },
];

const monthName = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1].replace(/^./, (c) => c.toUpperCase())} ${y}`;
};
const shiftMonth = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const parseAmount = (v) => {
  const n = Number(String(v).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};

export function renderMoney(view, params) {
  const m = money();
  const month = params.get('m') || today().slice(0, 7);
  const tab = TABS.find((t) => t.id === params.get('t'))?.id || 'resumen';
  const s = monthSummary(month);
  const catName = (id) => m.categories.find((c) => c.id === id)?.name || 'Otros';
  const link = (o) => `#/dinero?${new URLSearchParams({ m: month, t: tab, ...o })}`;

  let body = '';
  if (tab === 'resumen') {
    const income = s.income || Number(m.income) || 0;
    const free = income - s.spent - s.saved;
    const pendingFixed = m.fixed.length && !m.fixedAdded[month];
    body = `
      <section class="card">
        <div class="money-hero">
          <small>Te queda este mes</small>
          <b class="${free < 0 ? 'neg' : ''}">${income ? fmtMoney(free) : '—'}</b>
        </div>
        <div class="stats money-stats">
          <div><b>${fmtMoney(income, { alt: false })}</b><small>${s.income ? 'ingresos' : m.income ? 'ingresos previstos' : 'ingresos'}</small></div>
          <div><b>${fmtMoney(s.spent, { alt: false })}</b><small>gastado</small></div>
          <div><b>${fmtMoney(s.saved, { alt: false })}</b><small>ahorrado</small></div>
        </div>
        ${income ? `<p class="muted small">Ahorras el ${Math.round((s.saved / income) * 100)}% de tus ingresos este mes.</p>` : `<p class="muted small">Apunta tu sueldo como ingreso, o pon tus ingresos previstos en el presupuesto.</p>`}
        ${pendingFixed ? `<button type="button" class="btn small block" data-addfixed>Apuntar los gastos fijos de este mes (${m.fixed.length})</button>` : ''}
      </section>

      <section class="card">
        <div class="card-head"><h2>Presupuesto</h2><button type="button" class="link" data-budget>Editar ›</button></div>
        ${s.budget ? `
          <div class="budget-total">
            <div class="progress ${s.spent > s.budget ? 'over' : ''}"><i style="width:${Math.min(100, Math.round((s.spent / s.budget) * 100))}%"></i></div>
            <p class="muted small">${fmtMoney(s.spent, { alt: false })} de ${fmtMoney(s.budget, { alt: false })}${s.spent > s.budget ? ` · te has pasado ${fmtMoney(s.spent - s.budget, { alt: false })}` : ` · quedan ${fmtMoney(s.budget - s.spent, { alt: false })}`}</p>
          </div>` : '<p class="muted small">Pon un límite a cada categoría para ver cómo vas durante el mes.</p>'}
        ${s.byCat.filter((c) => c.budget || c.spent).sort((a, b) => b.spent - a.spent).map((c) => {
          const pct = c.budget ? Math.round((c.spent / c.budget) * 100) : null;
          const share = s.spent ? Math.round((c.spent / s.spent) * 100) : 0;
          return `
          <div class="cat-row">
            <div class="cat-top"><span>${esc(c.name)}${c.spent ? ` <small>${share}% del gasto</small>` : ''}</span><span class="${pct > 100 ? 'neg' : ''}">${fmtMoney(c.spent, { alt: false })}${c.budget ? ` <small>/ ${fmtMoney(Number(c.budget), { alt: false })}</small>` : ''}</span></div>
            ${c.budget ? `<div class="progress ${pct > 100 ? 'over' : pct >= 85 ? 'near' : ''}"><i style="width:${Math.min(100, pct)}%"></i></div>` : ''}
          </div>`;
        }).join('')}
      </section>

      <section class="card">
        <div class="card-head"><h2>Gastos fijos</h2><button type="button" class="link" data-fixed>Editar ›</button></div>
        ${m.fixed.length ? m.fixed.map((f) => `<div class="tx"><span class="tx-main"><b>${esc(f.name)}</b><small>${catName(f.cat)}${f.day ? ` · día ${f.day}` : ''}</small></span><span class="tx-amount">${fmtMoney(Number(f.amount) || 0, { alt: false })}</span></div>`).join('')
          + `<p class="muted small fixed-total">Total al mes: ${fmtMoney(m.fixed.reduce((a, f) => a + (Number(f.amount) || 0), 0))}</p>`
          : '<p class="muted small">Alquiler, gimnasio, suscripciones… Apúntalos una vez y cada mes los añades con un toque.</p>'}
      </section>`;
  }

  if (tab === 'movimientos') {
    const list = [...s.tx].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const byDay = {};
    for (const t of list) (byDay[t.date] ||= []).push(t);
    body = `
      <section class="card">
        ${list.length ? Object.entries(byDay).map(([d, txs]) => `
          <div class="row-label">${Number(d.slice(8))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}</div>
          ${txs.map((t) => `
            <button type="button" class="tx" data-tx="${esc(t.id)}">
              <span class="tx-main"><b>${esc(t.note || (t.type === 'ingreso' ? 'Ingreso' : t.type === 'ahorro' ? 'Ahorro' : catName(t.cat)))}</b><small>${t.type === 'ingreso' ? 'Ingreso' : t.type === 'ahorro' ? 'Ahorro' : t.note ? catName(t.cat) : 'Gasto'}</small></span>
              <span class="tx-amount ${t.type}">${t.type === 'gasto' ? '−' : '+'}${fmtMoney(t.amount, { alt: false })}</span>
            </button>`).join('')}`).join('')
        : '<p class="muted small">Nada apuntado este mes.</p>'}
      </section>`;
  }

  if (tab === 'ahorro') {
    body = `
      ${m.goals.length ? m.goals.map((g) => {
        const p = goalPlan(g);
        return `
        <section class="card goal-card">
          <div class="card-head"><h2>${esc(g.name)}</h2><button type="button" class="link" data-editgoal="${esc(g.id)}">Editar</button></div>
          <div class="money-hero small"><b>${fmtMoney(p.saved)}</b><small>de ${fmtMoney(Number(g.target) || 0, { alt: false })}</small></div>
          <div class="progress"><i style="width:${p.pct}%"></i></div>
          <p class="muted small goal-meta">${p.left <= 0 ? 'Meta conseguida. ¡Enhorabuena!' : p.perMonth != null ? `Te faltan ${fmtMoney(p.left, { alt: false })}. Para llegar en ${p.months === 1 ? 'este mes' : `${p.months} meses`}, aparta ${fmtMoney(p.perMonth, { alt: false, dec: 0 })} al mes.` : `Te faltan ${fmtMoney(p.left, { alt: false })}.`}</p>
          <div class="actions tight">
            <button type="button" class="btn small" data-contrib="${esc(g.id)}">+ Aportar</button>
            <button type="button" class="btn small ghost" data-withdraw="${esc(g.id)}">Sacar</button>
          </div>
        </section>`;
      }).join('') : `
        <section class="card">
          <h2>Planes de ahorro</h2>
          <p class="muted small">Crea una meta (colchón de emergencia, un viaje, la entrada de un piso…), ponle una cantidad y una fecha, y te digo cuánto apartar cada mes.</p>
        </section>`}
      <button type="button" class="btn ghost block" data-newgoal>+ Nueva meta de ahorro</button>`;
  }

  view.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="${link({ m: shiftMonth(month, -1) })}" aria-label="Mes anterior">‹</a>
      <div class="top-title"><h1>Dinero</h1><p>${monthName(month)}</p></div>
      <a class="icon-btn" href="${link({ m: shiftMonth(month, 1) })}" aria-label="Mes siguiente">›</a>
    </header>
    <nav class="segmented">${TABS.map((t) => `<a class="${t.id === tab ? 'on' : ''}" href="#/dinero?m=${month}&t=${t.id}">${t.name}</a>`).join('')}</nav>
    <div class="actions money-add">
      <button type="button" class="btn" data-new="gasto">+ Gasto</button>
      <button type="button" class="btn ghost" data-new="ingreso">+ Ingreso</button>
    </div>
    <label class="btn ghost block upload-statement">Subir extracto del banco (PDF o CSV)<input type="file" accept=".pdf,.csv,.txt,application/pdf,text/csv" hidden data-statement></label>
    ${body}
    <button type="button" class="link-row link money-settings" data-currency>Moneda: ${m.currency}${m.alt ? ` · equivalente en ${m.alt}` : ''} ›</button>
  `;

  view.addEventListener('click', (e) => {
    const t = e.target;
    const nw = t.closest('[data-new]');
    if (nw) return openTx(null, nw.dataset.new, month);
    const up = t.closest('[data-statement]');
    if (up) return;
    const tx = t.closest('[data-tx]');
    if (tx) return openTx(m.tx.find((x) => x.id === tx.dataset.tx), null, month);
    if (t.closest('[data-budget]')) return openBudget();
    if (t.closest('[data-fixed]')) return openFixed();
    if (t.closest('[data-currency]')) return openCurrency();
    if (t.closest('[data-newgoal]')) return openGoal(null);
    const eg = t.closest('[data-editgoal]');
    if (eg) return openGoal(m.goals.find((g) => g.id === eg.dataset.editgoal));
    const c = t.closest('[data-contrib]') || t.closest('[data-withdraw]');
    if (c) return openContrib(c.dataset.contrib || c.dataset.withdraw, !!c.dataset.withdraw, month);
    if (t.closest('[data-addfixed]')) {
      const dayMax = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
      for (const f of m.fixed) {
        if (!Number(f.amount)) continue;
        const day = String(Math.min(dayMax, Number(f.day) || 1)).padStart(2, '0');
        m.tx.push({ id: uid(), date: `${month}-${day}`, amount: Number(f.amount), type: 'gasto', cat: f.cat, note: f.name });
      }
      m.fixedAdded[month] = true;
      save();
      toast('Gastos fijos apuntados');
      rerender();
    }
  });

  view.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-statement]');
    if (!input?.files?.[0]) return;
    const file = input.files[0];
    input.value = '';
    toast('Leyendo el extracto…');
    try {
      const rows = await readStatement(file);
      if (!rows.length) return alert('No he encontrado movimientos en este archivo. Si es un PDF, prueba a descargarlo en CSV desde el banco.');
      openImport(rows);
    } catch (err) {
      alert('No he podido leer el extracto: ' + err.message);
    }
  });
}

function openImport(rows) {
  const m = money();
  const seen = new Set(m.tx.map((t) => `${t.date}|${t.amount}|${(t.note || '').toLowerCase()}`));
  const items = rows.map((r, i) => {
    const type = r.amount < 0 ? 'gasto' : 'ingreso';
    const amount = Math.abs(r.amount);
    const dup = seen.has(`${r.date}|${amount}|${r.text.toLowerCase()}`);
    const transfer = looksLikeTransfer(r.text);
    return { i, ...r, type, amount, cat: type === 'gasto' ? categorize(r.text) : null, on: !dup && !transfer, dup, transfer };
  });
  const months = [...new Set(items.map((x) => x.date.slice(0, 7)))].sort();
  const total = (type) => items.filter((x) => x.on && x.type === type).reduce((a, x) => a + x.amount, 0);
  const catOpts = (sel) => m.categories.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  const { node, close } = sheet(`
    <h2>Revisa el extracto</h2>
    <p class="muted small">${items.length} movimientos${months.length ? `, de ${monthName(months[0])}${months.length > 1 ? ` a ${monthName(months[months.length - 1])}` : ''}` : ''}. Quita los que no quieras (por ejemplo, traspasos entre tus cuentas) y corrige la categoría si hace falta: la recordaré para la próxima vez.</p>
    <p class="import-totals" data-totals></p>
    <div class="import-list">
      ${items.map((x) => `
        <div class="import-row ${x.on ? '' : 'off'}" data-row="${x.i}">
          <label class="check"><input type="checkbox" data-on="${x.i}" ${x.on ? 'checked' : ''}><span class="box"></span></label>
          <div class="import-main">
            <b>${esc(x.text)}</b>
            <small>${Number(x.date.slice(8))}/${Number(x.date.slice(5, 7))}${x.dup ? ' · ya estaba apuntado' : x.transfer ? ' · parece un traspaso' : ''}</small>
            ${x.type === 'gasto' ? `<select class="field" data-cat="${x.i}">${catOpts(x.cat)}</select>` : '<small class="income-tag">Ingreso</small>'}
          </div>
          <span class="tx-amount ${x.type}">${x.type === 'gasto' ? '−' : '+'}${fmtMoney(x.amount, { alt: false })}</span>
        </div>`).join('')}
    </div>
    <div class="actions" style="margin-top:16px">
      <button type="button" class="btn ghost" data-cancel>Cancelar</button>
      <button type="button" class="btn" data-import>Importar</button>
    </div>`);

  const refresh = () => {
    const n = items.filter((x) => x.on).length;
    node.querySelector('[data-totals]').innerHTML = `${n} seleccionados · gastos ${fmtMoney(total('gasto'), { alt: false })} · ingresos ${fmtMoney(total('ingreso'), { alt: false })}`;
    node.querySelector('[data-import]').textContent = `Importar ${n}`;
  };
  refresh();

  node.addEventListener('change', (e) => {
    const on = e.target.closest('[data-on]');
    if (on) {
      const x = items[Number(on.dataset.on)];
      x.on = on.checked;
      on.closest('.import-row').classList.toggle('off', !x.on);
      return refresh();
    }
    const c = e.target.closest('[data-cat]');
    if (c) {
      const x = items[Number(c.dataset.cat)];
      x.cat = c.value;
      x.changed = true;
      // Mismo comercio en el resto del extracto: misma categoría.
      items.forEach((y) => {
        if (y !== x && y.type === 'gasto' && !y.changed && merchantKey(y.text) === merchantKey(x.text)) {
          y.cat = x.cat;
          const sel = node.querySelector(`[data-cat="${y.i}"]`);
          if (sel) sel.value = x.cat;
        }
      });
    }
  });

  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-cancel]')) return close();
    if (!e.target.closest('[data-import]')) return;
    const chosen = items.filter((x) => x.on);
    for (const x of items.filter((y) => y.changed)) learnRule(x.text, x.cat);
    for (const x of chosen) {
      m.tx.push({ id: uid(), date: x.date, amount: x.amount, type: x.type, cat: x.cat, note: x.text, source: 'banco' });
    }
    save();
    close();
    toast(`${chosen.length} movimientos importados`);
    const last = months[months.length - 1];
    if (last) location.hash = `#/dinero?m=${last}&t=resumen`;
    rerender();
  });
}

function chipsHtml(group, options, current) {
  return `<div class="chips" data-group="${group}">${options.map((o) => `<button type="button" class="chip ${o.value === current ? 'on' : ''}" data-v="${esc(o.value)}">${esc(o.label)}</button>`).join('')}</div>`;
}

function wireChips(node, obj) {
  node.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-group] .chip');
    if (!chip) return;
    const g = chip.parentElement;
    g.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === chip));
    obj[g.dataset.group] = chip.dataset.v;
  });
}

function openTx(existing, type, month) {
  const m = money();
  const defDate = today().startsWith(month) ? today() : `${month}-01`;
  const tx = existing ? { ...existing } : { id: uid(), date: defDate, amount: null, type, cat: type === 'gasto' ? 'super' : null, note: '' };
  if (tx.type === 'ahorro') return openContrib(tx.goal, tx.amount < 0, month, existing);
  const { node, close } = sheet(`
    <h2>${existing ? 'Editar' : tx.type === 'gasto' ? 'Nuevo gasto' : 'Nuevo ingreso'}</h2>
    <div class="amount-field"><input type="text" inputmode="decimal" class="field" data-f="amount" value="${tx.amount ?? ''}" placeholder="0"><span>${symbol()}</span></div>
    ${tx.type === 'gasto' ? `<div class="row-label">Categoría</div>${chipsHtml('cat', m.categories.map((c) => ({ value: c.id, label: c.name })), tx.cat)}` : ''}
    <label class="stack">Concepto <small>(opcional)</small><input class="field" data-f="note" value="${esc(tx.note)}" placeholder="${tx.type === 'gasto' ? 'Mercadona, cena con Mira…' : 'Nómina, devolución…'}"></label>
    <label class="stack">Día<input type="date" class="field" data-f="date" value="${tx.date}"></label>
    <div class="actions">
      ${existing ? '<button type="button" class="btn ghost" data-del>Borrar</button>' : ''}
      <button type="button" class="btn" data-save>Guardar</button>
    </div>`);
  wireChips(node, tx);
  setTimeout(() => !existing && node.querySelector('[data-f="amount"]').focus(), 250);
  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-save]')) {
      const amount = parseAmount(node.querySelector('[data-f="amount"]').value);
      if (!(amount > 0)) return toast('Escribe la cantidad');
      tx.amount = amount;
      tx.note = node.querySelector('[data-f="note"]').value.trim();
      tx.date = node.querySelector('[data-f="date"]').value || defDate;
      const i = m.tx.findIndex((x) => x.id === tx.id);
      if (i >= 0) m.tx[i] = tx; else m.tx.push(tx);
      save();
      close();
      toast('Guardado');
      rerender();
    }
    if (e.target.closest('[data-del]')) {
      if (!confirm('¿Borrar este movimiento?')) return;
      m.tx = m.tx.filter((x) => x.id !== tx.id);
      save();
      close();
      rerender();
    }
  });
}

function openBudget() {
  const m = money();
  const { node, close } = sheet(`
    <h2>Presupuesto mensual</h2>
    <div class="inline-field"><label>Ingresos previstos al mes</label><input type="text" inputmode="decimal" class="field num wide" data-income value="${m.income ?? ''}" placeholder="0"></div>
    <div class="row-label">Límite por categoría</div>
    <div data-cats>${m.categories.map((c, i) => `
      <div class="budget-row">
        <input class="field" data-cname="${i}" value="${esc(c.name)}">
        <input type="text" inputmode="decimal" class="field num" data-cbudget="${i}" value="${c.budget ?? ''}" placeholder="—">
        <button type="button" class="icon-btn small" data-cdel="${i}" aria-label="Quitar">×</button>
        ${c.note ? `<small class="cat-note">${esc(c.note)}</small>` : ''}
      </div>`).join('')}</div>
    <button type="button" class="btn small ghost" data-cadd>+ Añadir categoría</button>
    <div class="actions" style="margin-top:16px"><button type="button" class="btn" data-save>Guardar</button></div>`);
  const read = () => {
    node.querySelectorAll('[data-cname]').forEach((inp) => { m.categories[Number(inp.dataset.cname)].name = inp.value.trim() || 'Sin nombre'; });
    node.querySelectorAll('[data-cbudget]').forEach((inp) => {
      const v = parseAmount(inp.value);
      m.categories[Number(inp.dataset.cbudget)].budget = inp.value.trim() && v > 0 ? v : null;
    });
    const inc = parseAmount(node.querySelector('[data-income]').value);
    m.income = inc > 0 ? inc : null;
  };
  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-cadd]')) {
      read();
      m.categories.push({ id: uid(), name: 'Nueva categoría', budget: null });
      save();
      close();
      openBudget();
      return;
    }
    const d = e.target.closest('[data-cdel]');
    if (d) {
      const c = m.categories[Number(d.dataset.cdel)];
      if (m.tx.some((t) => t.cat === c.id)) return toast('Tiene gastos apuntados; cámbiale el nombre en vez de borrarla');
      read();
      m.categories.splice(Number(d.dataset.cdel), 1);
      save();
      close();
      openBudget();
      return;
    }
    if (e.target.closest('[data-save]')) {
      read();
      save();
      close();
      rerender();
    }
  });
}

function openFixed() {
  const m = money();
  const { node, close } = sheet(`
    <h2>Gastos fijos</h2>
    <p class="muted small">Lo que pagas todos los meses. Cada mes te aparecerá un botón para apuntarlos de golpe.</p>
    ${m.fixed.map((f, i) => `
      <div class="fixed-row">
        <input class="field" data-fname="${i}" value="${esc(f.name)}" placeholder="Alquiler, Spotify…">
        <input type="text" inputmode="decimal" class="field num" data-famount="${i}" value="${f.amount ?? ''}" placeholder="0">
        <select class="field" data-fcat="${i}">${m.categories.map((c) => `<option value="${c.id}" ${c.id === f.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        <input type="number" inputmode="numeric" min="1" max="31" class="field num" data-fday="${i}" value="${f.day ?? ''}" placeholder="Día">
        <button type="button" class="icon-btn small" data-fdel="${i}" aria-label="Quitar">×</button>
      </div>`).join('')}
    <button type="button" class="btn small ghost" data-fadd>+ Añadir gasto fijo</button>
    <div class="actions" style="margin-top:16px"><button type="button" class="btn" data-save>Guardar</button></div>`);
  const read = () => {
    m.fixed.forEach((f, i) => {
      f.name = node.querySelector(`[data-fname="${i}"]`).value.trim();
      const a = parseAmount(node.querySelector(`[data-famount="${i}"]`).value);
      f.amount = a > 0 ? a : null;
      f.cat = node.querySelector(`[data-fcat="${i}"]`).value;
      const d = Number(node.querySelector(`[data-fday="${i}"]`).value);
      f.day = d >= 1 && d <= 31 ? d : null;
    });
  };
  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-fadd]')) {
      read();
      m.fixed.push({ id: uid(), name: '', amount: null, cat: 'casa', day: 1 });
      save(); close(); openFixed();
      return;
    }
    const d = e.target.closest('[data-fdel]');
    if (d) {
      read();
      m.fixed.splice(Number(d.dataset.fdel), 1);
      save(); close(); openFixed();
      return;
    }
    if (e.target.closest('[data-save]')) {
      read();
      m.fixed = m.fixed.filter((f) => f.name || f.amount);
      save(); close(); rerender();
    }
  });
}

function openCurrency() {
  const m = money();
  const opts = CURRENCIES.map((c) => ({ value: c.id, label: `${c.name} (${c.symbol})` }));
  const sel = { currency: m.currency, alt: m.alt || '' };
  const { node, close } = sheet(`
    <h2>Moneda</h2>
    <div class="row-label">En qué moneda apuntas</div>
    ${chipsHtml('currency', opts, sel.currency)}
    <div class="row-label">Ver también el equivalente en</div>
    ${chipsHtml('alt', [{ value: '', label: 'Nada' }, ...opts], sel.alt)}
    <div class="inline-field"><label>1 de tu moneda equivale a</label><input type="text" inputmode="decimal" class="field num wide" data-rate value="${m.altRate ?? ''}" placeholder="0,92"></div>
    <p class="muted small">Pon el cambio a mano (por ejemplo, 1 dólar son unos 0,92 €). No se actualiza solo.</p>
    <div class="actions" style="margin-top:16px"><button type="button" class="btn" data-save>Guardar</button></div>`);
  wireChips(node, sel);
  node.addEventListener('click', (e) => {
    if (!e.target.closest('[data-save]')) return;
    m.currency = sel.currency;
    m.alt = sel.alt;
    const r = parseAmount(node.querySelector('[data-rate]').value);
    m.altRate = r > 0 ? r : null;
    save(); close(); rerender();
  });
}

function openGoal(existing) {
  const m = money();
  const g = existing ? { ...existing } : { id: uid(), name: '', target: null, deadline: '', initial: null };
  const { node, close } = sheet(`
    <h2>${existing ? 'Editar meta' : 'Nueva meta de ahorro'}</h2>
    <label class="stack">Para qué<input class="field" data-f="name" value="${esc(g.name)}" placeholder="Colchón de emergencia, viaje a Japón…"></label>
    <div class="range">
      <label>Cantidad objetivo (${symbol()})<input type="text" inputmode="decimal" class="field" data-f="target" value="${g.target ?? ''}" placeholder="3000"></label>
      <label>Para cuándo<input type="month" class="field" data-f="deadline" value="${esc(g.deadline || '')}"></label>
    </div>
    <label class="stack">Lo que ya tienes ahorrado para esto (${symbol()})<input type="text" inputmode="decimal" class="field" data-f="initial" value="${g.initial ?? ''}" placeholder="0"></label>
    <div class="actions">
      ${existing ? '<button type="button" class="btn ghost" data-del>Borrar</button>' : ''}
      <button type="button" class="btn" data-save>Guardar</button>
    </div>`);
  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-save]')) {
      g.name = node.querySelector('[data-f="name"]').value.trim();
      g.target = parseAmount(node.querySelector('[data-f="target"]').value) || null;
      g.deadline = node.querySelector('[data-f="deadline"]').value;
      g.initial = parseAmount(node.querySelector('[data-f="initial"]').value) || null;
      if (!g.name) return toast('Ponle un nombre');
      if (!g.target) return toast('Pon la cantidad objetivo');
      const i = m.goals.findIndex((x) => x.id === g.id);
      if (i >= 0) m.goals[i] = g; else m.goals.push(g);
      save(); close(); rerender();
    }
    if (e.target.closest('[data-del]')) {
      if (!confirm('¿Borrar esta meta? Las aportaciones se quedan en tus movimientos.')) return;
      m.goals = m.goals.filter((x) => x.id !== g.id);
      save(); close(); rerender();
    }
  });
}

function openContrib(goalId, withdraw, month, existing = null) {
  const m = money();
  const g = m.goals.find((x) => x.id === goalId);
  const defDate = today().startsWith(month) ? today() : `${month}-01`;
  const { node, close } = sheet(`
    <h2>${withdraw ? 'Sacar de' : 'Aportar a'} ${esc(g?.name || 'la meta')}</h2>
    <div class="amount-field"><input type="text" inputmode="decimal" class="field" data-amount value="${existing ? Math.abs(existing.amount) : ''}" placeholder="0"><span>${symbol()}</span></div>
    <label class="stack">Día<input type="date" class="field" data-date value="${existing?.date || defDate}"></label>
    <div class="actions">
      ${existing ? '<button type="button" class="btn ghost" data-del>Borrar</button>' : ''}
      <button type="button" class="btn" data-save>Guardar</button>
    </div>`);
  setTimeout(() => !existing && node.querySelector('[data-amount]').focus(), 250);
  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-save]')) {
      const a = parseAmount(node.querySelector('[data-amount]').value);
      if (!(a > 0)) return toast('Escribe la cantidad');
      const tx = existing ? { ...existing } : { id: uid(), type: 'ahorro', goal: goalId, cat: null, note: '' };
      tx.amount = withdraw ? -a : a;
      tx.date = node.querySelector('[data-date]').value || defDate;
      tx.note = `${withdraw ? 'Sacado de' : 'Aportado a'} ${g?.name || 'ahorro'}`;
      const i = m.tx.findIndex((x) => x.id === tx.id);
      if (i >= 0) m.tx[i] = tx; else m.tx.push(tx);
      save(); close(); toast('Guardado'); rerender();
    }
    if (e.target.closest('[data-del]')) {
      m.tx = m.tx.filter((x) => x.id !== existing.id);
      save(); close(); rerender();
    }
  });
}
