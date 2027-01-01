// Retos temporales (por ejemplo, un 75 Medium). Si un día no se cumple algo, se apunta y se sigue:
// no hay reinicio ni rojo.
import { state, getDay, peekDay, save, flush, uid } from '../store.js';
import { today, addDays, diffDays, shortDate, rangeLabel, WEEKDAYS_SHORT, weekdayIndex } from '../dates.js';
import { esc, toast, rerender, sheet } from '../ui.js';
import { putPhoto, photoURL, compress } from '../photos.js';

const fmt = (n, d = 0) => {
  const [i, f] = Number(n).toFixed(d).split('.');
  const int = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return f && Number(f) ? `${int},${f.replace(/0+$/, '')}` : int;
};

export function challenges() {
  state.challenges ||= [];
  return state.challenges;
}

export const endOf = (c) => addDays(c.start, c.days - 1);
export const activeChallenges = (date = today()) => challenges().filter((c) => date >= c.start && date <= endOf(c));
// Retos que empiezan en los próximos 14 días.
export const upcomingChallenges = (date = today()) => challenges().filter((c) => c.start > date && diffDays(c.start, date) <= 14);
const dayNo = (c, date) => diffDays(date, c.start) + 1;
const weekNo = (c, date) => Math.floor((dayNo(c, date) - 1) / 7) + 1;
const weekRange = (c, w) => {
  const from = addDays(c.start, (w - 1) * 7);
  const to = addDays(from, 6) > endOf(c) ? endOf(c) : addDays(from, 6);
  return { from, to };
};

// ---------- Datos que ya están en el Diario ----------

const litres = (d) => ((d?.water || 0) * (Number(state.settings.bottleMl) || 750)) / 1000;
const suppsDone = (d) => {
  const list = state.settings.supplements || [];
  return list.length > 0 && list.every((s) => d?.supps?.[s.id]);
};

function autoDaily(rule, date) {
  const d = peekDay(date);
  switch (rule.auto) {
    case 'steps': return { ok: (d?.steps || 0) >= (rule.min || 10000), info: d?.steps ? `${fmt(d.steps)} pasos` : '' };
    case 'water': return { ok: litres(d) >= (rule.min || 2.5), info: d?.water ? `${fmt(litres(d), 2)} L` : '' };
    case 'supps': return { ok: suppsDone(d), info: '' };
    case 'sleep': {
      const h = Number(d?.sleep?.hours);
      return { ok: h >= (rule.min || 7) && h <= (rule.max || 9), info: h ? `${fmt(h, 1)} h` : '' };
    }
    default: return null;
  }
}

function gymCount(c, w) {
  const { from, to } = weekRange(c, w);
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (peekDay(d)?.gym?.done === true) n++;
  return n;
}

function autoWeekly(rule, c, w) {
  if (rule.auto === 'gym') { const n = gymCount(c, w); return { ok: n >= (rule.min || 3), info: `${n} de ${rule.min || 3}` }; }
  return null;
}

// Estado de una regla diaria: marcada a mano o cumplida con los datos del Diario.
function dailyState(c, rule, date) {
  const manual = peekDay(date)?.challenge?.[c.id]?.[rule.id];
  const auto = autoDaily(rule, date);
  return { ok: manual === true || (manual !== false && !!auto?.ok), info: auto?.info || '', auto: !!auto };
}

function weeklyState(c, rule, w) {
  const manual = c.weeks?.[w]?.[rule.id];
  const auto = autoWeekly(rule, c, w);
  return { ok: manual === true || (manual !== false && !!auto?.ok), info: auto?.info || '', auto: !!auto };
}

const dayScore = (c, date) => {
  const n = c.daily.filter((r) => dailyState(c, r, date).ok).length;
  return { n, total: c.daily.length };
};

// ---------- Tarjeta de Inicio ----------

function dailyRows(c, date) {
  return c.daily.map((r) => {
    const s = dailyState(c, r, date);
    return `
      <label class="check ${s.ok ? 'done' : ''}">
        <input type="checkbox" data-chday="${esc(c.id)}|${date}|${esc(r.id)}" ${s.ok ? 'checked' : ''}>
        <span class="box"></span><span>${esc(r.text)}${s.info ? ` <small class="muted">${s.info}</small>` : ''}</span>
      </label>`;
  }).join('');
}

