import { save, uid } from '../store.js';
import { today, addDays, diffDays, MONTHS } from '../dates.js';
import { esc, sheet, toast, rerender, shareFile } from '../ui.js';
import { money, fmtMoney, monthSummary, monthTx, goalPlan, symbol, CURRENCIES, categorize, learnRule, looksLikeTransfer, looksLikeRefund, merchantKey } from '../money.js';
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
  if (t.business) sub.push(esc(m.businessName || 'Negocio'));
  if (t.photo) sub.push('ticket');
  return `
    <button type="button" class="tx" data-tx="${esc(t.id)}">
      <span class="tx-main"><b>${esc(label)}</b><small>${sub.join(' · ')}</small></span>
      <span class="tx-amount ${t.type}">${t.type === 'gasto' ? '−' : t.amount < 0 ? '−' : '+'}${fm(Math.abs(t.amount))}</span>
    </button>`;
}

export function renderMoney(view, params) {
  const m = money();
  const month = params.get('m') || today().slice(0, 7);
  const wk = weekState();
  const tab = params.get('t') === 'negocio' ? 'negocio' : TABS.find((t) => t.id === params.get('t'))?.id || (wk ? 'semana' : 'mes');
  const s = monthSummary(month);
  const catName = (id) => m.categories.find((c) => c.id === id)?.name || 'Otros';
  const link = (o) => `#/dinero?${new URLSearchParams({ m: month, t: tab, ...o })}`;
  const biz = m.businessName || 'Negocio';

  let body = '';
  if (tab === 'semana') {
    if (!wk) {
      body = `<section class="card"><h2>Tope semanal</h2><p class="muted small">Pon cuánto quieres gastar a la semana en el día a día y te digo cada día cuánto te queda.</p><button type="button" class="btn small" data-weekly>Poner tope semanal</button></section>`;
    } else {
      const wtx = m.tx.filter((t) => t.type === 'gasto' && !t.business && t.date >= wk.start && t.date <= wk.end && m.categories.find((c) => c.id === t.cat)?.weekly)
        .sort((a, b) => b.date.localeCompare(a.date));
      const taxiCat = m.taxiMax ? taxisIn(today().slice(0, 7)) : null;
      const change = m.reviews[shiftMonth(today().slice(0, 7), -1)]?.change;
      body = `
        <section class="card week-hero ${wk.status}">
          <small>Te quedan esta semana</small>
          <b>${fm(wk.left)}</b>
          <div class="progress"><i style="width:${Math.max(0, Math.min(100, Math.round((wk.left / Math.max(1, wk.budget + wk.carry)) * 100)))}%"></i></div>
          <p class="small">${wk.status === 'red' ? `Te has pasado ${fm(-wk.left)}: se resta de la semana que viene.` : wk.status === 'amber' ? 'Queda menos de una cuarta parte.' : 'Vas bien.'}</p>
          <div class="week-meta">
            <span>Del ${dm(wk.start)} al ${dm(wk.end)}</span>
            <span>Tope ${fm(wk.budget)}${wk.carry ? ` ${wk.carry > 0 ? '+' : '−'} ${fm(Math.abs(wk.carry))} de la anterior` : ''}</span>
            <span>Gastado ${fm(wk.spent)}</span>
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
          <p class="muted small">Lo que te sobra o te pasas se arrastra a la semana siguiente. Con el cobro, todo vuelve a empezar.</p>
          <button type="button" class="link" data-weekly>Cambiar el tope semanal ›</button>
        </section>`;
    }
  }

  if (tab === 'mes') {
    const income = s.income || Number(m.income) || 0;
    const free = income - s.spent - s.saved;
    const pendingFixed = m.fixed.length && !m.fixedAdded[month];
    const trs = transfersFor(month);
    const prev1 = shiftMonth(month, -1);
    const prev2 = shiftMonth(month, -2);
    const nordnet = (m.transfers || []).find((t) => t.goal && t.bump && (!t.date) && (!t.start || t.start <= month) && (!t.end || t.end >= month));
    const suggestBump = nordnet && m.since && prev2 >= m.since && flexibleLeftover(prev1) >= 500 && flexibleLeftover(prev2) >= 500 && !m.dismissed?.[`bump-${month}`];
    const bizTx = monthTx(month).filter((t) => t.business);
    const rev = m.reviews[month] || {};
    const over = s.byCat.filter((c) => c.budget && c.spent > Number(c.budget) + rolloverCarry(c, month));
    const showReview = month < today().slice(0, 7) || today() >= addDays(lastBusinessDay(month), -3);
    const groups = [
      { title: 'Del día a día', note: m.weekly ? `Cuentan para los ${fm(Number(m.weekly))} a la semana` : '', cats: s.byCat.filter((c) => c.weekly) },
      { title: 'Resto', cats: s.byCat.filter((c) => !c.weekly) },
    ].filter((g) => g.cats.some((c) => c.budget || c.spent));
    body = `
      <section class="card">
        <div class="money-hero">
          <small>Te queda este mes</small>
          <b class="${free < 0 ? 'neg' : ''}">${income ? fmtMoney(free) : '—'}</b>
        </div>
        <div class="stats money-stats">
          <div><b>${fm(income)}</b><small>${s.income ? 'ingresos' : m.income ? 'ingresos previstos' : 'ingresos'}</small></div>
          <div><b>${fm(s.spent)}</b><small>gastado</small></div>
          <div><b>${fm(s.saved)}</b><small>ahorrado</small></div>
        </div>
        ${income ? `<p class="muted small">Ahorras el ${Math.round((s.saved / income) * 100)}% de tus ingresos este mes.</p>` : '<p class="muted small">Apunta tu sueldo como ingreso, o pon tus ingresos previstos en el presupuesto.</p>'}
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
              <span class="tr-main"><b>${esc(t.from)} → ${esc(t.to)}</b><small>${esc(t.purpose || '')}${t.purpose ? ' · ' : ''}${t.date ? 'una vez' : 'automática'}, ${dm(t.when)}</small></span>
              <span class="tr-amount">${fm(Number(t.amount))}</span>
            </label>`).join('')}
          <p class="muted small">Pasar dinero entre tus cuentas no cuenta como gasto.</p>
        </section>` : `<button type="button" class="link-row link" data-transfers>Transferencias entre tus cuentas ›</button>`}

      <section class="card">
        <div class="card-head"><h2>Presupuesto</h2><button type="button" class="link" data-budget>Editar ›</button></div>
        ${s.budget ? `
          <div class="budget-total">
            <div class="progress ${s.spent > s.budget ? 'over' : ''}"><i style="width:${Math.min(100, Math.round((s.spent / s.budget) * 100))}%"></i></div>
            <p class="muted small">${fm(s.spent)} de ${fm(s.budget)}${s.spent > s.budget ? ` · te has pasado ${fm(s.spent - s.budget)}` : ` · quedan ${fm(s.budget - s.spent)}`}</p>
          </div>` : '<p class="muted small">Pon un límite a cada categoría para ver cómo vas durante el mes.</p>'}
        ${groups.map((g) => `
          <div class="row-label">${g.title}${g.note ? ` <small>· ${g.note}</small>` : ''}</div>
          ${g.cats.filter((c) => c.budget || c.spent).sort((a, b) => b.spent - a.spent).map((c) => {
            const carry = rolloverCarry(c, month);
            const limit = c.budget ? Number(c.budget) + carry : 0;
            const pct = limit ? Math.round((c.spent / limit) * 100) : null;
            const share = s.spent ? Math.round((c.spent / s.spent) * 100) : 0;
            const taxi = c.id === 'transporte' && m.taxiMax ? ` · taxis ${taxisIn(month)} de ${m.taxiMax}` : '';
            return `
            <div class="cat-row">
              <div class="cat-top"><span>${esc(c.name)}${c.spent || carry || taxi ? ` <small>${c.spent ? `${share}% del gasto` : ''}${carry ? `${c.spent ? ' · ' : ''}${carry > 0 ? '+' : '−'}${fm(Math.abs(carry))} acumulado` : ''}${taxi}</small>` : ''}</span><span class="${pct > 100 ? 'neg' : ''}">${fm(c.spent)}${limit ? ` <small>/ ${fm(limit)}</small>` : ''}</span></div>
              ${limit ? `<div class="progress ${pct > 100 ? 'over' : pct >= 85 ? 'near' : ''}"><i style="width:${Math.min(100, Math.max(0, pct))}%"></i></div>` : ''}
            </div>`;
          }).join('')}`).join('')}
      </section>

      ${showReview ? `
        <section class="card">
          <h2>Resumen de ${MONTHS[Number(month.slice(5)) - 1]}</h2>
          <p class="muted small">Cinco minutos: qué fue bien, dónde te pasaste y un solo cambio para el mes que viene.</p>
          <label class="stack">Qué fue bien<textarea class="field" rows="2" data-rev="good" placeholder="Cociné casi todos los días…">${esc(rev.good || '')}</textarea></label>
          <div class="row-label">Dónde te pasaste</div>
          <p class="small">${over.length ? over.map((c) => `${esc(c.name)} (+${fm(c.spent - Number(c.budget) - rolloverCarry(c, month))})`).join(', ') : 'En ninguna categoría.'}</p>
          <label class="stack">Un cambio para el mes que viene<input class="field" data-rev="change" value="${esc(rev.change || '')}" placeholder="Llevar comida al trabajo los martes"></label>
          <p class="muted small">Ese cambio te aparecerá en la pestaña Semana todo el mes siguiente.</p>
        </section>` : ''}

      <section class="card">
        <div class="card-head"><h2>Gastos fijos y suscripciones</h2><button type="button" class="link" data-fixed>Editar ›</button></div>
        ${m.fixed.length ? m.fixed.map((f) => `<div class="tx"><span class="tx-main"><b>${esc(f.name)}</b><small>${esc(catName(f.cat))}${f.day ? ` · se cobra el día ${f.day}` : ''}</small></span><span class="tx-amount">${fm(Number(f.amount) || 0)}</span></div>`).join('')
          + `<p class="muted small fixed-total">Total al mes: ${fmtMoney(m.fixed.reduce((a, f) => a + (Number(f.amount) || 0), 0))}</p>
             <button type="button" class="btn small ghost" data-subalerts>Avisarme 3 días antes de cada cobro</button>`
          : '<p class="muted small">Alquiler, gimnasio, suscripciones… Apúntalos una vez y cada mes los añades con un toque.</p>'}
      </section>

      ${bizTx.length || m.businessName ? `<a class="link-row link" href="#/dinero?m=${month}&t=negocio">${esc(biz)}: ${fm(bizTx.reduce((a, t) => a + (t.type === 'gasto' ? t.amount : 0), 0))} en gastos este mes, aparte de lo personal ›</a>` : ''}`;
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

  if (tab === 'negocio') {
    const list = monthTx(month).filter((t) => t.business).sort((a, b) => b.date.localeCompare(a.date));
    const total = list.filter((t) => t.type === 'gasto').reduce((a, t) => a + t.amount, 0);
    body = `
      <section class="card">
        <div class="money-hero"><small>${esc(biz)} · gastos de ${MONTHS[Number(month.slice(5)) - 1]}</small><b>${fmtMoney(total)}</b></div>
        <p class="muted small">Separado de lo personal: no cuenta en tu semana ni en tu presupuesto. Al hacer la foto del ticket, marca "Es de ${esc(biz)}".</p>
        <div class="actions tight">
          <label class="btn small">Foto del ticket<input type="file" accept="image/*" hidden data-receipt data-biz></label>
          ${list.length ? '<button type="button" class="btn small ghost" data-bizexport>Exportar para la gestoría</button>' : ''}
        </div>
      </section>
      <section class="card">
        ${list.length ? list.map((t) => txRow(t, catName)).join('') : '<p class="muted small">Nada este mes.</p>'}
      </section>`;
  }

  if (tab === 'ahorro') {
    const km = klarnaMonths();
    body = `
      ${m.goals.map((g) => {
        const p = goalPlan(g);
        const planned = (m.transfers || []).some((t) => t.goal === g.id) ? plannedBalance(g, today().slice(0, 7)) : null;
        const real = lastRealBalance(g);
        const shown = real ? real.value : p.saved;
        const pct = g.target ? Math.min(100, Math.round((shown / g.target) * 100)) : 0;
        const extra = g.keep && p.saved > g.keep ? p.saved - g.keep : 0;
        return `
        <section class="card goal-card">
          <div class="card-head"><h2>${esc(g.name)}</h2><button type="button" class="link" data-editgoal="${esc(g.id)}">Editar</button></div>
          ${g.locked ? '<p class="muted small">No es dinero disponible: no cuenta en lo que te queda.</p>' : ''}
          <div class="money-hero small"><b>${fmtMoney(shown)}</b>${g.target ? `<small>de ${fm(Number(g.target))}</small>` : g.keep ? `<small>mantener ${fm(g.keep)}</small>` : ''}</div>
          ${g.target ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ''}
          ${planned != null ? `<p class="small goal-compare">Previsto este mes: <b>${fm(planned)}</b>${real ? ` · real (${dm(real.month + '-01').split(' ')[1]}): <b>${fm(real.value)}</b> <span class="${real.value < planned ? 'neg' : 'pos'}">${real.value >= planned ? '+' : '−'}${fm(Math.abs(real.value - planned))}</span>` : ''}</p>` : ''}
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
        }).join('') + '<p class="muted small">Al apuntar un gasto, elige el viaje y se descuenta de su presupuesto.</p>' : '<p class="muted small">Ponle presupuesto propio a cada viaje.</p>'}
      </section>

      <section class="card">
        <div class="card-head"><h2>Lista de deseos</h2><button type="button" class="link" data-newwish>+ Añadir</button></div>
        <p class="muted small">Antes de comprar un capricho, apúntalo aquí y espera 48 horas.</p>
        ${m.wishes.filter((w) => !w.closed).map((w) => {
          const ready = wishReadyAt(w);
          const ok = Date.now() >= ready.getTime();
          const hours = Math.ceil((ready.getTime() - Date.now()) / 3600e3);
          return `<div class="wish">
            <div class="tx-main"><b>${esc(w.name)}</b><small>${w.price ? fm(w.price) + ' · ' : ''}${ok ? 'Ya puedes decidir' : `Espera ${hours} h más`}${/domin/i.test(w.name) ? ' · Los dominios, solo si un cliente o proyecto lo paga' : ''}</small></div>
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
      <div class="top-title"><h1>Dinero</h1><p>${tab === 'semana' && wk ? `Semana del ${dm(wk.start)}` : tab === 'negocio' ? `${esc(biz)} · ${monthName(month)}` : monthName(month)}</p></div>
      ${monthNav ? `<a class="icon-btn" href="${link({ m: shiftMonth(month, 1) })}" aria-label="Mes siguiente">›</a>` : '<span class="icon-btn ghost-btn"></span>'}
    </header>
    <nav class="segmented">${TABS.map((t) => `<a class="${t.id === tab ? 'on' : ''}" href="#/dinero?m=${month}&t=${t.id}">${t.name}</a>`).join('')}</nav>
    ${body}
    <button type="button" class="link-row link money-settings" data-currency>Moneda: ${m.currency}${m.alt ? ` · equivalente en ${m.alt}` : ''} ›</button>
  `;

  view.addEventListener('click', (e) => {
    const t = e.target;
    const nw = t.closest('[data-new]');
    if (nw) return openTx(null, nw.dataset.new, month);
    if (t.closest('[data-statement]') || t.closest('[data-receipt]')) return;
    const tx = t.closest('[data-tx]');
    if (tx) return openTx(m.tx.find((x) => x.id === tx.dataset.tx), null, month);
    if (t.closest('[data-budget]')) return openBudget();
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
    if (t.closest('[data-bizexport]')) return exportBusiness(month);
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
      return openReceipt(file, { business: rc.hasAttribute('data-biz') });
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
  const months = [...new Set(items.map((x) => x.date.slice(0, 7)))].sort();
  const total = (type) => items.filter((x) => x.on && x.type === type).reduce((a, x) => a + x.amount, 0);
  const catOpts = (sel) => m.categories.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');

  const { node, close } = sheet(`
    <h2>Revisa el extracto</h2>
    <p class="muted small">${items.length} movimientos${months.length ? `, de ${monthName(months[0])}${months.length > 1 ? ` a ${monthName(months[months.length - 1])}` : ''}` : ''}. Los traspasos entre tus cuentas y las devoluciones salen sin marcar. Quita lo que no quieras y corrige la categoría si hace falta: la recordaré para la próxima vez.</p>
    <p class="import-totals" data-totals></p>
    <div class="import-list">
      ${items.map((x) => `
        <div class="import-row ${x.on ? '' : 'off'}" data-row="${x.i}">
          <label class="check"><input type="checkbox" data-on="${x.i}" ${x.on ? 'checked' : ''}><span class="box"></span></label>
          <div class="import-main">
            <b>${esc(x.text)}</b>
            <small>${Number(x.date.slice(8))}/${Number(x.date.slice(5, 7))}${x.dup ? ' · ya estaba apuntado' : x.transfer ? ' · traspaso entre tus cuentas' : x.refund ? ' · devolución, no es un ingreso' : ''}</small>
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
  const defDate = today().startsWith(month) ? today() : `${month}-01`;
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
      ${m.businessName ? `<label class="check toggle-line"><input type="checkbox" data-f="business" ${tx.business ? 'checked' : ''}><span class="box"></span><span>Es de ${esc(m.businessName)}</span></label>` : ''}` : ''}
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
      const b = node.querySelector('[data-f="business"]');
      if (b) tx.business = b.checked || undefined;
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

function openWeekly() {
  const m = money();
  const { node, close } = sheet(`
    <h2>Tope semanal</h2>
    <p class="muted small">Lo que quieres gastar a la semana en las categorías del día a día. Las semanas empiezan el día que cobras (el último día laborable del mes) y lo que sobra o falta pasa a la siguiente.</p>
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
    m.since ||= today().slice(0, 7);
    save(); close(); rerender();
  });
}

function openTransfers() {
  const m = money();
  const gOpts = (sel) => `<option value="">—</option>${m.goals.map((g) => `<option value="${esc(g.id)}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}`;
  const { node, close } = sheet(`
    <h2>Transferencias</h2>
    <p class="muted small">Automáticas (cada mes, el último día laborable) o de una sola vez. Si van a una meta o bote, al marcarlas como hechas se suman a ese ahorro.</p>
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
    <p class="muted small">Dentro de 48 horas te dejo decidir si lo compras.</p>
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
  const month = today().slice(0, 7);
  const { node, close } = sheet(`
    <h2>Saldo real de ${esc(g.name)}</h2>
    <p class="muted small">Mira cuánto hay hoy en la cuenta y apúntalo. Lo comparo con lo previsto.</p>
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

function exportBusiness(month) {
  const m = money();
  const rows = m.tx.filter((t) => t.business && t.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
  const csv = ['Fecha;Concepto;Tienda;Importe;Ticket', ...rows.map((t) => [t.date, (t.note || '').replace(/;/g, ','), (t.store || '').replace(/;/g, ','), String(t.type === 'gasto' ? t.amount : -t.amount).replace('.', ','), t.photo ? 'sí' : 'no'].join(';'))].join('\n');
  shareFile(new Blob([csv], { type: 'text/csv' }), `${(m.businessName || 'negocio').replace(/\s+/g, '-').toLowerCase()}-${month}.csv`, `${m.businessName || 'Negocio'} ${month}`);
}
