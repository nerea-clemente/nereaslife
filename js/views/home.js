import { state, peekDay, MENU_SLOTS } from '../store.js';
import { today, longDate, diffDays, iso } from '../dates.js';
import { infoFor } from '../cycle.js';
import { peekYear, getYear, getMonth, goalStats, defaultPlanYear, isFirstSunday, MONTHS_CAP } from '../plan.js';
import { plannedMeals } from './today.js';
import { esc, bind } from '../ui.js';
import { photoURL } from '../photos.js';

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
  const heroId = PY?.vision?.find((v) => v.type === 'photo')?.id;

  // Pasos del mes en curso (del año en curso).
  const thisYear = peekYear(now.getFullYear());
  const month = now.getMonth() + 1;
  const steps = thisYear ? getMonth(thisYear, month).steps.filter((s) => s.text) : [];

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

  view.innerHTML = `
    <header class="home-head">
      <div>
        <h1 class="serif">${greeting()}, <em>${esc(st.name || 'Nerea')}</em></h1>
        <p class="muted">${longDate(t)}</p>
      </div>
      <a class="icon-btn" href="#/ajustes" aria-label="Ajustes">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10 M18 7h2 M4 17h4 M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>
      </a>
    </header>

    ${heroId
      ? `<a class="hero" href="#/ano?y=${planYear}" data-hero="${esc(heroId)}">${word ? `<div class="hero-text"><span>Tu palabra para ${planYear}</span><em>${esc(word)}</em></div>` : ''}</a>`
      : word ? `<a class="word-banner" href="#/ano?y=${planYear}"><span>Tu palabra para ${planYear}</span><em>${esc(word)}</em></a>` : ''}

    ${reminders.join('')}

    <a class="card today-card" href="#/hoy">
      <div class="card-head"><h2>Hoy</h2><span class="link">Abrir diario ›</span></div>
      <div class="mini-stats">
        <div><b>${info ? info.day : '—'}</b><small>${info ? `día del ciclo · ${info.phase.name.split(' ')[0].toLowerCase()}` : 'día del ciclo'}</small></div>
        <div><b>${mealsDone}/4</b><small>comidas</small></div>
        <div><b>${suppsDone}/${supps.length}</b><small>suplementos</small></div>
        <div><b>${day?.steps != null ? day.steps.toLocaleString('es-ES') : '—'}</b><small>pasos</small></div>
      </div>
    </a>

    <section class="card">
      <div class="card-head"><h2>Menú de hoy</h2><a class="link" href="#/menu">Semana ›</a></div>
      ${planned.length
        ? `<div class="menu-today">${planned.map((s) => `<div><span>${s.name}</span><p>${esc(plan[s.id])}</p></div>`).join('')}</div>`
        : `<p class="muted small">No hay menú para hoy. <a class="link" href="#/menu">Añadir el menú de la semana</a></p>`}
    </section>

    ${thisYear ? `
    <section class="card">
      <div class="card-head"><h2>${MONTHS_CAP[month - 1]}</h2><a class="link" href="#/ano?y=${now.getFullYear()}&t=meses&m=${month}">Ver mes ›</a></div>
      ${getMonth(thisYear, month).focus ? `<p class="focus">${esc(getMonth(thisYear, month).focus)}</p>` : ''}
      ${steps.length
        ? steps.map((s) => {
            const i = getMonth(thisYear, month).steps.indexOf(s);
            return `<label class="check ${s.done ? 'done' : ''}"><input type="checkbox" data-bind="months.${month}.steps.${i}.done" ${s.done ? 'checked' : ''}><span class="box"></span><span>${esc(s.text)}</span></label>`;
          }).join('')
        : `<p class="muted small">Aún no hay pasos para este mes.</p>`}
    </section>` : ''}

    ${PY && gs.total ? `
    <a class="card year-card" href="#/ano?y=${planYear}&t=objetivos">
      <div class="card-head"><h2>Objetivos ${planYear}</h2><span class="count">${gs.done} de ${gs.total}</span></div>
      <div class="progress"><i style="width:${Math.round((gs.done / gs.total) * 100)}%"></i></div>
    </a>` : ''}

    <nav class="more-links">
      <a href="#/informe">Informe para tu coach <span>›</span></a>
      <a href="#/ano?y=${planYear}">Mi ${planYear} <span>›</span></a>
      <a href="#/ajustes">Ajustes y copia de seguridad <span>›</span></a>
    </nav>
  `;

  if (heroId) {
    photoURL(heroId).then((url) => {
      const h = view.querySelector('.hero');
      if (url && h) h.style.backgroundImage = `url('${url}')`;
    });
  }

  if (thisYear) {
    bind(view, { day: () => getYear(now.getFullYear()) }, (node) => {
      node.closest('.check')?.classList.toggle('done', node.checked);
    });
  }
}