export function challengeCardHtml(c, date = today()) {
  const n = dayNo(c, date);
  const sc = dayScore(c, date);
  return `
    <section class="card challenge">
      <div class="card-head"><h2>${esc(c.name)}</h2><a class="link" href="#/reto?id=${esc(c.id)}">Ver ›</a></div>
      <p class="small muted">Día ${n} de ${c.days} | ${sc.n} de ${sc.total} hoy</p>
      <div class="progress"><i style="width:${Math.round((n / c.days) * 100)}%"></i></div>
      <div class="ch-list">${dailyRows(c, date)}</div>
    </section>`;
}

const MILESTONES = [15, 30, 45, 60, 75];

function ring(n, total, label) {
  const r = 34, C = 2 * Math.PI * r;
  const f = total ? Math.min(1, n / total) : 0;
  return `
    <svg class="ring" viewBox="0 0 84 84" role="img" aria-label="${label}">
      <circle cx="42" cy="42" r="${r}" class="ring-track"/>
      ${f > 0 ? `<circle cx="42" cy="42" r="${r}" class="ring-fill" stroke-dasharray="${(f * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 42 42)"/>` : ''}
      <text x="42" y="46" text-anchor="middle" class="ring-num">${n}/${total}</text>
      <text x="42" y="61" text-anchor="middle" class="ring-sub">hoy</text>
    </svg>`;
}

// Tarjeta compacta de Inicio: día, progreso, hábitos de hoy y próximo hito.
export function challengeHomeHtml(c, date = today()) {
  const n = dayNo(c, date);
  const sc = dayScore(c, date);
  const marks = MILESTONES.filter((m) => m <= c.days);
  const next = marks.find((m) => m >= n) ?? c.days;
  const left = next - n;
  const segs = [0, ...marks].slice(0, -1).map((from, i) => {
    const to = marks[i];
    const f = Math.max(0, Math.min(1, (n - from) / (to - from)));
    return `<i style="flex:${to - from}"><b style="width:${Math.round(f * 100)}%"></b></i>`;
  }).join('');
  return `
    <a class="area butter ch-home" href="#/reto?id=${esc(c.id)}&d=${date}">
      <div class="ch-home-top">
        <div>
          <span class="hand">The Good Habits Club</span>
          <b class="ch-home-name">${esc(c.name)}</b>
          <span class="small">Día ${n} de ${c.days}</span>
        </div>
        ${ring(sc.n, sc.total, `${sc.n} de ${sc.total} hábitos hoy`)}
      </div>
      <div class="ch-segs" aria-hidden="true">${segs}</div>
      <div class="ch-home-foot"><span>${left <= 0 ? (next === c.days ? 'Último día' : `Hoy: hito del día ${next}`) : `Próximo hito: día ${next}, ${left === 1 ? 'mañana' : `en ${left} días`}`}</span><span class="strong">Marcar ›</span></div>
    </a>`;
}

export function upcomingCardHtml(c, date = today()) {
  const n = diffDays(c.start, date);
  return `
    <a class="area butter ch-home" href="#/reto?id=${esc(c.id)}">
      <div class="ch-home-top">
        <div>
          <span class="hand">The Good Habits Club</span>
          <b class="ch-home-name">${esc(c.name)}</b>
          <span class="small">Empieza el ${shortDate(c.start)} | ${n === 1 ? 'mañana' : `faltan ${n} días`}</span>
        </div>
        <span class="ch-count"><b>${n}</b><small>${n === 1 ? 'día' : 'días'}</small></span>
      </div>
      <div class="ch-home-foot"><span>${c.daily.length} hábitos al día | ${c.days} días</span><span class="strong">Ver ›</span></div>
    </a>`;
}

