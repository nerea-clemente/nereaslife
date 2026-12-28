import { state, getDay, save } from './store.js';

const fmt = (n, d = 1) => n.toLocaleString('es-ES', { maximumFractionDigits: d });

export function waterHtml(date) {
  const day = state.days[date];
  const n = day?.water || 0;
  const goal = Number(state.settings.waterGoal) || 3;
  const ml = Number(state.settings.bottleMl) || 750;
  const slots = Math.max(goal, Math.ceil(n));
  const bottles = Array.from({ length: slots }, (_, i) => {
    const fill = Math.max(0, Math.min(1, n - i));
    return `<span class="owala ${i >= goal ? 'extra' : ''}"><i style="height:${fill * 100}%"></i></span>`;
  }).join('');
  return `
    <div class="water" data-water="${date}">
      <div class="owalas" aria-hidden="true">${bottles}</div>
      <div class="water-text">
        <b>${fmt(n)} de ${fmt(goal)} owalas</b>
        <small>${fmt((n * ml) / 1000, 2)} L${n >= goal ? ' · objetivo cumplido' : ''}</small>
      </div>
      <div class="water-btns">
        <button type="button" class="icon-btn" data-wadd="-0.5" aria-label="Quitar media owala" ${n <= 0 ? 'disabled' : ''}>−</button>
        <button type="button" class="btn small" data-wadd="0.5">+ ½</button>
        <button type="button" class="btn small" data-wadd="1">+ 1</button>
      </div>
    </div>`;
}

// Un solo listener por vista: suma o resta y redibuja el bloque.
export function bindWater(view) {
  view.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wadd]');
    if (!b) return;
    const box = b.closest('[data-water]');
    const date = box.dataset.water;
    const day = getDay(date);
    day.water = Math.max(0, Math.round(((day.water || 0) + Number(b.dataset.wadd)) * 2) / 2);
    save();
    box.outerHTML = waterHtml(date);
  });
}
