import { state, peekDay, MENU_SLOTS, flush, uid } from '../store.js';
import { today, longDate, addDays, WEEKDAYS_SHORT, weekdayIndex } from '../dates.js';
import { infoFor } from '../cycle.js';
import { peekYear, getYear, getMonth, goalStats, defaultPlanYear, isFirstSunday, MONTHS_CAP } from '../plan.js';
import { plannedMeals } from './today.js';
import { esc, bind, rerender } from '../ui.js';
import { habitsHtml, bindHabits } from '../habits.js';
import { routineHtml, bindRoutine, hasRoutine } from '../routine.js';
import { forMeCardHtml, bindForMe, hasForMe } from './forme.js';
import { activeChallenges, upcomingChallenges, challengeCardHtml, upcomingCardHtml, bindChallenges } from './challenge.js';
import { upcoming, whenLabel } from './agenda.js';
import { money, monthSummary, fmtMoney } from '../money.js';
import { weekState } from '../budget.js';
import { finMonthOf } from '../finmonth.js';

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
    reminders.push(`<a class="reminder" href="#/ano?y=${planYear}"><div><b>Empieza tu ${planYear}</b><span>Elige tu palabra del año y tus objetivos</span></div><i>›</i></a>`);
  }

  const planned = MENU_SLOTS.filter((s) => plan[s.id]);

  // Últimos 7 días de pasos.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(t, i - 6);
    const rec = peekDay(d);
    return { d, steps: rec?.steps ?? null, gym: rec?.gym?.done === true };
  });
  const withSteps = week.filter((w) => w.steps != null);
  const goal = 10000;
  const maxSteps = Math.max(goal, ...withSteps.map((w) => w.steps));
  const avgSteps = withSteps.length ? Math.round(withSteps.reduce((a, w) => a + w.steps, 0) / withSteps.length) : null;
  const gymDays = week.filter((w) => w.gym).length;
  const fmtSteps = (n) => n.toLocaleString('es-ES', { useGrouping: 'always' });

  const inbox = state.inbox || [];
  const soon = upcoming(14).slice(0, 3);
  const mon = money();
  const ms = monthSummary(finMonthOf(t));
  const showMoney = ms.tx.length > 0 || ms.budget > 0;
  const wk = weekState();
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

  view.innerHTML = `
    <section class="banner">
      <div class="banner-top">
        <p>${longDate(t)}</p>
      </div>
      <h1>${greeting()}, ${esc(st.name || 'Nerea')}</h1>
      <p class="banner-quote">${esc(quote)}</p>
    </section>

    <a class="summary" href="#/hoy">
      <div class="summary-head"><h2>Hoy</h2><span class="link">Abrir diario ›</span></div>
      <div class="mini-stats">
        <div><b>${info ? info.day : '—'}</b><small>${info && !info.irregular ? `día del ciclo, ${info.phase.name.split(' ')[0].toLowerCase()}` : 'día del ciclo'}</small></div>
        <div><b>${mealsDone}/4</b><small>comidas</small></div>
        <div><b>${suppsDone}/${supps.length}</b><small>suplementos</small></div>
        <div><b>${day?.steps != null ? fmtSteps(day.steps) : '—'}</b><small>pasos</small></div>
      </div>
    </a>

    <nav class="quick" aria-label="Accesos rápidos">
      <a href="#/menu">${icon('<path d="M4 12h16a8 8 0 0 1-16 0z M8 8c0-2 2-2 2-4 M13 8c0-2 2-2 2-4"/>')}Menú</a>
      <a href="#/compra">${icon('<path d="M5 8h14l-1.5 12h-11z M9 8V6a3 3 0 0 1 6 0v2"/>')}Compra</a>
      <a href="#/patrones">${icon('<path d="M4 19h16 M7 16V11 M12 16V6 M17 16v-3"/>')}Patrones</a>
      <a href="#/ciclo">${icon('<path d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z"/>')}Ciclo</a>
      <a href="#/ano?y=${planYear}">${icon('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>')}Mi ${planYear}</a>
    </nav>

    ${soon.length ? `
    <a class="card" href="#/agenda">
      <div class="card-head"><h2>Próximo</h2><span class="link">Agenda ›</span></div>
      ${soon.map((e) => `<div class="soon"><span>${whenLabel(e.on)}</span><p>${e.time ? `${e.time} | ` : ''}${esc(e.title)}</p></div>`).join('')}
    </a>` : ''}

    <section class="card">
      <form class="capture" data-capture>
        <input type="text" placeholder="Apunta una idea…" aria-label="Apuntar una idea" enterkeyhint="done">
        <button type="submit" aria-label="Guardar">+</button>
      </form>
      ${inbox.length ? `<div class="inbox">${inbox.slice(0, 6).map((n) => `
        <div class="inbox-item"><button type="button" data-delnote="${esc(n.id)}" aria-label="Hecho"></button><span>${esc(n.text)}</span></div>`).join('')}</div>` : ''}
    </section>

    ${reminders.join('')}

    <section class="card">
      <div class="card-head"><h2>Menú de hoy</h2><a class="link" href="#/menu">Semana ›</a></div>
      ${planned.length
        ? `<div class="menu-today">${planned.map((s) => `<div><span>${s.name}</span><p>${esc(plan[s.id])}</p></div>`).join('')}</div>`
        : `<p class="muted small">No hay menú para hoy. <a class="link" href="#/menu">Añadir el menú de la semana</a></p>`}
    </section>

    ${wk ? `
    <a class="card week-hero home ${wk.status}" href="#/dinero?t=semana">
      <small>Te quedan esta semana</small>
      <b>${fmtMoney(wk.left, { alt: false })}</b>
      <div class="progress"><i style="width:${Math.max(0, Math.min(100, Math.round((wk.left / Math.max(1, wk.budget + wk.carry)) * 100)))}%"></i></div>
      <p class="small">${wk.status === 'red' ? 'Te has pasado: se resta de la semana que viene.' : `Hasta el ${Number(wk.end.slice(8))}/${Number(wk.end.slice(5, 7))} | gastado ${fmtMoney(wk.spent, { alt: false })}`}</p>
    </a>` : showMoney ? `
    <a class="card" href="#/dinero">
      <div class="card-head"><h2>Dinero</h2><span class="link">Ver mes ›</span></div>
      <div class="mini-stats three">
        <div><b>${fmtMoney(ms.spent, { alt: false })}</b><small>gastado</small></div>
        <div><b>${ms.budget ? fmtMoney(Math.max(0, ms.budget - ms.spent), { alt: false }) : '—'}</b><small>queda del presupuesto</small></div>
        <div><b>${fmtMoney(ms.saved, { alt: false })}</b><small>ahorrado</small></div>
      </div>
      ${ms.budget ? `<div class="progress ${ms.spent > ms.budget ? 'over' : ''}" style="margin-top:16px"><i style="width:${Math.min(100, Math.round((ms.spent / ms.budget) * 100))}%"></i></div>` : ''}
    </a>` : ''}

    ${activeChallenges(t).map((c) => challengeCardHtml(c, t)).join('')}
    ${upcomingChallenges(t).map((c) => upcomingCardHtml(c, t)).join('')}

    ${hasRoutine() ? routineHtml(t) : ''}

    ${hasForMe() ? forMeCardHtml(t) : ''}

    ${(st.habits || []).length ? `
    <section class="card">
      <div class="card-head"><h2>Hábitos</h2></div>
      ${habitsHtml(t)}
    </section>` : ''}

    <section class="card">
      <div class="card-head"><h2>Esta semana</h2><span class="count">${avgSteps != null ? `${fmtSteps(avgSteps)} pasos de media` : ''}</span></div>
      <div class="bars" data-goal="${fmtSteps(goal)}">
        ${week.map((w) => `
          <div class="bar ${w.d === t ? 'is-today' : ''}">
            <div class="bar-track">${w.steps != null ? `<i class="${w.steps >= goal ? 'met' : ''}" style="height:${Math.max(2, Math.round((w.steps / maxSteps) * 100))}%"></i>` : '<i class="empty"></i>'}</div>
            <small>${WEEKDAYS_SHORT[weekdayIndex(w.d)]}</small>
            <b class="gym-dot ${w.gym ? '' : 'off'}"></b>
          </div>`).join('')}
      </div>
      <p class="muted small bars-legend"><span><i class="legend-key"></i>10.000 o más</span><span><i class="legend-key low"></i>Menos</span><span><b class="gym-dot"></b>Gimnasio: ${gymDays} ${gymDays === 1 ? 'día' : 'días'}</span></p>
    </section>

    ${PY && gs.total ? `
    <a class="card" href="#/ano?y=${planYear}&t=objetivos">
      <div class="card-head"><h2>Objetivos ${planYear}</h2><span class="count">${gs.done} de ${gs.total}</span></div>
      <div class="progress"><i style="width:${Math.round((gs.done / gs.total) * 100)}%"></i></div>
    </a>` : ''}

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

    <nav class="more-links">
      <a href="#/informe">Informe para tu coach <span>›</span></a>
      <a href="#/ano?y=${planYear}">Mi ${planYear} <span>›</span></a>
    </nav>
  `;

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

  bindHabits(view);
  bindRoutine(view);
  bindForMe(view);
  bindChallenges(view);

  if (thisYear) {
    bind(view, { day: () => getYear(now.getFullYear()) }, (node) => {
      node.closest('.check')?.classList.toggle('done', node.checked);
    });
  }
}
