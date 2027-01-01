// Retos temporales (por ejemplo, un 75 Medium). Si un día no se cumple algo, se apunta y se sigue:
// no hay reinicio ni rojo.
import { state, getDay, peekDay, save, flush, uid } from '../store.js';
import { today, addDays, diffDays, shortDate, rangeLabel } from '../dates.js';
import { esc, toast, rerender } from '../ui.js';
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
      <circle cx="42" cy="42" r="${r}" class="ring-fill" stroke-dasharray="${(f * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 42 42)"/>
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

export function renderChallenge(view, params) {
  const c = challenges().find((x) => x.id === params.get('id')) || activeChallenges()[0] || challenges()[0];
  if (!c) { location.hash = '#/'; return; }
  const t = today();
  const last = t > endOf(c) ? endOf(c) : t < c.start ? c.start : t;
  const notYet = t < c.start;
  const date = params.get('d') && params.get('d') >= c.start && params.get('d') <= last ? params.get('d') : last;
  const w = weekNo(c, date);
  const wk = c.weeks?.[w] || {};
  const tot = totals(c, last);
  const link = (o) => `#/reto?${new URLSearchParams({ id: c.id, d: date, ...o })}`;

  view.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="#/" aria-label="Volver">‹</a>
      <div class="top-title"><h1>${esc(c.name)}</h1><p>${rangeLabel(c.start, endOf(c))}</p></div>
      <span style="width:38px"></span>
    </header>

    <section class="card">
      <div class="card-head">
        <a class="icon-btn small" href="${link({ d: addDays(date, -1) })}" ${date <= c.start ? 'style="visibility:hidden"' : ''} aria-label="Día anterior">‹</a>
        <h2>${notYet ? `Empieza el ${shortDate(c.start)}` : `Día ${dayNo(c, date)} <small class="muted">${date === t ? 'hoy' : shortDate(date)}</small>`}</h2>
        <a class="icon-btn small" href="${link({ d: addDays(date, 1) })}" ${date >= last ? 'style="visibility:hidden"' : ''} aria-label="Día siguiente">›</a>
      </div>
      ${dailyRows(c, date)}
    </section>

    <section class="card">
      <div class="card-head"><h2>Semana ${w}</h2><span class="count">${rangeLabel(weekRange(c, w).from, weekRange(c, w).to)}</span></div>
      ${c.weekly.map((r) => {
        const s = weeklyState(c, r, w);
        return `
        <label class="check ${s.ok ? 'done' : ''}">
          <input type="checkbox" data-chweek="${esc(c.id)}|${w}|${esc(r.id)}" ${s.ok ? 'checked' : ''}>
          <span class="box"></span><span>${esc(r.text)}${s.info ? ` <small class="muted">${s.info}</small>` : ''}</span>
        </label>`;
      }).join('')}
      <div class="row-label">Cómo estás esta semana</div>
      ${REVIEW.map(([k, l]) => `
        <div class="ch-score"><span>${l}</span><div>${[1, 2, 3, 4, 5].map((v) => `<button type="button" class="chip ${wk.review?.[k] === v ? 'on' : ''}" data-chscore="${esc(c.id)}|${w}|${k}|${v}">${v}</button>`).join('')}</div></div>`).join('')}
      <div class="row-label">Foto de la semana</div>
      <div class="ch-photo" data-photo-id="${esc(wk.photo || '')}"></div>
      <label class="btn ghost small">${wk.photo ? 'Cambiar foto' : 'Hacer o subir foto'}<input type="file" accept="image/*" data-chphoto="${esc(c.id)}|${w}" hidden></label>
    </section>

    ${(c.goals || []).length ? `
    <section class="card">
      <div class="card-head"><h2>Al terminar</h2></div>
      <div class="ch-tiles">${goalTiles(c, tot)}</div>
    </section>` : ''}

    <section class="card">
      <div class="card-head"><h2>Los ${c.days} días</h2></div>
      <div class="ch-grid">
        ${Array.from({ length: c.days }, (_, i) => {
          const d = addDays(c.start, i);
          if (d > t) return `<span class="future">${i + 1}</span>`;
          const s = dayScore(c, d);
          const lvl = s.n === s.total ? 4 : s.n >= s.total * 0.75 ? 3 : s.n >= s.total * 0.5 ? 2 : s.n > 0 ? 1 : 0;
          return `<a class="l${lvl} ${d === date ? 'sel' : ''}" href="${link({ d })}">${i + 1}</a>`;
        }).join('')}
      </div>
      ${c.note ? `<p class="small muted ch-note">${esc(c.note)}</p>` : ''}
    </section>
  `;
  bindChallenges(view);
  const ph = view.querySelector('[data-photo-id]');
  if (ph?.dataset.photoId) photoURL(ph.dataset.photoId).then((u) => { if (u) ph.innerHTML = `<img src="${u}" alt="Foto de la semana ${w}">`; });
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
