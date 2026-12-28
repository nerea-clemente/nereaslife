import { state, save, uid } from '../store.js';
import { today, addDays, iso, longDate, relativeName, shortDate, diffDays, MONTHS } from '../dates.js';
import { esc, chips, sheet, toast, rerender } from '../ui.js';
import { vevent, openCalendarFile } from '../ics.js';

export const EVENT_TYPES = [
  { value: 'medico', label: 'Médico' },
  { value: 'cita', label: 'Cita' },
  { value: 'cumple', label: 'Cumpleaños' },
  { value: 'recordatorio', label: 'Recordatorio' },
  { value: 'otro', label: 'Otro' },
];
const ALARMS = [
  { value: 'none', label: 'Sin aviso' },
  { value: '0', label: 'A la hora' },
  { value: '60', label: '1 hora antes' },
  { value: '1440', label: '1 día antes' },
];

const typeName = (v) => EVENT_TYPES.find((t) => t.value === v)?.label || '';

export function eventsOn(date) {
  return (state.events || [])
    .filter((e) => e.date === date || (e.yearly && e.date < date && e.date.slice(5) === date.slice(5)))
    .sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
}

export function upcoming(days = 30, from = today()) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    for (const e of eventsOn(d)) out.push({ ...e, on: d });
  }
  return out;
}

// "Hoy", "Mañana", "Jueves 8 ene" o "8 ene" si queda lejos.
export function whenLabel(date) {
  const n = diffDays(date, today());
  if (n >= -1 && n <= 1) return relativeName(date);
  if (n > 1 && n < 7) return `${relativeName(date)} ${shortDate(date)}`;
  return shortDate(date);
}

export function eventLine(e) {
  return `${e.time ? `${e.time} · ` : ''}${esc(e.title)}`;
}

export function addToCalendar(e) {
  openCalendarFile([vevent({
    uid: e.id,
    date: e.date,
    time: e.time,
    title: e.title,
    note: e.note,
    alarm: e.alarm,
    rrule: e.yearly ? 'FREQ=YEARLY' : null,
  })], 'cita.ics');
}

export function renderAgenda(view, params) {
  const t = today();
  const selected = params.get('d') || t;
  const monthParam = params.get('m') || selected.slice(0, 7);
  const [y, m] = monthParam.split('-').map(Number);

  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span class="cal-cell empty"></span>';
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = iso(new Date(y, m - 1, d));
    const evs = eventsOn(ds);
    const cls = ['cal-cell'];
    if (ds === t) cls.push('today');
    if (ds === selected) cls.push('selected');
    if (evs.length) cls.push('has-event');
    cells += `<button type="button" class="${cls.join(' ')}" data-day="${ds}">${d}${evs.length ? '<i class="dot"></i>' : ''}</button>`;
  }
  const prevMonth = iso(new Date(y, m - 2, 1)).slice(0, 7);
  const nextMonth = iso(new Date(y, m, 1)).slice(0, 7);

  const dayEvents = eventsOn(selected);
  const next = upcoming(60).filter((e) => e.on !== selected);

  const item = (e, showDate) => `
    <button type="button" class="event" data-edit="${esc(e.id)}">
      <span class="event-time">${e.time || 'Todo el día'}</span>
      <span class="event-body"><b>${esc(e.title)}</b><small>${[showDate ? whenLabel(e.on) : '', typeName(e.type), e.alarm && e.alarm !== 'none' ? ALARMS.find((a) => a.value === e.alarm)?.label.toLowerCase() : ''].filter(Boolean).join(' · ')}</small></span>
    </button>`;

  view.innerHTML = `
    <header class="top">
      <div class="top-title left"><h1>Agenda</h1></div>
      <button type="button" class="btn small add-event" data-new>+ Añadir</button>
    </header>

    <section class="card">
      <div class="cal-head">
        <a class="icon-btn" href="#/agenda?m=${prevMonth}&d=${selected}" aria-label="Mes anterior">‹</a>
        <h2>${MONTHS[m - 1].replace(/^./, (c) => c.toUpperCase())} ${y}</h2>
        <a class="icon-btn" href="#/agenda?m=${nextMonth}&d=${selected}" aria-label="Mes siguiente">›</a>
      </div>
      <div class="cal-grid weekdays"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
      <div class="cal-grid">${cells}</div>
    </section>

    <section class="card">
      <div class="card-head"><h2>${relativeName(selected)}</h2><span class="count">${longDate(selected)}</span></div>
      ${dayEvents.length ? dayEvents.map((e) => item({ ...e, on: selected }, false)).join('') : '<p class="muted small">Nada apuntado.</p>'}
      <button type="button" class="link-row link" data-new="${selected}">+ Añadir este día</button>
    </section>

    ${next.length ? `
    <section class="card">
      <h2>Próximamente</h2>
      ${next.slice(0, 8).map((e) => item(e, true)).join('')}
    </section>` : ''}
  `;

  view.addEventListener('click', (e) => {
    const day = e.target.closest('[data-day]');
    if (day) {
      window.__keepScroll = true;
      location.hash = `#/agenda?m=${monthParam}&d=${day.dataset.day}`;
      return;
    }
    const nw = e.target.closest('[data-new]');
    if (nw) return openEvent(null, nw.dataset.new || selected);
    const ed = e.target.closest('[data-edit]');
    if (ed) return openEvent(state.events.find((x) => x.id === ed.dataset.edit), selected);
  });
}

