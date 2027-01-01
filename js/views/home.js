import { state, peekDay, getDay, save, MENU_SLOTS, flush, uid } from '../store.js';
import { today, longDate, addDays, mondayOf, WEEKDAYS_SHORT, weekdayIndex } from '../dates.js';
import { infoFor } from '../cycle.js';
import { peekYear, getYear, getMonth, goalStats, defaultPlanYear, isFirstSunday, MONTHS_CAP } from '../plan.js';
import { plannedMeals } from './today.js';
import { esc, bind, rerender, sheet, toast } from '../ui.js';
import { habitsHtml, bindHabits } from '../habits.js';
import { routineHtml, bindRoutine, hasRoutine, isSlowDay, slowListHtml, setSlowDay } from '../routine.js';
import { forMeCardHtml, bindForMe, hasForMe } from './forme.js';
import { activeChallenges, upcomingChallenges, challengeHomeHtml, upcomingCardHtml, bindChallenges } from './challenge.js';
import { sortedMemories, fillThumbs } from '../memories.js';
import { defaultEditMonth, monthStats, peekEdit } from './edit.js';
import { MONTHS } from '../dates.js';
import { polaroidHtml, bindAddMemory, cameraSvg } from './memories.js';
import { upcoming, whenLabel } from './agenda.js';
import { money, monthSummary, fmtMoney } from '../money.js';
import { weekState } from '../budget.js';
import { finMonthOf } from '../finmonth.js';