export function bindChallenges(view) {
  view.addEventListener('change', async (e) => {
    const d = e.target.closest('[data-chday]');
    if (d) {
      const [cid, date, rid] = d.dataset.chday.split('|');
      const day = getDay(date);
      day.challenge ||= {};
      day.challenge[cid] ||= {};
      day.challenge[cid][rid] = d.checked;
      save(); rerender(); return;
    }
    const w = e.target.closest('[data-chweek]');
    if (w) {
      const [cid, wk, rid] = w.dataset.chweek.split('|');
      const c = challenges().find((x) => x.id === cid);
      c.weeks ||= {};
      c.weeks[wk] ||= {};
      c.weeks[wk][rid] = w.checked;
      save(); rerender(); return;
    }
    const ph = e.target.closest('[data-chphoto]');
    if (ph && ph.files[0]) {
      const [cid, wk] = ph.dataset.chphoto.split('|');
      const c = challenges().find((x) => x.id === cid);
      const id = `reto-${uid()}`;
      await putPhoto(id, await compress(ph.files[0], 1400, 0.82));
      c.weeks ||= {};
      c.weeks[wk] ||= {};
      c.weeks[wk].photo = id;
      const photoRule = c.weekly.find((r) => r.auto === 'photo');
      if (photoRule) c.weeks[wk][photoRule.id] = true;
      flush(); toast('Foto guardada'); rerender();
    }
  });
  view.addEventListener('click', (e) => {
    const sc = e.target.closest('[data-chscore]');
    if (!sc) return;
    const [cid, wk, key, val] = sc.dataset.chscore.split('|');
    const c = challenges().find((x) => x.id === cid);
    c.weeks ||= {};
    c.weeks[wk] ||= {};
    c.weeks[wk].review ||= {};
    c.weeks[wk].review[key] = c.weeks[wk].review[key] === Number(val) ? null : Number(val);
    save(); rerender();
  });
}

// ---------- Página del reto ----------

function totals(c, upTo) {
  let steps = 0, gym = 0, pages = 0, water = 0;
  const count = {};
  for (let d = c.start; d <= upTo && d <= endOf(c); d = addDays(d, 1)) {
    const day = peekDay(d);
    steps += day?.steps || 0;
    if (day?.gym?.done === true) gym++;
    water += litres(day);
    for (const r of c.daily) if (dailyState(c, r, d).ok) count[r.id] = (count[r.id] || 0) + 1;
  }
  const readRule = c.daily.find((r) => r.kind === 'read');
  pages = (count[readRule?.id] || 0) * (readRule?.min || 10);
  return { steps, gym, pages, water, count };
}

function goalTiles(c, t) {
  return (c.goals || []).map((g) => {
    let now;
    if (g.metric === 'steps') now = `${fmt(t.steps)}`;
    else if (g.metric === 'gym') now = `${t.gym}`;
    else if (g.metric === 'pages') now = `${fmt(t.pages)}`;
    else if (g.metric === 'water') now = `${fmt(t.water, 1)} L`;
    else if (g.metric === 'rule') now = `${t.count[g.rule] || 0}`;
    return `<div class="ch-tile"><b>${now}</b><small>de ${esc(g.target)}</small><span>${esc(g.label)}</span></div>`;
  }).join('');
}

const REVIEW = [['energia', 'Energía'], ['descanso', 'Descanso'], ['fuerza', 'Fuerza'], ['animo', 'Ánimo'], ['bienestar', 'Bienestar']];
const MILESTONE_NAMES = { 15: 'Primer hito', 30: 'Constancia', 45: 'Mitad del reto', 60: 'Casi ahí', 75: 'Reto completado' };
const MILESTONE_TEXT = {
  15: 'Dos semanas apareciendo por ti. Lo difícil era empezar, y ya está hecho.',
  30: 'Un mes entero. Esto ya no es un propósito, empieza a ser tu forma de vivir.',
  45: 'Mitad del camino. Mira todo lo que ya has sumado.',
  60: 'Quedan dos semanas. Sin prisa: solo seguir como hasta ahora.',
  75: 'Setenta y cinco días. Lo has hecho a tu manera, y eso es lo que cuenta.',
};
const STAR = '<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 8 L32 24 L48 28 L32 32 L28 48 L24 32 L8 28 L24 24 Z"/></svg>';
const LOCK = '<svg viewBox="0 0 34 34" aria-hidden="true"><rect x="7" y="15" width="20" height="14" rx="3"/><path d="M11 15 V10 C11 4 23 4 23 10 V15"/></svg>';
const BOW = '<svg viewBox="0 0 56 56" aria-hidden="true"><path d="M28 26 C20 14 8 16 10 24 C12 32 22 30 28 26 Z M28 26 C36 14 48 16 46 24 C44 32 34 30 28 26 Z M26 28 L18 46 M30 28 L38 46"/></svg>';