export function openEvent(existing, date) {
  const ev = existing ? { ...existing } : { id: uid(), date, time: '', title: '', type: 'cita', note: '', alarm: '1440', yearly: false };
  const { node, close } = sheet(`
    <h2>${existing ? 'Editar' : 'Nuevo'}</h2>
    <label class="stack">Qué es<input class="field" data-f="title" value="${esc(ev.title)}" placeholder="Cita con el ginecólogo, cumple de Laura…"></label>
    <div class="range">
      <label>Día<input type="date" class="field" data-f="date" value="${ev.date}"></label>
      <label>Hora <small>(opcional)</small><input type="time" class="field" data-f="time" value="${esc(ev.time)}"></label>
    </div>
    <div class="row-label">Tipo</div>
    <div class="chips" data-group="type">${EVENT_TYPES.map((o) => `<button type="button" class="chip ${ev.type === o.value ? 'on' : ''}" data-v="${o.value}">${o.label}</button>`).join('')}</div>
    <div class="row-label">Aviso</div>
    <div class="chips" data-group="alarm">${ALARMS.map((o) => `<button type="button" class="chip ${ev.alarm === o.value ? 'on' : ''}" data-v="${o.value}">${o.label}</button>`).join('')}</div>
    <label class="check"><input type="checkbox" data-f="yearly" ${ev.yearly ? 'checked' : ''}><span class="box"></span><span>Repetir cada año</span></label>
    <label class="stack">Notas<textarea class="field" rows="2" data-f="note" placeholder="Dirección, qué llevar, preguntas…">${esc(ev.note)}</textarea></label>
    <div class="actions">
      ${existing ? '<button type="button" class="btn ghost" data-del>Borrar</button>' : ''}
      <button type="button" class="btn" data-save>Guardar</button>
    </div>
    <button type="button" class="btn ghost block" data-cal>Guardar y añadir al calendario del iPhone</button>
    <p class="muted small sheet-note">El calendario del iPhone es el que te avisa, aunque no abras la app.</p>
  `);

  node.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-group] .chip');
    if (chip) {
      const g = chip.parentElement;
      g.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === chip));
      ev[g.dataset.group] = chip.dataset.v;
      return;
    }
    const read = () => {
      node.querySelectorAll('[data-f]').forEach((f) => {
        ev[f.dataset.f] = f.type === 'checkbox' ? f.checked : f.value.trim();
      });
    };
    const store = () => {
      read();
      if (!ev.title) { toast('Escribe qué es'); return false; }
      if (!ev.date) { toast('Elige el día'); return false; }
      const i = state.events.findIndex((x) => x.id === ev.id);
      if (i >= 0) state.events[i] = ev; else state.events.push(ev);
      save();
      return true;
    };
    if (e.target.closest('[data-save]')) {
      if (!store()) return;
      close();
      toast('Guardado');
      location.hash = `#/agenda?m=${ev.date.slice(0, 7)}&d=${ev.date}`;
      rerender();
      return;
    }
    if (e.target.closest('[data-cal]')) {
      if (!store()) return;
      addToCalendar(ev);
      close();
      location.hash = `#/agenda?m=${ev.date.slice(0, 7)}&d=${ev.date}`;
      rerender();
      return;
    }
    if (e.target.closest('[data-del]')) {
      if (!confirm('¿Borrar esto de la agenda? Si lo añadiste al calendario del iPhone, bórralo también allí.')) return;
      state.events = state.events.filter((x) => x.id !== ev.id);
      save();
      close();
      rerender();
    }
  });
}