const QUOTES = [
  'More living, less overthinking.',
  'A life to live, not just a life to organise.',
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

  // ---------- Slow day: solo lo básico ----------
  if (isSlowDay(t)) {
    const w = day?.water || 0;
    const ml = Number(st.bottleMl) || 750;
    view.innerHTML = `
      <header class="home-head"><span class="wordmark">nerea's life.</span><span class="hand">Slow day</span></header>
      <section class="slow">
        <span class="page-doodle lavender">${MOON}</span>
        <h1>Hoy, despacio.</h1>
        <p>Con esto basta. Lo que no hagas no se acumula para mañana.</p>
        <div class="slow-card">${slowListHtml(t)}</div>
        <div class="tiles">
          <div class="tile lavender-soft">
            <div class="tile-top">${DROP}<button type="button" class="tile-plus" data-water-home="0.5" aria-label="Añadir media owala">+</button></div>
            <span><b>${fmtL((w * ml) / 1000)}</b><small>de agua</small></span>
          </div>
          <label class="tile lavender-soft">
            <div class="tile-top">${cameraSvg}</div>
            <span><b>Añadir</b><small>una foto</small></span>
            <input type="file" accept="image/*" hidden data-memadd="gallery">
          </label>
        </div>
        <p class="muted small">El reto, el dinero y lo demás siguen ahí, sin cambios. Hoy no te los enseño.</p>
        <button type="button" class="btn ghost block" data-slow="off">Volver al día normal</button>
      </section>`;
    bindRoutine(view);
    bindAddMemory(view);
    bindHomeQuick(view, t);
    return;
  }

  const monday = mondayOf(t);
  let gymWeek = 0;
  for (let d = monday; d <= t; d = addDays(d, 1)) if (peekDay(d)?.gym?.done === true) gymWeek++;
  const water = day?.water || 0;
  const ml = Number(st.bottleMl) || 750;
  const waterGoalL = ((Number(st.waterGoal) || 3) * ml) / 1000;
  const sleepH = day?.sleep?.hours;
  const latest = sortedMemories().slice(0, 2);
  const active = activeChallenges(t);
  const next = upcomingChallenges(t);

  view.innerHTML = `
    <header class="home-head">
      <span class="wordmark">nerea's life.</span>
      <a class="icon-btn" href="#/agenda" aria-label="Agenda">${icon('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16 M8 3v4 M16 3v4"/>')}</a>
    </header>

    <section class="hello">
      <p>${longDate(t)}</p>
      <h1>Hello, lovely life!</h1>
      <p class="hand">${esc(quote)}</p>
      <span class="hello-sun">${SUN}</span>
    </section>

    ${active.map((c) => challengeHomeHtml(c, t)).join('')}
    ${next.map((c) => upcomingCardHtml(c, t)).join('')}

    <section class="tiles" aria-label="Hoy">
      <button type="button" class="tile matcha" data-log="steps">
        <div class="tile-top">${STEPS}</div>
        <span><b>${day?.steps != null ? fmtSteps(day.steps) : '—'}</b><small>de ${fmtSteps(goal)} pasos</small></span>
      </button>
      <div class="tile matcha-soft">
        <div class="tile-top">${DROP}<button type="button" class="tile-plus" data-water-home="0.5" aria-label="Añadir media owala">+</button></div>
        <span><b>${fmtL((water * ml) / 1000)}</b><small>de ${fmtL(waterGoalL)} | ${fmtN(water)} ${water === 1 ? 'owala' : 'owalas'}</small></span>
      </div>
      <a class="tile matcha" href="#/hoy">
        <div class="tile-top">${DUMBBELL}</div>
        <span><b>${gymWeek} de 3</b><small>entrenos esta semana</small></span>
      </a>
      <button type="button" class="tile matcha-soft" data-log="sleep">
        <div class="tile-top">${MOON}</div>
        <span><b>${sleepH != null ? `${fmtN(sleepH)} h` : '—'}</b><small>dormidas anoche</small></span>
      </button>
    </section>

    <div class="pills">
      <a class="pill" href="#/hoy">Comidas <b>${mealsDone} de 4</b></a>
      <a class="pill" href="#/hoy">Suplementos <b>${suppsDone} de ${supps.length}</b></a>
      ${info ? `<a class="pill lavender" href="#/ciclo">Ciclo, día ${info.day}</a>` : ''}
    </div>

    ${wk ? `
    <a class="money-tile ${wk.status}" href="#/dinero?t=semana">
      <span><small>Te quedan esta semana</small><b>${fmtMoney(wk.left, { alt: false })}</b></span>
      <span class="small">${wk.status === 'red' ? 'Te has pasado ›' : `Hasta el ${Number(wk.end.slice(8))}/${Number(wk.end.slice(5, 7))} ›`}</span>
    </a>` : showMoney ? `
    <a class="money-tile" href="#/dinero">
      <span><small>Gastado este mes</small><b>${fmtMoney(ms.spent, { alt: false })}</b></span>
      <span class="small">${ms.budget ? `quedan ${fmtMoney(Math.max(0, ms.budget - ms.spent), { alt: false })} ›` : '›'}</span>
    </a>` : ''}

    ${(() => {
      const em = defaultEditMonth(t);
      if (Number(t.slice(8)) > 7 || peekEdit(em)?.savedAt || !monthStats(em).length) return '';
      return `<a class="area butter edit-nudge" href="#/edit?m=${em}"><span class="hand">The Monthly Edit</span><b>Tu ${MONTHS[Number(em.slice(5)) - 1]} está listo</b><span class="small">Elige las fotos, escribe cómo fue y guárdalo ›</span></a>`;
    })()}

    <section class="lately">
      <div class="card-head"><h2>Life lately</h2><a class="link" href="#/memorias">Ver todo ›</a></div>
      <div class="lately-row">
        ${latest.map((m, i) => polaroidHtml(m, i)).join('')}
        <label class="lately-add">${cameraSvg}<span>Añadir foto</span><input type="file" accept="image/*" hidden data-memadd="gallery"></label>
      </div>
    </section>

    ${reminders.join('')}

    ${soon.length ? `
    <a class="card" href="#/agenda">
      <div class="card-head"><h2>Próximo</h2><span class="link">Agenda ›</span></div>
      ${soon.map((e) => `<div class="soon"><span>${whenLabel(e.on)}</span><p>${e.time ? `${e.time} | ` : ''}${esc(e.title)}</p></div>`).join('')}
    </a>` : ''}

    ${hasRoutine() ? routineHtml(t) : ''}

    ${hasForMe() ? forMeCardHtml(t) : ''}

    <section class="card">
      <div class="card-head"><h2>Menú de hoy</h2><a class="link" href="#/menu">Semana ›</a></div>
      ${planned.length
        ? `<div class="menu-today">${planned.map((s) => `<div><span>${s.name}</span><p>${esc(plan[s.id])}</p></div>`).join('')}</div>`
        : `<p class="muted small">No hay menú para hoy. <a class="link" href="#/menu">Añadir el menú de la semana</a></p>`}
    </section>

    <section class="card">
      <form class="capture" data-capture>
        <input type="text" placeholder="Apunta una idea…" aria-label="Apuntar una idea" enterkeyhint="done">
        <button type="submit" aria-label="Guardar">+</button>
      </form>
      ${inbox.length ? `<div class="inbox">${inbox.slice(0, 6).map((n) => `
        <div class="inbox-item"><button type="button" data-delnote="${esc(n.id)}" aria-label="Hecho"></button><span>${esc(n.text)}</span></div>`).join('')}</div>` : ''}
    </section>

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

    <nav class="quick" aria-label="Accesos rápidos">
      <a href="#/menu"><span>${icon('<circle cx="12" cy="13" r="7"/><path d="M4 4v5 M7 4v5 M5.5 9v11"/>')}</span>Menú</a>
      <a href="#/compra"><span>${icon('<path d="M4 8h16l-2 12H6z M9 8c0-4 6-4 6 0"/>')}</span>Compra</a>
      <a href="#/ciclo"><span>${icon('<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" class="fill-lav"/>')}</span>Ciclo</a>
      <a href="#/ano?y=${planYear}"><span>${icon('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>')}</span>Mi ${planYear}</a>
    </nav>

    <button type="button" class="slow-toggle" data-slow="on">${MOON}<span><b>¿Hoy vas despacio?</b><small>Activa el slow day y solo verás lo básico</small></span></button>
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
  bindAddMemory(view);
  bindHomeQuick(view, t);
  fillThumbs(view);

  if (thisYear) {
    bind(view, { day: () => getYear(now.getFullYear()) }, (node) => {
      node.closest('.check')?.classList.toggle('done', node.checked);
    });
  }
}

// ---------- Apuntar desde Inicio ----------

const fmtN = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 1 });
const fmtL = (l) => `${fmtN(Math.round(l * 10) / 10)} L`;

function bindHomeQuick(view, t) {
  view.addEventListener('click', (e) => {
    const w = e.target.closest('[data-water-home]');
    if (w) {
      const day = getDay(t);
      day.water = Math.max(0, Math.round(((day.water || 0) + Number(w.dataset.waterHome)) * 2) / 2);
      save(); rerender(); return;
    }
    const slow = e.target.closest('[data-slow]');
    if (slow) { setSlowDay(t, slow.dataset.slow === 'on'); rerender(false); return; }
    const log = e.target.closest('[data-log]');
    if (log) openLog(log.dataset.log, t);
  });
}

function openLog(kind, t) {
  const day = peekDay(t);
  const steps = kind === 'steps';
  const value = steps ? day?.steps : day?.sleep?.hours;
  const { node, close } = sheet(`
    <h2>${steps ? 'Pasos de hoy' : 'Horas dormidas anoche'}</h2>
    <form data-logform>
      <input class="field" type="number" inputmode="${steps ? 'numeric' : 'decimal'}" step="${steps ? 1 : 0.5}" min="0" max="${steps ? 100000 : 16}"
        value="${value ?? ''}" placeholder="${steps ? '8000' : '7,5'}" aria-label="${steps ? 'Pasos' : 'Horas'}" autofocus>
      ${steps ? `<div class="actions tight" style="margin-top:10px">
        <a class="btn small ghost" href="shortcuts://run-shortcut?name=${encodeURIComponent('Pasos Nereas')}">Traer de Salud</a>
        <button type="button" class="btn small ghost" data-paste>Pegar pasos</button>
      </div>` : ''}
      <div class="actions" style="margin-top:16px"><button type="submit" class="btn">Guardar</button></div>
    </form>`);
  node.querySelector('[data-paste]')?.addEventListener('click', () => {
    navigator.clipboard?.readText?.().then((txt) => {
      const n = Number(String(txt).replace(/[^\d]/g, ''));
      if (!n || n > 200000) return toast('No hay pasos copiados');
      node.querySelector('input').value = n;
    }).catch(() => toast('No he podido leer lo copiado'));
  });
  node.querySelector('[data-logform]').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = e.target.querySelector('input').value.replace(',', '.');
    const n = raw === '' ? null : Number(raw);
    const d = getDay(t);
    if (steps) d.steps = n == null ? null : Math.round(n);
    else { d.sleep ||= { hours: null, quality: null }; d.sleep.hours = n; }
    save(); close(); rerender();
  });
}

// ---------- Dibujos ----------

const SUN = '<svg viewBox="0 0 46 46" aria-hidden="true"><circle cx="23" cy="23" r="8" class="fill-butter"/><path d="M23 5 V10 M23 36 V41 M5 23 H10 M36 23 H41 M10 10 L13 13 M33 33 L36 36 M36 10 L33 13 M13 33 L10 36"/></svg>';
const STEPS = '<svg viewBox="0 0 28 28" aria-hidden="true"><ellipse cx="9" cy="10" rx="4" ry="6"/><ellipse cx="19" cy="17" rx="4" ry="6"/></svg>';
const DROP = '<svg viewBox="0 0 22 24" aria-hidden="true"><path d="M11 2 C6 9 3 13 3 16 C3 20 7 22 11 22 C15 22 19 20 19 16 C19 13 16 9 11 2 Z"/></svg>';
const DUMBBELL = '<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M6 28 H12 M44 28 H50 M20 28 H36"/><rect x="12" y="18" width="8" height="20" rx="2"/><rect x="36" y="18" width="8" height="20" rx="2"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 3 C10 4 6 9 7 15 C8 20 14 22 19 19 C13 19 10 13 12 8 C13 6 15 4 17 3 Z"/></svg>';