let tab = 'hoy';

function bigRing(n, total, top, bottom) {
  const r = 56, C = 2 * Math.PI * r;
  const f = total ? Math.min(1, n / total) : 0;
  return `
    <svg class="big-ring" viewBox="0 0 132 132" role="img" aria-label="${top} ${bottom}">
      <circle cx="66" cy="66" r="${r}" class="ring-track"/>
      ${f > 0 ? `<circle cx="66" cy="66" r="${r}" class="ring-fill" stroke-dasharray="${(f * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 66 66)"/>` : ''}
      <text x="66" y="58" text-anchor="middle" class="ring-sub">${top}</text>
      <text x="66" y="92" text-anchor="middle" class="ring-big">${bottom}</text>
    </svg>`;
}

// Resumen de un tramo de días (para hitos y final).
function blockSummary(c, from, to) {
  let steps = 0, gym = 0, full = 0, days = 0, habits = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const day = peekDay(d);
    steps += day?.steps || 0;
    if (day?.gym?.done === true) gym++;
    const sc = dayScore(c, d);
    habits += sc.n; days++;
    if (sc.n === sc.total) full++;
  }
  return { steps, gym, full, days, habits, possible: days * c.daily.length };
}

function summaryTiles(sm, extra = []) {
  const tiles = [
    [`${sm.full}`, sm.full === 1 ? 'día con todo hecho' : 'días con todo hecho'],
    [`${Math.round((sm.habits / Math.max(1, sm.possible)) * 100)}%`, 'de los hábitos'],
    ...(sm.steps ? [[fmt(sm.steps), 'pasos']] : []),
    ...(sm.gym ? [[`${sm.gym}`, sm.gym === 1 ? 'entreno' : 'entrenos']] : []),
    ...extra,
  ];
  return `<div class="ch-sum">${tiles.map(([b, l]) => `<div><b>${b}</b><small>${l}</small></div>`).join('')}</div>`;
}

function celebrationHtml(c, m, t) {
  const from = m === MILESTONES_FIRST ? c.start : addDays(c.start, prevMilestone(c, m));
  const sm = blockSummary(c, from, addDays(c.start, m - 1) > t ? t : addDays(c.start, m - 1));
  return `
    <section class="ch-celebrate">
      <span class="ch-celebrate-star">${STAR}</span>
      <span class="hand">Día ${m}</span>
      <h2>${MILESTONE_NAMES[m] || `Hito del día ${m}`}</h2>
      <p>${MILESTONE_TEXT[m] || 'Un tramo más.'}</p>
      ${summaryTiles(sm)}
      <p class="small">${m === MILESTONES_FIRST ? 'Desde el día 1' : `Desde el día ${prevMilestone(c, m) + 1}`}</p>
      <button type="button" class="btn" data-chcelebrate="${esc(c.id)}|${m}">Guardar el sticker</button>
    </section>`;
}
const MILESTONES_FIRST = 15;
const prevMilestone = (c, m) => [0, ...MILESTONES].filter((x) => x < m).pop();

function finalHtml(c, tot, stickers) {
  const sm = blockSummary(c, c.start, endOf(c));
  const extra = [];
  if (tot.pages) extra.push([fmt(tot.pages), 'páginas leídas']);
  if (tot.water) extra.push([`${fmt(tot.water, 1)} L`, 'de agua']);
  const best = c.daily.map((r) => [r, tot.count[r.id] || 0]).sort((a, b) => b[1] - a[1]).slice(0, 3).filter((x) => x[1] > 0);
  return `
    <section class="ch-final">
      <span class="hand">Lo has hecho</span>
      <h2>Tus ${c.days} días</h2>
      ${summaryTiles(sm, extra)}
      ${best.length ? `<div class="row-label">Lo que más has cuidado</div>${best.map(([r, n]) => `<div class="ch-best"><span>${esc(r.text)}</span><b>${n} días</b></div>`).join('')}` : ''}
      <p class="small">Sin reinicios: cada día que apuntaste cuenta.</p>
      ${stickers ? `<button type="button" class="btn" data-chcelebrate="${esc(c.id)}|${c.days}">Guardar los stickers</button>` : ''}
    </section>`;
}

