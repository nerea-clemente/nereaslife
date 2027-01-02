import { save, uid } from '../store.js';
import { today, addDays, diffDays, MONTHS } from '../dates.js';
import { esc, sheet, toast, rerender } from '../ui.js';
import { money, fmtMoney, monthSummary, monthTx, goalPlan, symbol, CURRENCIES, categorize, learnRule, looksLikeTransfer, looksLikeRefund, merchantKey } from '../money.js';
import { finMonthOf, inFinMonth, periodStart, periodEnd, dateInFinMonth } from '../finmonth.js';
import { weekState, taxisIn, rolloverCarry, transfersFor, setTransferDone, plannedBalance, lastRealBalance, flexibleLeftover, klarnaMonths, wishReadyAt, lastBusinessDay, shiftMonth } from '../budget.js';
import { openReceipt } from './receipt.js';
import { vevent, openCalendarFile } from '../ics.js';
import { readStatement } from '../statement.js';
import { photoURL } from '../photos.js';

const TABS = [
  { id: 'semana', name: 'Semana' },
  { id: 'mes', name: 'Mes' },
  { id: 'movimientos', name: 'Movimientos' },
  { id: 'ahorro', name: 'Ahorro' },
];

const monthName = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1].replace(/^./, (c) => c.toUpperCase())} ${y}`;
};
const parseAmount = (v) => {
  const n = Number(String(v).replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};
const dm = (d) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
const WEEKDAY = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const weekday = (d) => WEEKDAY[new Date(`${d}T12:00`).getDay()];
const fm = (n) => fmtMoney(n, { alt: false });

function txRow(t, catName) {
  const m = money();
  const label = t.note || (t.type === 'ingreso' ? 'Ingreso' : t.type === 'ahorro' ? 'Ahorro' : catName(t.cat));
  const sub = [t.type === 'ingreso' ? 'Ingreso' : t.type === 'ahorro' ? 'Ahorro' : catName(t.cat)];
  if (t.photo) sub.push('ticket');
  return `
    <button type="button" class="tx" data-tx="${esc(t.id)}">
      <span class="tx-main"><b>${esc(label)}</b><small>${sub.join(' | ')}</small></span>
      <span class="tx-amount ${t.type}">${t.type === 'gasto' ? '−' : t.amount < 0 ? '−' : '+'}${fm(Math.abs(t.amount))}</span>
    </button>`;
}

// Nombre corto de lo que cuenta para el tope semanal.
function weeklyLabel() {
  const cats = money().categories.filter((c) => c.weekly).map((c) => c.name.toLowerCase());
  return cats.length === 1 ? cats[0] : 'el día a día';
}

export function renderMoney(view, params) {
  const m = money();
  const month = params.get('m') || finMonthOf(today());
  const cur = finMonthOf(today());
  const wk = weekState();
  const tab = TABS.find((t) => t.id === params.get('t'))?.id || (wk ? 'semana' : 'mes');
  const s = monthSummary(month);
  const catName = (id) => m.categories.find((c) => c.id === id)?.name || 'Otros';
  const link = (o) => `#/dinero?${new URLSearchParams({ m: month, t: tab, ...o })}`;

  let body = '';
  if (tab === 'semana') {
    if (!wk) {
      body = `<section class="card"><h2>Tope semanal</h2><p class="muted small">Pon cuánto quieres gastar a la semana.</p><button type="button" class="btn small" data-weekly>Poner tope semanal</button></section>`;
    } else {
      const wtx = m.tx.filter((t) => t.type === 'gasto' && t.date >= wk.start && t.date <= wk.end && m.categories.find((c) => c.id === t.cat)?.weekly)
        .sort((a, b) => b.date.localeCompare(a.date));
      const taxiCat = m.taxiMax ? taxisIn(cur) : null;
      const change = m.reviews[shiftMonth(cur, -1)]?.change;
      body = `
        <section class="card week-hero ${wk.status}">
          <small>Te quedan para ${esc(weeklyLabel())} hasta el cobro</small>
          <b>${fm(wk.periodLeft)}</b>
          <div class="progress"><i style="width:${Math.max(0, Math.min(100, Math.round((wk.periodLeft / Math.max(1, wk.periodBudget)) * 100)))}%"></i></div>
          <p class="small">${wk.status === 'red' ? `Te has pasado ${fm(-wk.periodLeft)} en este tramo.` : `Unas ${fm(wk.perWeek)} a la semana hasta el ${dm(wk.periodEnd)}.${wk.weekOver ? ' Esta semana has gastado más, y no pasa nada: se reparte entre las que quedan.' : ''}`}</p>
          <div class="week-meta">
            <span>Esta semana: ${fm(wk.spent)}</span>
            <span>Tope ${fm(wk.cap)} a la semana</span>
            <span>Tramo ${fm(wk.periodSpent)} de ${fm(wk.periodBudget)}</span>
          </div>
        </section>
        <div class="actions money-add">
          <label class="btn">Foto del ticket<input type="file" accept="image/*" hidden data-receipt></label>
          <button type="button" class="btn ghost" data-new="gasto">+ Gasto</button>
        </div>
        ${change ? `<section class="card soft"><small class="muted">Tu cambio para este mes</small><p>${esc(change)}</p></section>` : ''}
        <section class="card">
          <div class="card-head"><h2>Esta semana</h2>${taxiCat != null ? `<span class="count ${taxiCat > m.taxiMax ? 'neg' : ''}">Taxis del mes: ${taxiCat} de ${m.taxiMax}</span>` : ''}</div>
          ${wtx.length ? wtx.map((t) => txRow(t, catName)).join('') : '<p class="muted small">Aún no has gastado nada esta semana.</p>'}
        </section>
        <section class="card">
          <div class="card-head"><h2>Semanas hasta el cobro</h2><span class="count">Cobras el ${weekday(wk.nextPayday)} ${dm(wk.nextPayday)}</span></div>
          ${wk.blocks.map((b) => `
            <div class="week-row ${b.start === wk.start ? 'on' : ''} ${b.start > today() ? 'future' : ''}">
              <span>${dm(b.start)} – ${dm(b.end)}</span>
              <span class="${b.left < 0 ? 'neg' : ''}">${b.start > today() ? fm(b.budget) : `${b.left < 0 ? '−' : ''}${fm(Math.abs(b.left))} ${b.left < 0 ? 'pasado' : 'quedan'}`}</span>
            </div>`).join('')}
          <button type="button" class="link" data-weekly>Cambiar el tope semanal ›</button>
        </section>`;
    }
  }

  if (tab === 'mes') {
    const income = s.income || Number(m.income) || 0;
    const pendingFixed = m.fixed.length && !m.fixedAdded[month];
    const trs = transfersFor(month);
    const prev1 = shiftMonth(month, -1);
    const prev2 = shiftMonth(month, -2);
    const nordnet = (m.transfers || []).find((t) => t.goal && t.bump && (!t.date) && (!t.start || t.start <= month) && (!t.end || t.end >= month));
    const suggestBump = nordnet && m.since && prev2 >= m.since && flexibleLeftover(prev1) >= 500 && flexibleLeftover(prev2) >= 500 && !m.dismissed?.[`bump-${month}`];
    const rev = m.reviews[month] || {};
    const over = s.byCat.filter((c) => c.budget && c.spent > Number(c.budget) + rolloverCarry(c, month));
    const showReview = month < cur || today() >= addDays(periodEnd(month), -3);
    const groups = [
      { title: 'Needs', note: 'Lo que hace falta', cats: s.byCat.filter((c) => c.kind === 'need') },
      { title: 'Wants', note: 'Lo que te das', cats: s.byCat.filter((c) => c.kind === 'want') },
      { title: 'Margen y otros', cats: s.byCat.filter((c) => c.kind !== 'need' && c.kind !== 'want') },
    ].filter((g) => g.cats.some((c) => c.budget || c.spent));
    // Lo que queda de verdad para el día a día: ingresos y dinero de antes, menos lo que ya
    // ha salido y lo que aún falta por salir (fijos sin apuntar, y ahorro o máster sin pasar).
    // Pasar dinero entre tus cuentas para pagar los fijos no cuenta: los fijos ya se restan.
    const before = Number(m.startBalance?.[month]) || 0;
    const fixedLeft = pendingFixed ? m.fixed.reduce((a, f) => a + (Number(f.amount) || 0), 0) : 0;
    const owed = trs.filter((t) => !t.done && (t.goal || t.cat));
    const trLeft = owed.reduce((a, t) => a + (Number(t.amount) || 0), 0);
    const free = income + before - s.spent - s.saved - fixedLeft - trLeft;
    const flexCats = s.byCat.filter((c) => c.flex && c.budget);
    const planLeft = flexCats.reduce((a, c) => a + Math.max(0, Number(c.budget) + rolloverCarry(c, month) - c.spent), 0);
    const short = planLeft - free;
    body = `
      <section class="card">
        <div class="money-hero">
          <small>Te queda para el día a día</small>
          <b class="${free < 0 ? 'neg' : ''}">${income ? fmtMoney(free) : '—'}</b>
        </div>
        ${income ? `<div class="money-breakdown small">
          <div><span>${s.income ? 'Ingresos' : 'Ingresos previstos'}${!s.income && m.incomeNote ? ` <small>${esc(m.incomeNote)}</small>` : ''}</span><span>${fm(income)}</span></div>
          ${before ? `<div><span>Dinero de antes</span><span>+${fm(before)}</span></div>` : ''}
          <div><span>Ya gastado</span><span>−${fm(s.spent)}</span></div>
          <div><span>Ahorro y botes</span><span>−${fm(s.saved)}</span></div>
          ${fixedLeft ? `<div><span>Fijos por apuntar</span><span>−${fm(fixedLeft)}</span></div>` : ''}
          ${owed.map((t) => `<div><span>${esc(t.cat ? (m.categories.find((c) => c.id === t.cat)?.name || t.to) : t.to)} <small>por pagar</small></span><span>−${fm(Number(t.amount))}</span></div>`).join('')}
        </div>
        <p class="muted small">${planLeft ? (short > 0
          ? `Tu plan para lo que queda del mes (súper, transporte, wants y margen) son ${fm(planLeft)}: te faltan ${fm(short)}.`
          : `Tu plan para lo que queda del mes (súper, transporte, wants y margen) son ${fm(planLeft)}, y te sobran ${fm(-short)}.`) : ''}
          ${s.saved ? ` Ahorras el ${Math.round((s.saved / income) * 100)}% de tus ingresos.` : ''}</p>
        <button type="button" class="link" data-before>${before ? 'Cambiar el dinero de antes ›' : '¿Tenías dinero del mes anterior en la cuenta? Apúntalo ›'}</button>` : '<p class="muted small">Pon tus ingresos previstos en el presupuesto.</p>'}
        ${pendingFixed ? `<button type="button" class="btn small block" data-addfixed>Apuntar los gastos fijos de este mes (${m.fixed.length})</button>` : ''}
      </section>

      <div class="actions money-add">
        <button type="button" class="btn" data-new="gasto">+ Gasto</button>
        <button type="button" class="btn ghost" data-new="ingreso">+ Ingreso</button>
      </div>
      <label class="btn ghost block upload-statement">Subir extracto del banco (PDF o CSV)<input type="file" accept=".pdf,.csv,.txt,application/pdf,text/csv" hidden data-statement></label>

      ${suggestBump ? `
        <section class="card soft">
          <h2>Te sobra dinero dos meses seguidos</h2>
          <p class="small">En ${MONTHS[Number(prev2.slice(5)) - 1]} y ${MONTHS[Number(prev1.slice(5)) - 1]} te sobraron 500 kr o más del día a día. ¿Subes ${esc(nordnet.to)} 500 al mes, de ${fm(Number(nordnet.amount))} a ${fm(Number(nordnet.amount) + 500)}?</p>
          <div class="actions tight"><button type="button" class="btn small" data-bump="${esc(nordnet.id)}">Subirlo desde el mes que viene</button><button type="button" class="btn small ghost" data-dismiss="bump-${month}">Ahora no</button></div>
        </section>` : ''}

      ${trs.length ? `
        <section class="card">
          <div class="card-head"><h2>Transferencias</h2><button type="button" class="link" data-transfers>Editar ›</button></div>
          ${trs.map((t) => `
            <label class="check transfer-row ${t.done ? 'done' : ''}">
              <input type="checkbox" data-trdone="${esc(t.id)}" ${t.done ? 'checked' : ''}><span class="box"></span>
              <span class="tr-main"><b>${esc(t.from)} → ${esc(t.to)}</b><small>${esc(t.purpose || '')}${t.purpose ? ' | ' : ''}${t.date ? 'una vez' : 'automática'}, ${dm(t.when)}</small></span>
              <span class="tr-amount">${fm(Number(t.amount))}</span>
            </label>`).join('')}
        </section>` : `<button type="button" class="link-row link" data-transfers>Transferencias entre tus cuentas ›</button>`}

      <section class="card">
        <div class="card-head"><h2>Presupuesto</h2><button type="button" class="link" data-budget>Editar ›</button></div>
        ${s.budget ? `
          <div class="budget-total">
            <div class="progress ${s.spent > s.budget ? 'over' : ''}"><i style="width:${Math.min(100, Math.round((s.spent / s.budget) * 100))}%"></i></div>
            <p class="muted small">${fm(s.spent)} de ${fm(s.budget)}${s.spent > s.budget ? ` | te has pasado ${fm(s.spent - s.budget)}` : ` | quedan ${fm(s.budget - s.spent)}`}</p>
          </div>` : '<p class="muted small">Pon un límite a cada categoría.</p>'}
        ${groups.map((g) => `
          <div class="row-label">${g.title}${g.note ? ` <small>| ${g.note}</small>` : ''}</div>
          ${g.cats.filter((c) => c.budget || c.spent).sort((a, b) => b.spent - a.spent).map((c) => {
            const carry = rolloverCarry(c, month);
            const limit = c.budget ? Number(c.budget) + carry : 0;
            const pct = limit ? Math.round((c.spent / limit) * 100) : null;
            const share = s.spent ? Math.round((c.spent / s.spent) * 100) : 0;
            const notes = [c.spent ? `${share}% del gasto` : '', carry ? `${carry > 0 ? '+' : '−'}${fm(Math.abs(carry))} acumulado` : '', c.id === 'transporte' && m.taxiMax ? `taxis ${taxisIn(month)} de ${m.taxiMax}` : '', c.weekly && m.weekly ? `tope ${fm(Number(m.weekly))} a la semana` : ''].filter(Boolean);
            return `
            <div class="cat-row">
              <div class="cat-top"><span>${esc(c.name)}${notes.length ? ` <small>${notes.join(' | ')}</small>` : ''}</span><span class="${pct > 100 ? 'neg' : ''}">${fm(c.spent)}${limit ? ` <small>/ ${fm(limit)}</small>` : ''}</span></div>
              ${limit ? `<div class="progress ${pct > 100 ? 'over' : pct >= 85 ? 'near' : ''}"><i style="width:${Math.min(100, Math.max(0, pct))}%"></i></div>` : ''}
            </div>`;
          }).join('')}`).join('')}
        ${trs.some((t) => t.goal) ? `
          <div class="row-label">Ahorro y botes</div>
          ${trs.filter((t) => t.goal).map((t) => {
            const g = m.goals.find((x) => x.id === t.goal);
            return `
            <div class="cat-row">
              <div class="cat-top"><span>${esc(g?.name || t.to)} <small>${t.done ? 'hecha' : `el ${dm(t.when)}`}</small></span><span>${fm(t.done ? Number(t.real ?? t.amount) : 0)} <small>/ ${fm(Number(t.amount))}</small></span></div>
              <div class="progress"><i style="width:${t.done ? 100 : 0}%"></i></div>
            </div>`;
          }).join('')}` : ''}
      </section>

      ${showReview ? `
        <section class="card">
          <h2>Resumen de ${MONTHS[Number(month.slice(5)) - 1]}</h2>
          <label class="stack">Qué fue bien<textarea class="field" rows="2" data-rev="good" placeholder="Cociné casi todos los días…">${esc(rev.good || '')}</textarea></label>
          <div class="row-label">Dónde te pasaste</div>
          <p class="small">${over.length ? over.map((c) => `${esc(c.name)} (+${fm(c.spent - Number(c.budget) - rolloverCarry(c, month))})`).join(', ') : 'En ninguna categoría.'}</p>
          <label class="stack">Un cambio para el mes que viene<input class="field" data-rev="change" value="${esc(rev.change || '')}" placeholder="Llevar comida al trabajo los martes"></label>
        </section>` : ''}

      <section class="card">
        <div class="card-head"><h2>Gastos fijos y suscripciones</h2><button type="button" class="link" data-fixed>Editar ›</button></div>
        ${m.fixed.length ? m.fixed.map((f) => `<div class="tx"><span class="tx-main"><b>${esc(f.name)}</b><small>${esc(catName(f.cat))}${f.day ? ` | se cobra el día ${f.day}` : ''}</small></span><span class="tx-amount">${fm(Number(f.amount) || 0)}</span></div>`).join('')
          + `<p class="muted small fixed-total">Total al mes: ${fmtMoney(m.fixed.reduce((a, f) => a + (Number(f.amount) || 0), 0))}</p>
             <button type="button" class="btn small ghost" data-subalerts>Avisarme 3 días antes de cada cobro</button>`
          : '<p class="muted small">Alquiler, gimnasio, suscripciones…</p>'}
      </section>`;
  }

  if (tab === 'movimientos') {
    const list = s.tx.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const byDay = {};
    for (const t of list) (byDay[t.date] ||= []).push(t);
    body = `
      <div class="actions money-add">
        <label class="btn">Foto del ticket<input type="file" accept="image/*" hidden data-receipt></label>
        <button type="button" class="btn ghost" data-new="gasto">+ Gasto</button>
      </div>
      <section class="card">
        ${list.length ? Object.entries(byDay).map(([d, txs]) => `
          <div class="row-label">${Number(d.slice(8))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}</div>
          ${txs.map((t) => txRow(t, catName)).join('')}`).join('')
        : '<p class="muted small">Nada apuntado este mes.</p>'}
      </section>`;
  }

  if (tab === 'ahorro') {
    const km = klarnaMonths();
    body = `
      ${m.goals.map((g) => {
        const p = goalPlan(g);
        const planned = (m.transfers || []).some((t) => t.goal === g.id) ? plannedBalance(g, cur) : null;
        const real = lastRealBalance(g);
        const shown = real ? real.value : p.saved;
        const pct = g.target ? Math.min(100, Math.round((shown / g.target) * 100)) : 0;
        const extra = g.keep && p.saved > g.keep ? p.saved - g.keep : 0;
        return `
        <section class="card goal-card">
          <div class="card-head"><h2>${esc(g.name)}</h2><button type="button" class="link" data-editgoal="${esc(g.id)}">Editar</button></div>
          ${g.locked ? '' : ''}
          <div class="money-hero small"><b>${fmtMoney(shown)}</b>${g.target ? `<small>de ${fm(Number(g.target))}</small>` : g.keep ? `<small>mantener ${fm(g.keep)}</small>` : ''}</div>
          ${g.target ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ''}
          ${planned != null ? `<p class="small goal-compare">Previsto este mes: <b>${fm(planned)}</b>${real ? ` | real (${dm(real.month + '-01').split(' ')[1]}): <b>${fm(real.value)}</b> <span class="${real.value < planned ? 'neg' : 'pos'}">${real.value >= planned ? '+' : '−'}${fm(Math.abs(real.value - planned))}</span>` : ''}</p>` : ''}
          ${g.target && !g.keep ? `<p class="muted small goal-meta">${p.left <= 0 ? 'Meta conseguida.' : p.perMonth != null ? `Te faltan ${fm(Math.max(0, g.target - shown))}. Para llegar en ${p.months === 1 ? 'este mes' : `${p.months} meses`}, aparta ${fmtMoney(Math.max(0, g.target - shown) / p.months, { alt: false, dec: 0 })} al mes.` : `Te faltan ${fm(p.left)}.`}</p>` : ''}
          ${extra ? `<p class="small suggest">Tienes ${fm(extra)} por encima de ${fm(g.keep)}. Sugerencia: pásalos a ${esc(m.goals.find((x) => x.locked)?.name || 'tu ahorro')}.</p><button type="button" class="btn small" data-overflow="${esc(g.id)}">Hecho, los he pasado</button>` : ''}
          <div class="actions tight">
            <button type="button" class="btn small" data-contrib="${esc(g.id)}">+ Aportar</button>
            <button type="button" class="btn small ghost" data-withdraw="${esc(g.id)}">Sacar</button>
            ${g.locked ? `<button type="button" class="btn small ghost" data-real="${esc(g.id)}">Saldo real</button>` : ''}
          </div>
        </section>`;
      }).join('')}
      <button type="button" class="btn ghost block" data-newgoal>+ Nueva meta o bote</button>

      <section class="card">
        <div class="card-head"><h2>Viajes</h2><button type="button" class="link" data-newtrip>+ Viaje</button></div>
        ${m.trips.length ? m.trips.map((t) => {
          const spent = m.tx.filter((x) => x.trip === t.id && x.type === 'gasto').reduce((a, x) => a + x.amount, 0);
          const pct = t.budget ? Math.round((spent / t.budget) * 100) : 0;
          return `<button type="button" class="cat-row trip-row" data-trip="${esc(t.id)}">
            <div class="cat-top"><span>${esc(t.name)}${t.when ? ` <small>${esc(t.when)}</small>` : ''}</span><span class="${pct > 100 ? 'neg' : ''}">${fm(spent)} <small>/ ${fm(Number(t.budget) || 0)}</small></span></div>
            <div class="progress ${pct > 100 ? 'over' : ''}"><i style="width:${Math.min(100, pct)}%"></i></div>
          </button>`;
        }).join('') : '<p class="muted small">Ponle presupuesto propio a cada viaje.</p>'}
      </section>

      <section class="card">
        <div class="card-head"><h2>Lista de deseos</h2><button type="button" class="link" data-newwish>+ Añadir</button></div>
        ${m.wishes.filter((w) => !w.closed).map((w) => {
          const ready = wishReadyAt(w);
          const ok = Date.now() >= ready.getTime();
          const hours = Math.ceil((ready.getTime() - Date.now()) / 3600e3);
          return `<div class="wish">
            <div class="tx-main"><b>${esc(w.name)}</b><small>${w.price ? fm(w.price) + ' | ' : ''}${ok ? 'Ya puedes decidir' : `Espera ${hours} h más`}${/domin/i.test(w.name) ? ' | Solo si un cliente o proyecto lo paga' : ''}</small></div>
            <div class="actions tight">${ok ? `<button type="button" class="btn small" data-wishbuy="${esc(w.id)}">Lo compro</button>` : ''}<button type="button" class="btn small ghost" data-wishdrop="${esc(w.id)}">Ya no lo quiero</button></div>
          </div>`;
        }).join('')}
        ${m.wishes.some((w) => w.closed === 'drop') ? `<p class="muted small">Caprichos que has dejado pasar: ${m.wishes.filter((w) => w.closed === 'drop').length} (${fm(m.wishes.filter((w) => w.closed === 'drop').reduce((a, w) => a + (Number(w.price) || 0), 0))} que no has gastado).</p>` : ''}
      </section>

      ${km != null ? `
        <section class="card klarna">
          <div class="big-count">${km}</div>
          <div><h2>${km === 1 ? 'mes' : 'meses'} sin Klarna</h2><p class="muted small">Desde el ${dm(m.klarnaFreeSince)} de ${m.klarnaFreeSince.slice(0, 4)}.</p><button type="button" class="link" data-klarnareset>He vuelto a usarlo</button></div>
        </section>` : ''}`;
  }

  const monthNav = tab !== 'semana';
  view.innerHTML = `
    <header class="top">
      ${monthNav ? `<a class="icon-btn" href="${link({ m: shiftMonth(month, -1) })}" aria-label="Mes anterior">‹</a>` : '<span class="icon-btn ghost-btn"></span>'}
      <div class="top-title"><h1>Dinero</h1><p>${tab === 'semana' && wk ? `Semana del ${dm(wk.start)}` : `${monthName(month)} | ${dm(periodStart(month))} – ${dm(periodEnd(month))}`}</p></div>
      ${monthNav ? `<a class="icon-btn" href="${link({ m: shiftMonth(month, 1) })}" aria-label="Mes siguiente">›</a>` : '<span class="icon-btn ghost-btn"></span>'}
    </header>
    <nav class="segmented">${TABS.map((t) => `<a class="${t.id === tab ? 'on' : ''}" href="#/dinero?m=${month}&t=${t.id}">${t.name}</a>`).join('')}</nav>
    ${body}
    <button type="button" class="link-row link money-settings" data-currency>Moneda: ${m.currency}${m.alt ? ` | equivalente en ${m.alt}` : ''} ›</button>
  `;

  view.addEventListener('click', (e) => {
    const t = e.target;
    const nw = t.closest('[data-new]');
    if (nw) return openTx(null, nw.dataset.new, month);
    if (t.closest('[data-statement]') || t.closest('[data-receipt]')) return;
    const tx = t.closest('[data-tx]');
    if (tx) return openTx(m.tx.find((x) => x.id === tx.dataset.tx), null, month);
    if (t.closest('[data-budget]')) return openBudget();
    if (t.closest('[data-before]')) return openBefore(month);
    if (t.closest('[data-fixed]')) return openFixed();
    if (t.closest('[data-currency]')) return openCurrency();
    if (t.closest('[data-weekly]')) return openWeekly();
    if (t.closest('[data-transfers]')) return openTransfers();
    if (t.closest('[data-newgoal]')) return openGoal(null);
    if (t.closest('[data-newtrip]')) return openTrip(null);
    const tr = t.closest('[data-trip]');
    if (tr) return openTrip(m.trips.find((x) => x.id === tr.dataset.trip));
    if (t.closest('[data-newwish]')) return openWish();
    const eg = t.closest('[data-editgoal]');
    if (eg) return openGoal(m.goals.find((g) => g.id === eg.dataset.editgoal));
    const c = t.closest('[data-contrib]') || t.closest('[data-withdraw]');
    if (c) return openContrib(c.dataset.contrib || c.dataset.withdraw, !!c.dataset.withdraw, month);
    const rb = t.closest('[data-real]');
    if (rb) return openReal(m.goals.find((g) => g.id === rb.dataset.real));
    const of = t.closest('[data-overflow]');
    if (of) {
      const g = m.goals.find((x) => x.id === of.dataset.overflow);
      const target = m.goals.find((x) => x.locked);
      const extra = goalPlan(g).saved - g.keep;
      m.tx.push({ id: uid(), date: today(), amount: -extra, type: 'ahorro', goal: g.id, cat: null, note: `Pasado a ${target?.name || 'ahorro'}` });
      if (target) m.tx.push({ id: uid(), date: today(), amount: extra, type: 'ahorro', goal: target.id, cat: null, note: `Desde ${g.name}` });
      save(); toast('Apuntado'); return rerender();
    }
    const wb = t.closest('[data-wishbuy]');
    if (wb) {
      const w = m.wishes.find((x) => x.id === wb.dataset.wishbuy);
      w.closed = 'buy';
      save();
      return openTx(null, 'gasto', month, { note: w.name, amount: w.price || null, cat: m.categories.some((c) => c.id === 'ropa') ? 'ropa' : undefined });
    }
    const wd = t.closest('[data-wishdrop]');
    if (wd) { m.wishes.find((x) => x.id === wd.dataset.wishdrop).closed = 'drop'; save(); toast('Bien hecho'); return rerender(); }
    if (t.closest('[data-klarnareset]')) {
      if (!confirm('¿Pongo el contador a cero desde hoy?')) return;
      m.klarnaFreeSince = today(); save(); return rerender();
    }
    const bump = t.closest('[data-bump]');
    if (bump) {
      const cur = m.transfers.find((x) => x.id === bump.dataset.bump);
      const next = shiftMonth(month, 1);
      cur.end = month;
      m.transfers.push({ ...cur, id: uid(), amount: Number(cur.amount) + 500, start: next, end: null });
      save(); toast(`Desde ${MONTHS[Number(next.slice(5)) - 1]}, ${fm(Number(cur.amount) + 500)} al mes`); return rerender();
    }
    const dis = t.closest('[data-dismiss]');
    if (dis) { (m.dismissed ||= {})[dis.dataset.dismiss] = true; save(); return rerender(); }
    if (t.closest('[data-subalerts]')) return subscriptionAlerts();
    if (t.closest('[data-addfixed]')) {
      for (const f of m.fixed) {
        if (!Number(f.amount)) continue;
        m.tx.push({ id: uid(), date: dateInFinMonth(month, Number(f.day) || 1), amount: Number(f.amount), type: 'gasto', cat: f.cat, note: f.name });
      }
      m.fixedAdded[month] = true;
      save();
      toast('Gastos fijos apuntados');
      rerender();
    }
  });

  view.addEventListener('input', (e) => {
    const r = e.target.closest('[data-rev]');
    if (!r) return;
    (m.reviews[month] ||= {})[r.dataset.rev] = r.value;
    save();
  });

  view.addEventListener('change', async (e) => {
    const d = e.target.closest('[data-trdone]');
    if (d) {
      const tr = transfersFor(month).find((x) => x.id === d.dataset.trdone);
      setTransferDone(tr, month, d.checked, uid);
      save();
      return rerender();
    }
    const rc = e.target.closest('[data-receipt]');
    if (rc?.files?.[0]) {
      const file = rc.files[0];
      rc.value = '';
      return openReceipt(file);
    }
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
  // Ya apuntado: misma cantidad con 2 días de margen (el banco tarda en cargar lo que apuntaste con el ticket).
  const isDup = (date, amount) => m.tx.some((t) => Math.abs(t.amount) === amount && Math.abs(diffDays(t.date, date)) <= 2);
  const items = rows.map((r, i) => {
    const type = r.amount < 0 ? 'gasto' : 'ingreso';
    const amount = Math.abs(r.amount);
    const dup = isDup(r.date, amount);
    const transfer = looksLikeTransfer(r.text);
    const refund = type === 'ingreso' && looksLikeRefund(r.text);
    return { i, ...r, type, amount, cat: type === 'gasto' ? categorize(r.text) : null, on: !dup && !transfer && !refund, dup, transfer, refund };
  });
  const months = [...new Set(items.map((x) => finMonthOf(x.date)))].sort();
  const total = (type) => items.filter((x) => x.on && x.type === type).reduce((a, x) => a + x.amount, 0);
  const catOpts = (sel) => m.categories.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  const { node, close } = sheet(`
    <h2>Revisa el extracto</h2>
    <p class="muted small">${items.length} movimientos${months.length ? `, de ${monthName(months[0])}${months.length > 1 ? ` a ${monthName(months[months.length - 1])}` : ''}` : ''}. Los traspasos y las devoluciones salen sin marcar. Si corriges una categoría, la recuerdo.</p>
    <p class="import-totals" data-totals></p>
    <div class="import-list">
      ${items.map((x) => `
        <div class="import-row ${x.on ? '' : 'off'}" data-row="${x.i}">
          <label class="check"><input type="checkbox" data-on="${x.i}" ${x.on ? 'checked' : ''}><span class="box"></span></label>
          <div class="import-main">
            <b>${esc(x.text)}</b>
            <small>${Number(x.date.slice(8))}/${Number(x.date.slice(5, 7))}${x.dup ? ' | ya estaba apuntado' : x.transfer ? ' | traspaso entre tus cuentas' : x.refund ? ' | devolución, no es un ingreso' : ''}</small>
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
    node.querySelector('[data-totals]').innerHTML = `${n} seleccionados | gastos ${fmtMoney(total('gasto'), { alt: false })} | ingresos ${fmtMoney(total('ingreso'), { alt: false })}`;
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
    if (last) location.hash = `#/dinero?m=${last}&t=mes`;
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

function openTx(existing, type, month, preset = {}) {
  const m = money();
  const defDate = inFinMonth(today(), month) ? today() : periodStart(month);
  const defCat = m.categories.some((c) => c.id === 'super') ? 'super' : m.categories[0]?.id;
  const tx = existing ? { ...existing } : { id: uid(), date: defDate, amount: null, type, cat: type === 'gasto' ? defCat : null, note: '', ...Object.fromEntries(Object.entries(preset).filter(([, v]) => v !== undefined)) };
  if (tx.type === 'ahorro') return openContrib(tx.goal, tx.amount < 0, month, existing);
  const { node, close } = sheet(`
    <h2>${existing ? 'Editar' : tx.type === 'gasto' ? 'Nuevo gasto' : 'Nuevo ingreso'}</h2>
    <div class="amount-field"><input type="text" inputmode="decimal" class="field" data-f="amount" value="${tx.amount ?? ''}" placeholder="0"><span>${symbol()}</span></div>
    ${tx.type === 'gasto' ? `<div class="row-label">Categoría</div>${chipsHtml('cat', m.categories.map((c) => ({ value: c.id, label: c.name })), tx.cat)}` : ''}
    <label class="stack">Concepto <small>(opcional)</small><input class="field" data-f="note" value="${esc(tx.note)}" placeholder="${tx.type === 'gasto' ? 'Mercadona, cena con Mira…' : 'Nómina, devolución…'}"></label>
    <label class="stack">Día<input type="date" class="field" data-f="date" value="${tx.date}"></label>
    ${tx.type === 'gasto' ? `
      ${m.trips.length ? `<label class="stack">Viaje <small>(opcional)</small><select class="field" data-f="trip"><option value="">Ninguno</option>${m.trips.map((t) => `<option value="${esc(t.id)}" ${t.id === tx.trip ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select></label>` : ''}
      <label class="check toggle-line"><input type="checkbox" data-f="taxi" ${tx.taxi ? 'checked' : ''}><span class="box"></span><span>Es un taxi</span></label>
` : ''}
    ${tx.photo ? '<button type="button" class="btn small ghost" data-photo>Ver el ticket</button>' : ''}
    <div class="actions">
      ${existing ? '<button type="button" class="btn ghost" data-del>Borrar</button>' : ''}
      <button type="button" class="btn" data-save>Guardar</button>
    </div>`);
  wireChips(node, tx);
  if (tx.photo) {
    node.querySelector('[data-photo]').addEventListener('click', async () => {
      const url = await photoURL(tx.photo);
      if (url) sheet(`<img class="receipt-full" src="${url}" alt="Ticket">`);
    });
  }
  setTimeout(() => !existing && node.querySelector('[data-f="amount"]').focus(), 250);
  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-save]')) {
      const amount = parseAmount(node.querySelector('[data-f="amount"]').value);
      if (!(amount > 0)) return toast('Escribe la cantidad');
      tx.amount = amount;
      tx.note = node.querySelector('[data-f="note"]').value.trim();
      tx.date = node.querySelector('[data-f="date"]').value || defDate;
      const tripSel = node.querySelector('[data-f="trip"]');
      if (tripSel) tx.trip = tripSel.value || undefined;
      const taxi = node.querySelector('[data-f="taxi"]');
      if (taxi) tx.taxi = taxi.checked || undefined;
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
    if (inc !== Number(m.income)) delete m.incomeNote;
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
    <p class="muted small">El cambio no se actualiza solo.</p>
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
    <label class="stack">Es un bote: mantener siempre (${symbol()}) <small>(opcional; lo que pase de ahí te sugiero moverlo al ahorro)</small><input type="text" inputmode="decimal" class="field" data-f="keep" value="${g.keep ?? ''}" placeholder="—"></label>
    <label class="check toggle-line"><input type="checkbox" data-f="locked" ${g.locked ? 'checked' : ''}><span class="box"></span><span>Es ahorro a largo plazo (no es dinero disponible)</span></label>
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
      g.keep = parseAmount(node.querySelector('[data-f="keep"]').value) || null;
      g.locked = node.querySelector('[data-f="locked"]').checked || undefined;
      if (!g.name) return toast('Ponle un nombre');
      if (!g.target && !g.keep) return toast('Pon la cantidad objetivo');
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
  const defDate = inFinMonth(today(), month) ? today() : periodStart(month);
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

function openBefore(month) {
  const m = money();
  const { node, close } = sheet(`
    <h2>Dinero de antes</h2>
    <p class="muted small">Lo que te quedaba en la cuenta justo antes de cobrar, sin contar el ahorro ni los botes. Se suma a lo que tienes este mes.</p>
    <div class="amount-field"><input type="text" inputmode="decimal" class="field" data-amount value="${m.startBalance?.[month] ?? ''}" placeholder="0"><span>${symbol()}</span></div>
    <div class="actions" style="margin-top:16px"><button type="button" class="btn" data-save>Guardar</button></div>`);
  node.addEventListener('click', (e) => {
    if (!e.target.closest('[data-save]')) return;
    const a = parseAmount(node.querySelector('[data-amount]').value);
    m.startBalance ||= {};
    if (a) m.startBalance[month] = a; else delete m.startBalance[month];
    save(); close(); rerender();
  });
}

function openWeekly() {
  const m = money();
  const { node, close } = sheet(`
    <h2>Tope semanal</h2>
    <div class="amount-field"><input type="text" inputmode="decimal" class="field" data-amount value="${m.weekly ?? ''}" placeholder="800"><span>${symbol()}</span></div>
    <div class="row-label">Qué categorías cuentan</div>
    ${m.categories.map((c) => `<label class="check toggle-line"><input type="checkbox" data-wc="${esc(c.id)}" ${c.weekly ? 'checked' : ''}><span class="box"></span><span>${esc(c.name)}</span></label>`).join('')}
    <div class="inline-field"><label>Taxis como máximo al mes</label><input type="number" inputmode="numeric" min="0" class="field num" data-taxi value="${m.taxiMax ?? ''}" placeholder="—"></div>
    <div class="actions" style="margin-top:16px"><button type="button" class="btn" data-save>Guardar</button></div>`);
  node.addEventListener('click', (e) => {
    if (!e.target.closest('[data-save]')) return;
    const a = parseAmount(node.querySelector('[data-amount]').value);
    m.weekly = a > 0 ? a : null;
    node.querySelectorAll('[data-wc]').forEach((i) => { const c = m.categories.find((x) => x.id === i.dataset.wc); c.weekly = i.checked || undefined; });
    const tm = Number(node.querySelector('[data-taxi]').value);
    m.taxiMax = tm > 0 ? tm : null;
    m.since ||= finMonthOf(today());
    save(); close(); rerender();
  });
}

function openTransfers() {
  const m = money();
  const gOpts = (sel) => `<option value="">—</option>${m.goals.map((g) => `<option value="${esc(g.id)}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}`;
  const { node, close } = sheet(`
    <h2>Transferencias</h2>
    ${m.transfers.map((t, i) => `
      <div class="transfer-edit">
        <div class="range"><label>De<input class="field" data-t="from" data-i="${i}" value="${esc(t.from || '')}"></label><label>A<input class="field" data-t="to" data-i="${i}" value="${esc(t.to || '')}"></label></div>
        <div class="range"><label>Importe<input type="text" inputmode="decimal" class="field" data-t="amount" data-i="${i}" value="${t.amount ?? ''}"></label><label>Para qué<input class="field" data-t="purpose" data-i="${i}" value="${esc(t.purpose || '')}"></label></div>
        ${t.date ? `<label class="stack">Día<input type="date" class="field" data-t="date" data-i="${i}" value="${t.date}"></label>`
          : `<div class="range"><label>Desde<input type="month" class="field" data-t="start" data-i="${i}" value="${t.start || ''}"></label><label>Hasta<input type="month" class="field" data-t="end" data-i="${i}" value="${t.end || ''}"></label></div>`}
        <div class="range"><label>Suma a<select class="field" data-t="goal" data-i="${i}">${gOpts(t.goal)}</select></label><button type="button" class="btn small ghost" data-tdel="${i}">Quitar</button></div>
      </div>`).join('')}
    <div class="actions tight"><button type="button" class="btn small ghost" data-tadd="auto">+ Automática</button><button type="button" class="btn small ghost" data-tadd="once">+ Una vez</button></div>
    <div class="actions" style="margin-top:16px"><button type="button" class="btn" data-save>Guardar</button></div>`);
  const read = () => node.querySelectorAll('[data-t]').forEach((inp) => {
    const t = m.transfers[Number(inp.dataset.i)];
    const k = inp.dataset.t;
    t[k] = k === 'amount' ? parseAmount(inp.value) || 0 : inp.value || (k === 'end' || k === 'goal' ? null : '');
  });
  node.addEventListener('click', (e) => {
    const add = e.target.closest('[data-tadd]');
    if (add) { read(); m.transfers.push(add.dataset.tadd === 'once' ? { id: uid(), from: '', to: '', amount: 0, date: today() } : { id: uid(), from: '', to: '', amount: 0, start: today().slice(0, 7), end: null }); save(); close(); return openTransfers(); }
    const del = e.target.closest('[data-tdel]');
    if (del) { read(); m.transfers.splice(Number(del.dataset.tdel), 1); save(); close(); return openTransfers(); }
    if (e.target.closest('[data-save]')) { read(); save(); close(); rerender(); }
  });
}

function openTrip(existing) {
  const m = money();
  const t = existing ? { ...existing } : { id: uid(), name: '', budget: null, when: '' };
  const { node, close } = sheet(`
    <h2>${existing ? 'Editar viaje' : 'Nuevo viaje'}</h2>
    <label class="stack">Viaje<input class="field" data-f="name" value="${esc(t.name)}" placeholder="Fin de semana en…"></label>
    <div class="range">
      <label>Presupuesto (${symbol()})<input type="text" inputmode="decimal" class="field" data-f="budget" value="${t.budget ?? ''}"></label>
      <label>Cuándo<input class="field" data-f="when" value="${esc(t.when || '')}" placeholder="Agosto"></label>
    </div>
    <div class="actions">${existing ? '<button type="button" class="btn ghost" data-del>Borrar</button>' : ''}<button type="button" class="btn" data-save>Guardar</button></div>`);
  node.addEventListener('click', (e) => {
    if (e.target.closest('[data-save]')) {
      t.name = node.querySelector('[data-f="name"]').value.trim();
      t.budget = parseAmount(node.querySelector('[data-f="budget"]').value) || null;
      t.when = node.querySelector('[data-f="when"]').value.trim();
      if (!t.name) return toast('Ponle un nombre');
      const i = m.trips.findIndex((x) => x.id === t.id);
      if (i >= 0) m.trips[i] = t; else m.trips.push(t);
      save(); close(); rerender();
    }
    if (e.target.closest('[data-del]')) { if (!confirm('¿Borrar este viaje?')) return; m.trips = m.trips.filter((x) => x.id !== t.id); save(); close(); rerender(); }
  });
}

function openWish() {
  const m = money();
  const { node, close } = sheet(`
    <h2>Lista de deseos</h2>
    <label class="stack">Qué quieres comprar<input class="field" data-f="name" placeholder="Unas botas, un dominio…"></label>
    <label class="stack">Precio (${symbol()}) <small>(opcional)</small><input type="text" inputmode="decimal" class="field" data-f="price"></label>
    <div class="actions"><button type="button" class="btn" data-save>Guardar</button></div>`);
  setTimeout(() => node.querySelector('[data-f="name"]').focus(), 250);
  node.addEventListener('click', (e) => {
    if (!e.target.closest('[data-save]')) return;
    const name = node.querySelector('[data-f="name"]').value.trim();
    if (!name) return toast('Escribe qué es');
    m.wishes.push({ id: uid(), name, price: parseAmount(node.querySelector('[data-f="price"]').value) || null, added: new Date().toISOString() });
    save(); close(); rerender();
  });
}

function openReal(g) {
  const month = finMonthOf(today());
  const { node, close } = sheet(`
    <h2>Saldo real de ${esc(g.name)}</h2>
    <div class="amount-field"><input type="text" inputmode="decimal" class="field" data-amount value="${g.real?.[month] ?? ''}" placeholder="0"><span>${symbol()}</span></div>
    <div class="actions"><button type="button" class="btn" data-save>Guardar</button></div>`);
  node.addEventListener('click', (e) => {
    if (!e.target.closest('[data-save]')) return;
    const a = parseAmount(node.querySelector('[data-amount]').value);
    if (!(a >= 0)) return toast('Escribe la cantidad');
    g.real ||= {};
    g.real[month] = a;
    save(); close(); rerender();
  });
}

function subscriptionAlerts() {
  const m = money();
  const withDay = m.fixed.filter((f) => f.day && f.name);
  if (!withDay.length) return alert('Pon el día de cobro a cada gasto fijo (Editar) y vuelve a tocar el botón.');
  const now = new Date();
  const events = withDay.map((f) => {
    const d = new Date(now.getFullYear(), now.getMonth(), f.day);
    if (d < now) d.setMonth(d.getMonth() + 1);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return vevent({ uid: `sub-${f.id}`, date, title: `Cobro: ${f.name} (${(Number(f.amount) || 0).toLocaleString('es-ES')} ${symbol()})`, alarm: 3 * 1440, rrule: `FREQ=MONTHLY;BYMONTHDAY=${f.day}` });
  });
  openCalendarFile(events, 'cobros.ics');
  const missing = m.fixed.length - withDay.length;
  if (missing) toast(`${missing} sin día de cobro: no tienen aviso`);
}
