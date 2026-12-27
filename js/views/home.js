import { state, peekDay, MENU_SLOTS, flush, uid } from '../store.js';
import { today, longDate, diffDays, iso, addDays, WEEKDAYS_SHORT, weekdayIndex } from '../dates.js';
import { infoFor } from '../cycle.js';
import { peekYear, getYear, getMonth, goalStats, defaultPlanYear, isFirstSunday, MONTHS_CAP } from '../plan.js';
import { plannedMeals } from './today.js';
import { esc, bind, rerender } from '../ui.js';
import { photoURL } from '../photos.js';

const QUOTES = [
  'Las mañanas lentas también cuentan.',
  'Hecho es mejor que perfecto.',
  'Poco a poco también se llega.',
  'Cuidarte también es avanzar.',
  'Hoy basta con hacerlo un poco mejor.',
  'Lo que repites cada día es lo que construyes.',
  'Sin prisa, pero sin pausa.',
];

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'Buenas noches';
  if (h < 13) return 'Buenos días';
  if (h < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

export function renderHome(view) {
  const t = today();
  const now = new Date();
  const st = state.settings;
  const day = peekDay(t);
  const info = infoFor(t);
  const plan = plannedMeals(t);
  const supps = st.supplements;
  const suppsDone = day ? supps.filter((s) => day.supps?.[s.id]).length : 0;
  const mealsDone = day ? MENU_SLOTS.filter((s) => day.meals[s.id]?.text || day.meals[s.id]?.photos?.length).length : 0;

  const planYear = defaultPlanYear();
  const PY = peekYear(planYear);
  const word = PY?.word;
  const gs = goalStats(PY);
  const photos = (PY?.vision || []).filter((v) => v.type === 'photo').slice(0, 3);
  const myQuotes = (PY?.vision || []).filter((v) => v.type === 'quote').map((v) => v.text);
  const pool = myQuotes.length ? myQuotes : QUOTES;
  const quote = pool[Math.floor(Date.now() / 86400000) % pool.length];

  const thisYear = peekYear(now.getFullYear());
  const month = now.getMonth() + 1;
  const monthObj = thisYear ? getMonth(thisYear, month) : null;
  const steps = monthObj ? monthObj.steps.filter((s) => s.text) : [];

  const reminders = [];
  if (now.getDay() === 5) {
    reminders.push(`<a class="reminder" href="#/informe"><div><b>Hoy es viernes</b><span>Crea el PDF de la semana para tu coach</span></div><i>›</i></a>`);
  }
  if (isFirstSunday(now)) {
    reminders.push(`<a class="reminder" href="#/ano?y=${now.getFullYear()}&t=meses&m=${month}"><div><b>Primer domingo del mes</b><span>Media hora para revisar, ajustar y celebrar</span></div><i>›</i></a>`);
  }
  if (!PY || (!PY.word && !gs.total)) {
    reminders.push(`<a class="reminder soft" href="#/ano?y=${planYear}"><div><b>Empieza tu ${planYear}</b><span>Elige tu palabra del año y tus objetivos</span></div><i>›</i></a>`);
  }
  const lastBackup = st.lastBackup ? diffDays(t, iso(new Date(st.lastBackup))) : null;
  if (Object.keys(state.days).length > 3 && (lastBackup == null || lastBackup > 14)) {
    reminders.push(`<a class="reminder soft" href="#/ajustes"><div><b>Haz una copia de seguridad</b><span>${lastBackup == null ? 'Aún no tienes ninguna' : `La última fue hace ${lastBackup} días`}</span></div><i>›</i></a>`);
  }

  const planned = MENU_SLOTS.filter((s) => plan[s.id]);

  // Últimos 7 días de pasos.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(t, i - 6);
    const rec = peekDay(d);
    return { d, steps: rec?.steps ?? null, gym: rec?.gym?.done === true };
  });
  const withSteps = week.filter((w) => w.steps != null);
  const maxSteps = Math.max(10000, ...withSteps.map((w) => w.steps));
  const avgSteps = withSteps.length ? Math.round(withSteps.reduce((a, w) => a + w.steps, 0) / withSteps.length) : null;
  const gymDays = week.filter((w) => w.gym).length;

  const inbox = state.inbox || [];

  view.innerHTML = `
    <section class="banner">
      <div class="banner-top">
        <p>${longDate(t)}</p>
        <a class="banner-btn" href="#/ajustes" aria-label="Ajustes">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10 M18 7h2 M4 17h4 M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>
        </a>
      </div>
      <h1>${greeting()},<br><em>${esc(st.name || 'Nerea')}</em></h1>
      ${word ? `<p class="banner-sub">Tu palabra para ${planYear}: <em>${esc(word)}</em></p>` : `<p class="banner-sub">Cuidándome, un día cada vez.</p>`}
      <div class="banner-row">
        <div class="quote-card"><p>${esc(quote)}</p></div>
        ${photos.length ? `<a class="polaroids" href="#/ano?y=${planYear}">${photos.map((p) => `<span class="polaroid" data-photoid="${esc(p.id)}"></span>`).join('')}</a>` : ''}
      </div>
      <div class="pills">
        <a href="#/hoy">+ Comida</a>
        <a href="#/ciclo">Regla</a>
        <a href="#/menu">Menú</a>
        <a href="#/informe">Informe</a>
        <a href="#/ano?y=${planYear}">Mi ${planYear}</a>
      </div>
    </section>

    <form class="capture" data-capture>
      <input type="text" placeholder="Apunta una idea y ordénala luego" aria-label="Apuntar una idea" enterkeyhint="done">
      <button type="submit" aria-label="Guardar">+</button>
    </form>
    ${inbox.length ? `<div class="inbox">${inbox.slice(0, 6).map((n) => `
      <div class="inbox-item"><span>${esc(n.text)}</span><button type="button" data-delnote="${esc(n.id)}" aria-label="Hecho">×</button></div>`).join('')}</div>` : ''}

    ${reminders.join('')}

    <a class="card" href="#/hoy">
      <div class="card-head"><h2>Tu <em>día</em></h2><span class="link">Abrir diario ›</span></div>
      <div class="mini-stats">
        <div><b>${info ? info.day : '—'}</b><small>${info ? `día del ciclo · ${info.phase.name.split(' ')[0].toLowerCase()}` : 'día del ciclo'}</small></div>
        <div><b>${mealsDone}/4</b><small>comidas</small></div>
        <div><b>${suppsDone}/${supps.length}</b><small>suplementos</small></div>
        <div><b>${day?.steps != null ? (day.steps >= 10000 ? `${(day.steps / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}k` : day.steps.toLocaleString('es-ES')) : '—'}</b><small>pasos</small></div>
      </div>
    </a>

    <section class="card">
      <div class="card-head"><h2>Menú de <em>hoy</em></h2><a class="link" href="#/menu">Semana ›</a></div>
      ${planned.length
        ? `<div class="menu-today">${planned.map((s) => `<div><span class="tag tag-${s.id}">${s.name}</span><p>${esc(plan[s.id])}</p></div>`).join('')}</div>`
        : `<p class="muted small">No hay menú para hoy. <a class="link" href="#/menu">Añadir el menú de la semana</a></p>`}
    </section>

    <section class="card">
      <div class="card-head"><h2>Tu <em>semana</em></h2><span class="count">${avgSteps != null ? `${avgSteps.toLocaleString('es-ES')} pasos de media` : 'Pasos'}</span></div>
      <div class="bars">
        ${week.map((w) => `
          <div class="bar ${w.d === t ? 'is-today' : ''}">
            <div class="bar-track">${w.steps != null ? `<i style="height:${Math.max(4, Math.round((w.steps / maxSteps) * 100))}%"></i>` : '<i class="empty"></i>'}</div>
            <small>${WEEKDAYS_SHORT[weekdayIndex(w.d)]}</small>
            ${w.gym ? '<b class="gym-dot" title="Gimnasio"></b>' : '<b class="gym-dot off"></b>'}
          </div>`).join('')}
      </div>
      <p class="muted small bars-legend"><b class="gym-dot"></b> días de gimnasio: ${gymDays}</p>
    </section>

    ${thisYear ? `
    <section class="card">
      <div class="card-head"><h2>${MONTHS_CAP[month - 1]}</h2><a class="link" href="#/ano?y=${now.getFullYear()}&t=meses&m=${month}">Ver mes ›</a></div>
      ${monthObj.focus ? `<p class="focus">${esc(monthObj.focus)}</p>` : ''}
      ${steps.length
        ? steps.map((s) => {
            const i = monthObj.steps.indexOf(s);
            return `<label class="check ${s.done ? 'done' : ''}"><input type="checkbox" data-bind="months.${month}.steps.${i}.done" ${s.done ? 'checked' : ''}><span class="box"></span><span>${esc(s.text)}</span></label>`;
          }).join('')
        : `<p class="muted small">Aún no hay pasos para este mes.</p>`}
    </section>` : ''}

    ${PY && gs.total ? `
    <a class="card" href="#/ano?y=${planYear}&t=objetivos">
      <div class="card-head"><h2>Objetivos <em>${planYear}</em></h2><span class="count">${gs.done} de ${gs.total}</span></div>
      <div class="progress"><i style="width:${Math.round((gs.done / gs.total) * 100)}%"></i></div>
    </a>` : ''}

    <nav class="more-links">
      <a href="#/informe">Informe para tu coach <span>›</span></a>
      <a href="#/ano?y=${planYear}">Mi ${planYear} <span>›</span></a>
      <a href="#/ajustes">Ajustes y copia de seguridad <span>›</span></a>
    </nav>
  `;

  view.querySelectorAll('[data-photoid]').forEach(async (el) => {
    const url = await photoURL(el.dataset.photoid);
    if (url) el.style.backgroundImage = `url('${url}')`;
  });

  view.querySelector('[data-capture]').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = e.target.querySelector('input');
    const text = input.value.trim();
    if (!text) return;
    state.inbox = [{ id: uid(), text, date: t }, ...(state.inbox || [])];
    flush();
    rerender();
  });

  view.addEventListener('click', (e) => {
    const del = e.target.closest('[data-delnote]');
    if (!del) return;
    state.inbox = (state.inbox || []).filter((n) => n.id !== del.dataset.delnote);
    flush();
    rerender();
  });

  if (thisYear) {
    bind(view, { day: () => getYear(now.getFullYear()) }, (node) => {
      node.closest('.check')?.classList.toggle('done', node.checked);
    });
  }
}