function milestonesHtml(c, t) {
  const n = dayNo(c, t);
  return `
    <div class="ch-miles">
      ${MILESTONES.filter((m) => m <= c.days).map((m) => {
        const got = !!c.celebrated?.[m];
        const reached = n >= m;
        const left = m - n;
        return `
          <div class="ch-mile ${got || reached ? 'got' : ''}">
            <span>${got || reached ? STAR : m}</span>
            <small>${got || reached ? `Día ${m}` : t < c.start ? `día ${m}` : left === 1 ? 'mañana' : `${left} días`}</small>
          </div>`;
      }).join('')}
    </div>`;
}

function weekBars(c, w, t) {
  const { from, to } = weekRange(c, w);
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const future = d > t;
    const sc = dayScore(c, d);
    const h = future ? 8 : Math.max(8, Math.round((sc.n / sc.total) * 100));
    out.push(`<div class="wk-bar ${future ? 'future' : ''}"><i style="height:${h}%"></i><small>${WEEKDAYS_SHORT[weekdayIndex(d)]}</small></div>`);
  }
  return `<div class="wk-bars" aria-hidden="true">${out.join('')}</div>`;
}

function photosTab(c, t) {
  const weeks = Math.ceil(c.days / 7);
  const cur = Math.min(weeks, Math.max(1, weekNo(c, t < c.start ? c.start : t > endOf(c) ? endOf(c) : t)));
  const list = [];
  for (let w = 1; w <= weeks; w++) if (c.weeks?.[w]?.photo) list.push({ w, id: c.weeks[w].photo });
  const first = list[0], last = list[list.length - 1];
  return `
    <section class="ch-private">
      <span class="ch-lock">${LOCK}</span>
      <p class="small"><b>Solo se ven aquí.</b> Nunca salen en Memorias, ni en el Monthly Edit ni en el Wrapped, ni en la copia salvo que lo marques en Ajustes.</p>
    </section>
    ${list.length >= 2 ? `
    <div class="row-label">Semana ${first.w} y semana ${last.w}</div>
    <div class="ch-compare"><img alt="Semana ${first.w}" data-photo-id="${esc(first.id)}"><img alt="Semana ${last.w}" data-photo-id="${esc(last.id)}"></div>` : ''}
    <div class="row-label">Todas</div>
    <div class="ch-gallery">
      ${list.map((p) => `<button type="button" data-chview="${esc(p.id)}" aria-label="Foto de la semana ${p.w}"><img alt="" data-photo-id="${esc(p.id)}"><small>Semana ${p.w}</small></button>`).join('')}
      ${t >= c.start && t <= endOf(c) ? `<label class="ch-gallery-add">${c.weeks?.[cur]?.photo ? 'Cambiar la de esta semana' : `Añadir la de la semana ${cur}`}<input type="file" accept="image/*" data-chphoto="${esc(c.id)}|${cur}" hidden></label>` : ''}
    </div>
    ${list.length ? '' : '<p class="muted small">Aún no hay fotos. Una por semana, con la misma luz y el mismo sitio, es lo que mejor se compara.</p>'}`;
}

