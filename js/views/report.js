import { today, addDays, rangeLabel, parse, MONTHS } from '../dates.js';
import { shareFile, toast } from '../ui.js';
import { summarize, buildReport } from '../pdf.js';

// Por defecto: los últimos 7 días hasta hoy (si es viernes, de sábado a viernes).
export function renderReport(view, params) {
  let to = params.get('to') || today();
  let from = params.get('from') || addDays(to, -6);
  let pending = null;
  let withPhotos = true;
  const fmt = (n, d = 1) => (n == null ? '—' : n.toLocaleString('es-ES', { maximumFractionDigits: d }));

  const draw = () => {
    const s = summarize(from, to);
    view.innerHTML = `
      <header class="top"><div class="top-title left"><h1>Tu <em>informe</em></h1><p>Para mandar a tu coach</p></div></header>

      <section class="card">
        <h2>Fechas</h2>
        <div class="range">
          <label>Desde<input type="date" class="field" id="from" value="${from}" max="${to}"></label>
          <label>Hasta<input type="date" class="field" id="to" value="${to}" min="${from}"></label>
        </div>
        <div class="chips">
          <button type="button" class="chip" data-preset="7">Últimos 7 días</button>
          <button type="button" class="chip" data-preset="week">Esta semana (L–D)</button>
          <button type="button" class="chip" data-preset="prevweek">Semana pasada</button>
        </div>
      </section>

      <section class="card">
        <h2>Resumen · ${rangeLabel(from, to)}</h2>
        <div class="stats">
          <div><b>${s.logged}/${s.total}</b><small>días apuntados</small></div>
          <div><b>${s.sleep == null ? '—' : fmt(s.sleep) + ' h'}</b><small>sueño medio</small></div>
          <div><b>${s.stress == null ? '—' : fmt(s.stress)}</b><small>estrés medio</small></div>
          <div><b>${s.steps == null ? '—' : fmt(Math.round(s.steps), 0)}</b><small>pasos medios</small></div>
          <div><b>${s.gym}</b><small>días de gimnasio</small></div>
          <div><b>${s.suppPct == null ? '—' : s.suppPct + ' %'}</b><small>suplementos tomados</small></div>
        </div>
      </section>

      <label class="check card-check">
        <input type="checkbox" id="withphotos" ${withPhotos ? 'checked' : ''}>
        <span class="box"></span>
        <span>Incluir las fotos de las comidas</span>
      </label>
      <button type="button" class="btn block big" data-pdf>Crear PDF y compartir</button>
      <p class="muted small center">Se abre el menú de compartir del iPhone: elige WhatsApp, Mail o Guardar en Archivos.</p>
    `;
  };

  draw();

  view.addEventListener('change', (e) => {
    if (e.target.id === 'withphotos') { withPhotos = e.target.checked; return; }
    if (e.target.id === 'from') from = e.target.value || from;
    if (e.target.id === 'to') to = e.target.value || to;
    if (from > to) [from, to] = [to, from];
    draw();
  });

  view.addEventListener('click', async (e) => {
    const p = e.target.closest('[data-preset]');
    if (p) {
      const t = today();
      const wd = (parse(t).getDay() + 6) % 7;
      if (p.dataset.preset === '7') { to = t; from = addDays(t, -6); }
      if (p.dataset.preset === 'week') { from = addDays(t, -wd); to = addDays(from, 6); }
      if (p.dataset.preset === 'prevweek') { from = addDays(t, -wd - 7); to = addDays(from, 6); }
      draw();
      return;
    }
    const again = e.target.closest('[data-share]');
    if (again && pending) {
      await shareFile(pending.blob, pending.name, 'Diario de nutrición');
      return;
    }
    const btn = e.target.closest('[data-pdf]');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Creando PDF…';
      try {
        const blob = await buildReport(from, to, { photos: withPhotos });
        const a = parse(from), b = parse(to);
        const name = `diario-${a.getDate()}-${b.getDate()}-${MONTHS[b.getMonth()].slice(0, 3)}.pdf`;
        const r = await shareFile(blob, name, 'Diario de nutrición');
        if (r === 'downloaded') toast('PDF descargado');
        if (r === 'needs-tap') {
          pending = { blob, name };
          btn.insertAdjacentHTML('afterend', '<button type="button" class="btn block big ghost" data-share>Compartir PDF</button>');
        }
      } catch (err) {
        console.error(err);
        alert('No se ha podido crear el PDF: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Crear PDF y compartir';
      }
    }
  });
}
