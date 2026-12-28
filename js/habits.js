import { state, getDay, save } from './store.js';
import { addDays, today } from './dates.js';
import { esc } from './ui.js';

const done = (date, id) => !!state.days[date]?.habits?.[id];

// Días seguidos cumpliendo el hábito. Si hoy aún no está hecho, cuenta hasta ayer.
export function streak(id, date = today()) {
  let d = done(date, id) ? date : addDays(date, -1);
  let n = 0;
  while (done(d, id) && n < 999) { n++; d = addDays(d, -1); }
  return n;
}

export function habitsHtml(date) {
  const habits = state.settings.habits || [];
  if (!habits.length) return '<p class="muted small">Añade tus hábitos en Ajustes.</p>';
  return `<div class="habits" data-habits="${date}">${habits.map((h) => {
    const on = done(date, h.id);
    const st = streak(h.id, date);
    return `
      <label class="check habit ${on ? 'done' : ''}">
        <input type="checkbox" data-habit="${esc(h.id)}" ${on ? 'checked' : ''}>
        <span class="box"></span>
        <span class="habit-name">${esc(h.name)}</span>
        <small class="streak">${st >= 2 ? `${st} días seguidos` : ''}</small>
      </label>`;
  }).join('')}</div>`;
}

export function bindHabits(view) {
  view.addEventListener('change', (e) => {
    const input = e.target.closest('[data-habit]');
    if (!input) return;
    const box = input.closest('[data-habits]');
    const date = box.dataset.habits;
    const day = getDay(date);
    day.habits ||= {};
    day.habits[input.dataset.habit] = input.checked;
    save();
    box.outerHTML = habitsHtml(date);
  });
}