export function renderChallenge(view, params) {
  const c = challenges().find((x) => x.id === params.get('id')) || activeChallenges()[0] || challenges()[0];
  if (!c) { location.hash = '#/'; return; }
  const t = today();
  const last = t > endOf(c) ? endOf(c) : t < c.start ? c.start : t;
  const notYet = t < c.start;
  const done = t > endOf(c);
  const date = params.get('d') && params.get('d') >= c.start && params.get('d') <= last ? params.get('d') : last;
  const w = weekNo(c, date);
  const wk = c.weeks?.[w] || {};
  const tot = totals(c, last);
  const link = (o) => `#/reto?${new URLSearchParams({ id: c.id, d: date, ...o })}`;
  const n = dayNo(c, last);
  const sc = dayScore(c, last);
  // Primer hito alcanzado y aún sin celebrar.
  // Si se han juntado varios, solo el último; al guardarlo se guardan también los anteriores.
  const pendingAll = notYet ? [] : MILESTONES.filter((m) => m <= c.days && n >= m && !c.celebrated?.[m]);
  const pending = done ? null : pendingAll.pop();

  let body = '';
  if (tab === 'semana') {
    body = `
      <section class="ch-block">
        <div class="card-head"><h2>Semana ${w}</h2><span class="count">${rangeLabel(weekRange(c, w).from, weekRange(c, w).to)}</span></div>
        ${notYet ? '' : weekBars(c, w, t)}
        ${c.weekly.map((r) => {
          const s = weeklyState(c, r, w);
          return `
          <label class="check ${s.ok ? 'done' : ''}">
            <input type="checkbox" data-chweek="${esc(c.id)}|${w}|${esc(r.id)}" ${s.ok ? 'checked' : ''} ${notYet ? 'disabled' : ''}>
            <span class="box"></span><span>${esc(r.text)}${s.info ? ` <small class="muted">${s.info}</small>` : ''}</span>
          </label>`;
        }).join('')}
        ${notYet ? '' : `
        <div class="row-label">Cómo estás esta semana</div>
        ${REVIEW.map(([k, l]) => `
          <div class="ch-score"><span>${l}</span><div>${[1, 2, 3, 4, 5].map((v) => `<button type="button" class="chip ${wk.review?.[k] === v ? 'on' : ''}" data-chscore="${esc(c.id)}|${w}|${k}|${v}">${v}</button>`).join('')}</div></div>`).join('')}`}
      </section>`;
  } else if (tab === 'dias') {
    body = `
      <section class="ch-block">
        <div class="card-head"><h2>Los ${c.days} días</h2></div>
        <div class="ch-grid">
          ${Array.from({ length: c.days }, (_, i) => {
            const d = addDays(c.start, i);
            const mile = MILESTONES.includes(i + 1) ? ' mile' : '';
            if (d > t) return `<span class="future${mile}">${i + 1}</span>`;
            const s = dayScore(c, d);
            const lvl = s.n === s.total ? 4 : s.n >= s.total * 0.75 ? 3 : s.n >= s.total * 0.5 ? 2 : s.n > 0 ? 1 : 0;
            return `<a class="l${lvl}${mile} ${d === date ? 'sel' : ''}" href="${link({ d })}" data-tabgo="hoy">${i + 1}</a>`;
          }).join('')}
        </div>
        <p class="small muted ch-note">Más oscuro, más completo. Un día flojo no se marca en rojo.</p>
      </section>
      ${(c.goals || []).length ? `
      <section class="ch-block">
        <div class="card-head"><h2>Al terminar</h2><span class="count">llevas</span></div>
        <div class="ch-tiles">${goalTiles(c, tot)}</div>
      </section>` : ''}
      ${c.note ? `<p class="small muted ch-note">${esc(c.note)}</p>` : ''}`;
  } else if (tab === 'fotos') {
    body = photosTab(c, t);
  } else {
    body = `
      <section class="ch-block">
        <div class="card-head ch-daynav">
          <a class="icon-btn" href="${link({ d: addDays(date, -1) })}" ${date <= c.start || notYet ? 'style="visibility:hidden"' : ''} aria-label="Día anterior">‹</a>
          <h2>${notYet ? 'Tus hábitos' : `Día ${dayNo(c, date)} <small class="muted">${date === t ? 'hoy' : shortDate(date)}</small>`}</h2>
          <a class="icon-btn" href="${link({ d: addDays(date, 1) })}" ${date >= last || notYet ? 'style="visibility:hidden"' : ''} aria-label="Día siguiente">›</a>
        </div>
        ${notYet
          ? `<ul class="ch-preview">${c.daily.map((r) => `<li>${esc(r.text)}</li>`).join('')}</ul>`
          : dailyRows(c, date)}
        ${!notYet && date !== t && !done ? `<a class="link-row" href="${link({ d: t })}">Volver a hoy ›</a>` : ''}
      </section>`;
  }

  view.innerHTML = `
    <section class="ch-hero">
      <div class="ch-hero-top">
        <a class="icon-btn" href="#/" aria-label="Volver">‹</a>
        <span class="small">${rangeLabel(c.start, endOf(c))}</span>
      </div>
      <div class="ch-hero-title">
        <span class="hand">The Good Habits Club</span>
        <h1>${esc(c.name)}</h1>
        <span class="ch-bow">${BOW}</span>
      </div>
      <div class="ch-hero-main">
        ${notYet
          ? bigRing(0, 1, 'faltan', `${diffDays(c.start, t)}`)
          : bigRing(n, c.days, 'día', `${n}`)}
        <div class="ch-hero-stats">
          ${notYet
            ? `<span><b>${shortDate(c.start)}</b>empieza</span><span><b>${c.daily.length}</b>hábitos al día</span>`
            : done
              ? `<span><b>Completado</b>el ${shortDate(endOf(c))}</span><span><b>${c.days}</b>días</span>`
              : `<span><b>${sc.n} de ${sc.total}</b>hábitos hoy</span><span><b>${Math.round((n / c.days) * 100)}%</b>del reto</span>`}
        </div>
      </div>
    </section>

    ${milestonesHtml(c, t)}

    ${pending ? celebrationHtml(c, pending, t) : ''}
    ${done ? finalHtml(c, tot, MILESTONES.some((m) => m <= c.days && !c.celebrated?.[m])) : ''}

    <nav class="ch-tabs" aria-label="Secciones del reto">
      ${[['hoy', 'Hoy'], ['semana', 'Semana'], ['dias', `${c.days} días`], ['fotos', 'Fotos']].map(([k, l]) => `<button type="button" class="${tab === k ? 'on' : ''}" data-chtab="${k}">${l}</button>`).join('')}
    </nav>

    ${body}
  `;
  bindChallenges(view);
  view.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-chtab]');
    if (tb) { tab = tb.dataset.chtab; rerender(); return; }
    if (e.target.closest('[data-tabgo]')) tab = 'hoy';
    const cel = e.target.closest('[data-chcelebrate]');
    if (cel) {
      const [, m] = cel.dataset.chcelebrate.split('|');
      c.celebrated ||= {};
      for (const x of MILESTONES) if (x <= Number(m) && !c.celebrated[x]) c.celebrated[x] = t;
      save(); toast(`Sticker del día ${m} guardado`); rerender(); return;
    }
    const v = e.target.closest('[data-chview]');
    if (v) {
      photoURL(v.dataset.chview).then((u) => { if (u) sheet(`<img class="photo-full" src="${u}" alt=""><button type="button" class="btn block" data-close>Cerrar</button>`); });
    }
  });
  view.querySelectorAll('img[data-photo-id]').forEach((img) => {
    photoURL(img.dataset.photoId).then((u) => { if (u) img.src = u; });
  });
}

// Importar desde un archivo { kind: 'nereaslife-challenge', challenge: {...} }.
export function importChallenge(data) {
  const c = data.challenge;
  const list = challenges();
  const i = list.findIndex((x) => x.id === c.id);
  if (i >= 0) list[i] = { ...c, weeks: list[i].weeks || {} };
  else list.push({ ...c, weeks: {} });
  save();
}

// Para el Monthly Edit: días con todo hecho de cada reto dentro de un tramo.
export function challengeStatsBetween(from, to) {
  return challenges().map((c) => {
    const a = from > c.start ? from : c.start;
    const b = to < endOf(c) ? to : endOf(c);
    if (a > b) return null;
    let full = 0, n = 0;
    for (let d = a; d <= b; d = addDays(d, 1)) { n++; const s = dayScore(c, d); if (s.n === s.total) full++; }
    return { name: c.name, full, days: n };
  }).filter(Boolean);
}
