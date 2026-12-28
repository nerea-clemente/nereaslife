import { state, getCycleDay, peekCycleDay, save } from '../store.js';
import { today, iso, parse, addDays, diffDays, longDate, shortDate, MONTHS, WEEKDAYS_SHORT } from '../dates.js';
import { stats, infoFor, predictions, FLOWS, SYMPTOMS } from '../cycle.js';
import { esc, chips, bind } from '../ui.js';

export function renderCycle(view, params) {
  const t = today();
  const selected = params.get('d') || t;
  const monthParam = params.get('m') || selected.slice(0, 7);
  const [y, m] = monthParam.split('-').map(Number);

  const draw = () => {
    const s = stats();
    const info = infoFor(t, s);
    const pred = predictions(s);
    const sel = peekCycleDay(selected) || { flow: null, symptoms: [] };

    let summary;
    if (!info) {
      summary = `<p>Toca en el calendario el primer día de tu última regla y marca cómo ha sido. A partir de ahí calculo el día del ciclo y la próxima regla.</p>`;
    } else {
      const daysTo = diffDays(info.nextStart, t);
      const next = info.irregular
        ? (info.overAverage
          ? `Llevas más días que tu media (${s.cycleLength}). En tu historial hay ciclos de hasta ${s.longest} días.`
          : `Fecha orientativa: hacia el ${shortDate(info.nextStart)}. Tus ciclos van de ${s.shortest} a ${s.longest} días.`)
        : info.late > 0
        ? `La regla se retrasa ${info.late} ${info.late === 1 ? 'día' : 'días'}`
        : daysTo === 0 ? 'La regla podría venir hoy'
        : `Próxima regla en unos ${daysTo} días <small>(${shortDate(info.nextStart)})</small>`;
      summary = `
        <div class="big-day"><span>${info.day}</span><small>día del ciclo</small></div>
        <div class="summary-text">
          <p class="phase-name">${info.phase.name}</p>
          <p>${next}</p>
        </div>`;
    }

    // Calendario del mes (empieza en lunes).
    const first = new Date(y, m - 1, 1);
    const lead = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(y, m, 0).getDate();
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<span class="cal-cell empty"></span>';
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = iso(new Date(y, m - 1, d));
      const c = state.cycle.days[ds];
      const cls = ['cal-cell'];
      if (c?.flow) cls.push(`flow-${c.flow}`);
      else if (pred.predicted.has(ds) && ds > t) cls.push('predicted');
      else if (pred.ovulation.has(ds)) cls.push('ovulation');
      else if (pred.fertile.has(ds)) cls.push('fertile');
      if (ds === t) cls.push('today');
      if (ds === selected) cls.push('selected');
      const dot = c?.symptoms?.length ? '<i class="dot"></i>' : '';
      cells += `<button type="button" class="${cls.join(' ')}" data-day="${ds}">${d}${dot}</button>`;
    }

    const prevM = iso(new Date(y, m - 2, 1)).slice(0, 7);
    const nextM = iso(new Date(y, m, 1)).slice(0, 7);

    view.innerHTML = `
      <header class="top">
        <div class="top-title left"><h1>Ciclo</h1></div>
      </header>

      <section class="card cycle-summary">${summary}</section>

      <section class="card">
        <div class="cal-head">
          <button type="button" class="icon-btn" data-month="${prevM}" aria-label="Mes anterior">‹</button>
          <h2>${MONTHS[m - 1][0].toUpperCase() + MONTHS[m - 1].slice(1)} ${y}</h2>
          <button type="button" class="icon-btn" data-month="${nextM}" aria-label="Mes siguiente">›</button>
        </div>
        <div class="cal-grid weekdays">${WEEKDAYS_SHORT.map((w) => `<span>${w}</span>`).join('')}</div>
        <div class="cal-grid">${cells}</div>
        <div class="legend">
          <span><i class="lg flow"></i>Regla</span>
          <span><i class="lg predicted"></i>Prevista</span>
          ${s.irregular ? '' : '<span><i class="lg fertile"></i>Ventana fértil</span>'}
          ${s.irregular ? '' : '<span><i class="lg ovulation"></i>Ovulación</span>'}
        </div>
      </section>

      <section class="card" id="day-panel">
        <h2>${longDate(selected)}</h2>
        <div class="row-label">Regla</div>
        ${chips('flow', FLOWS.map((f) => ({ value: f.id, label: f.name })), sel.flow, { scope: 'cycle' })}
        <div class="row-label">Síntomas</div>
        ${chips('symptoms', SYMPTOMS.map((x) => ({ value: x, label: x })), sel.symptoms, { scope: 'cycle', multi: true })}
        <a class="link-row" href="#/hoy?d=${selected}">Abrir el diario de este día ›</a>
      </section>

      <section class="card">
        <h2>Tus datos</h2>
        <div class="stats">
          <div><b>${s.cycleLength}</b><small>días de ciclo ${s.fromData ? 'de media' : '(por defecto)'}</small></div>
          <div><b>${s.typical ?? '—'}</b><small>días, lo más habitual</small></div>
          <div><b>${s.periodLength}</b><small>días de regla</small></div>
          <div><b>${s.shortest ?? '—'}</b><small>ciclo más corto</small></div>
          <div><b>${s.longest ?? '—'}</b><small>ciclo más largo</small></div>
          <div><b>${s.starts.length}</b><small>reglas registradas</small></div>
        </div>
        <p class="muted small">${s.irregular
          ? 'Tus ciclos varían mucho entre sí, así que la media cuenta todos pero la fecha de la próxima regla es solo orientativa. No muestro ventana fértil porque con ciclos irregulares no sería fiable.'
          : 'Las previsiones son una estimación a partir de todos tus ciclos anteriores.'}</p>
        ${s.starts.length ? `<div class="history">${s.starts.slice().reverse().slice(0, 24).map((d, i, arr) => {
          const next = i === 0 ? null : arr[i - 1];
          return `<div><span>${shortDate(d)} ${parse(d).getFullYear()}</span><span>${next ? `${diffDays(next, d)} días` : 'ciclo actual'}</span></div>`;
        }).join('')}</div>` : ''}
      </section>
    `;
  };

  draw();

  bind(view, { cycle: () => getCycleDay(selected) }, (node) => {
    if (node.dataset.chip === 'flow' || node.dataset.chip === 'symptoms') {
      // Redibuja manteniendo el scroll para que el calendario refleje el cambio.
      const y0 = window.scrollY;
      draw();
      window.scrollTo(0, y0);
    }
  });

  view.addEventListener('click', (e) => {
    const day = e.target.closest('[data-day]');
    if (day) {
      location.hash = `#/ciclo?d=${day.dataset.day}&m=${monthParam}`;
      return;
    }
    const mo = e.target.closest('[data-month]');
    if (mo) location.hash = `#/ciclo?d=${selected}&m=${mo.dataset.month}`;
  });
}
