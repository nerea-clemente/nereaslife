import { state, save, MENU_SLOTS } from '../store.js';
import { today, addDays, mondayOf, rangeLabel, WEEKDAYS, shortDate } from '../dates.js';
import { esc, bind, autoGrow, sheet, toast, rerender } from '../ui.js';
import { parseMenuText } from '../menuparse.js';


function emptyMenu() {
  return { days: Array.from({ length: 7 }, () => ({})), notes: '' };
}

export function renderMenu(view, params) {
  const monday = params.get('w') || mondayOf(today());
  const sunday = addDays(monday, 6);
  const getMenu = () => (state.menus[monday] ||= emptyMenu());
  const menu = state.menus[monday] || emptyMenu();
  const isThisWeek = monday === mondayOf(today());
  const todayIdx = isThisWeek ? (new Date().getDay() + 6) % 7 : -1;

  view.innerHTML = `
    <header class="top">
      <button type="button" class="icon-btn" data-week="-7" aria-label="Semana anterior">‹</button>
      <div class="top-title">
        <h1>Menú</h1>
        <p>${rangeLabel(monday, sunday)}</p>
      </div>
      <button type="button" class="icon-btn" data-week="7" aria-label="Semana siguiente">›</button>
    </header>
    <nav class="segmented">
      <a class="on" href="#/menu?w=${monday}">Menú</a>
      <a href="#/compra?w=${monday}">Compra</a>
      <a href="#/precios">Precios</a>
    </nav>

    <div class="actions">
      <button type="button" class="btn" data-paste>Pegar menú</button>
      <button type="button" class="btn ghost" data-copyprev>Copiar semana anterior</button>
    </div>

    ${menu.days.map((d, i) => `
      <section class="card menu-day ${i === todayIdx ? 'is-today' : ''}">
        <h2>${WEEKDAYS[i]} <small>${shortDate(addDays(monday, i))}</small></h2>
        ${MENU_SLOTS.map((s) => `
          <label class="menu-slot">
            <span>${s.name}</span>
            <textarea rows="1" data-bind="days.${i}.${s.id}" placeholder="—">${esc(d[s.id] || '')}</textarea>
          </label>`).join('')}
      </section>`).join('')}

    <section class="card">
      <h2>Notas y recetas de la semana</h2>
      <textarea rows="4" data-bind="notes" placeholder="Recetas, indicaciones de tu coach…">${esc(menu.notes || '')}</textarea>
    </section>
  `;

  bind(view, { day: getMenu });
  autoGrow(view);

  view.addEventListener('click', (e) => {
    const w = e.target.closest('[data-week]');
    if (w) {
      location.hash = `#/menu?w=${addDays(monday, Number(w.dataset.week))}`;
      return;
    }
    if (e.target.closest('[data-copyprev]')) {
      const prev = state.menus[addDays(monday, -7)];
      if (!prev) return toast('La semana anterior está vacía');
      if (hasContent(state.menus[monday]) && !confirm('Esto sustituye el menú de esta semana. ¿Seguimos?')) return;
      state.menus[monday] = JSON.parse(JSON.stringify(prev));
      save();
      rerender();
      toast('Menú copiado');
      return;
    }
    if (e.target.closest('[data-paste]')) openPaste(view, params, monday);
  });
}

function hasContent(menu) {
  return !!menu && (menu.notes || menu.days.some((d) => Object.values(d).some(Boolean)));
}

function openPaste(view, params, monday) {
  const { node, close } = sheet(`
    <h2>Pegar el menú de la semana</h2>
    <p class="muted small">Abre el PDF del menú, selecciona todo el texto, cópialo y pégalo aquí. Reconozco los días (lunes, martes… o "lunes a viernes") y las comidas (desayuno, comida, snack, cena).</p>
    <textarea class="paste" rows="8" placeholder="Lunes a viernes&#10;Comida: …&#10;Cena lunes y martes: …"></textarea>
    <div id="preview"></div>
    <div class="actions">
      <button type="button" class="btn ghost" data-close>Cancelar</button>
      <button type="button" class="btn" data-apply disabled>Usar este menú</button>
    </div>
  `);
  const ta = node.querySelector('textarea');
  const prev = node.querySelector('#preview');
  const apply = node.querySelector('[data-apply]');
  let result = null;

  ta.addEventListener('input', () => {
    result = parseMenuText(ta.value);
    apply.disabled = !result.found;
    if (!ta.value.trim()) { prev.innerHTML = ''; return; }
    if (!result.found) {
      prev.innerHTML = '<p class="muted small">No encuentro días o comidas en este texto. Si el formato es muy distinto, mándame el PDF y adapto el lector.</p>';
      return;
    }
    prev.innerHTML = `<div class="preview">${result.days.map((d, i) => {
      const items = MENU_SLOTS.filter((s) => d[s.id]).map((s) => `<div><b>${s.name}:</b> ${esc(d[s.id])}</div>`).join('');
      return items ? `<div class="pv-day"><h4>${WEEKDAYS[i]}</h4>${items}</div>` : '';
    }).join('')}</div>`;
  });

  apply.addEventListener('click', () => {
    const menu = (state.menus[monday] ||= emptyMenu());
    result.days.forEach((d, i) => {
      for (const [k, v] of Object.entries(d)) menu.days[i][k] = v;
    });
    save();
    close();
    rerender();
    toast('Menú guardado');
  });

  setTimeout(() => ta.focus(), 50);
}
