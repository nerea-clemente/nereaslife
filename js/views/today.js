import { state, getDay, getCycleDay, peekCycleDay, peekDay, dayHasData, MEAL_SLOTS, MOMENTS, save } from '../store.js';
import { today, addDays, longDate, relativeName, nowTime, mondayOf, weekdayIndex, WEEKDAYS } from '../dates.js';
import { infoFor, FLOWS, SYMPTOMS } from '../cycle.js';
import { esc, chips, scale, bind, autoGrow, toast, sheet } from '../ui.js';
import { putPhoto, deletePhoto, photoURL, compress } from '../photos.js';
import { waterHtml, bindWater } from '../water.js';
import { habitsHtml, bindHabits } from '../habits.js';

export const FEELS = [
  { value: 'bien', label: 'Bien' },
  { value: 'regular', label: 'Regular' },
  { value: 'mal', label: 'Mal' },
];
export const LEVELS = [
  { value: '0', label: 'Nada' },
  { value: '1', label: 'Leve' },
  { value: '2', label: 'Moderada' },
  { value: '3', label: 'Mucha' },
];
export const GYM_TYPES = ['Fuerza', 'Cardio', 'Clase', 'Pilates / yoga', 'Paseo largo', 'Otro'];
export const BRISTOL = [
  'Tipo 1 · bolitas duras',
  'Tipo 2 · salchicha con bultos',
  'Tipo 3 · salchicha con grietas',
  'Tipo 4 · lisa y blanda',
  'Tipo 5 · trozos blandos',
  'Tipo 6 · pastosa',
  'Tipo 7 · líquida',
];

export function plannedMeals(date) {
  const menu = state.menus[mondayOf(date)];
  return menu?.days?.[weekdayIndex(date)] || {};
}

export function renderToday(view, params) {
  const date = params.get('d') || today();
  const day = getDay(date);
  // Pasos que llegan desde un atajo de Salud: #/hoy?pasos=8421
  const incoming = Number(String(params.get('pasos') || '').replace(/\D/g, ''));
  if (incoming) {
    day.steps = incoming;
    save();
    setTimeout(() => toast(`${incoming.toLocaleString('es-ES')} pasos guardados`), 300);
  }
  const cyc = peekCycleDay(date) || { flow: null, symptoms: [] };
  const info = infoFor(date);
  const plan = plannedMeals(date);
  const isToday = date === today();

  const mealsHtml = MEAL_SLOTS.map((s) => {
    const m = day.meals[s.id];
    const p = plan[s.id];
    return `
      <div class="meal" data-slot="${s.id}">
        <div class="meal-head">
          <h3>${s.name}</h3>
          <div class="time-wrap">
            <input type="time" class="time" data-bind="meals.${s.id}.time" value="${esc(m.time)}" aria-label="Hora ${s.name}">
            <button type="button" class="link" data-now="${s.id}">Ahora</button>
          </div>
        </div>
        ${p ? `<div class="plan"><span><b>Menú:</b> ${esc(p)}</span><button type="button" class="link" data-useplan="${s.id}">Lo he comido</button></div>` : ''}
        <textarea rows="1" data-bind="meals.${s.id}.text" placeholder="${s.id === 'extra' ? 'Algo fuera del menú, picoteo…' : '¿Qué has comido?'}">${esc(m.text)}</textarea>
        <div class="photos" data-photos="${s.id}"></div>
        <div class="row-label">Cómo me ha sentado</div>
        ${chips(`meals.${s.id}.feel`, FEELS, m.feel)}
      </div>`;
  }).join('');

  const supps = state.settings.supplements;
  const suppsHtml = MOMENTS.map((mo) => {
    const items = supps.filter((s) => s.moment === mo.id);
    if (!items.length) return '';
    return `<div class="moment"><div class="row-label">${mo.name}</div>${items
      .map((s) => `
        <label class="check">
          <input type="checkbox" data-bind="supps.${s.id}" ${day.supps[s.id] ? 'checked' : ''}>
          <span class="box"></span>
          <span>${esc(s.name)}${s.dose ? ` <small>${esc(s.dose)}</small>` : ''}</span>
        </label>`).join('')}</div>`;
  }).join('');

  const cycleLine = info
    ? `Día ${info.day} del ciclo · ${info.phase.name}`
    : 'Marca el primer día de tu regla para ver el día del ciclo';

  view.innerHTML = `
    <header class="top">
      <div class="top-title left">
        <h1>${relativeName(date)}</h1>
        <p>${longDate(date)}</p>
      </div>
      ${!isToday ? `<button type="button" class="back-today" data-today>Hoy</button>` : ''}
    </header>
    <nav class="week-strip" aria-label="Semana">
      <button type="button" class="ws-arrow" data-go="-7" aria-label="Semana anterior">‹</button>
      ${Array.from({ length: 7 }, (_, i) => {
        const d = addDays(mondayOf(date), i);
        const rec = peekDay(d);
        return `<button type="button" class="ws-day ${d === date ? 'on' : ''} ${d === today() ? 'is-today' : ''}" data-date="${d}" aria-label="${longDate(d)}">
          <small>${WEEKDAYS[i].slice(0, 3)}</small><b>${Number(d.slice(8))}</b><i class="${rec && dayHasData(rec) ? 'has' : ''}"></i>
        </button>`;
      }).join('')}
      <button type="button" class="ws-arrow" data-go="7" aria-label="Semana siguiente">›</button>
    </nav>

    <a class="cycle-strip phase-${info ? info.phase.id : 'none'}" href="#/ciclo">${cycleLine}</a>

    <section class="card" id="comidas">
      <h2>Comidas</h2>
      ${mealsHtml}
    </section>

    <section class="card" id="agua">
      <h2>Agua</h2>
      ${waterHtml(date)}
    </section>

    <section class="card">
      <div class="card-head"><h2>Suplementos y medicación</h2><span class="count" id="supp-count"></span></div>
      ${suppsHtml || '<p class="muted">Añade tus suplementos en Ajustes.</p>'}
    </section>

    <section class="card">
      <div class="card-head"><h2>Digestión</h2><a class="link" href="#/patrones">Ver patrones ›</a></div>
      <div class="row-label">Hinchazón / distensión</div>
      ${chips('digestion.hinchazon', LEVELS, day.digestion.hinchazon)}
      <input type="text" class="field" data-bind="digestion.hinchazonDonde" value="${esc(day.digestion.hinchazonDonde)}" placeholder="¿Dónde y cuándo? (p. ej. tripa baja después de cenar)">
      <div class="row-label">Gases</div>
      ${chips('digestion.gases', LEVELS, day.digestion.gases)}
      <div class="row-label">Deposiciones</div>
      <div id="depos"></div>
      <button type="button" class="btn small ghost" data-adddepo>+ Añadir deposición</button>
    </section>

    <section class="card">
      <h2>Sueño y estrés</h2>
      <div class="inline-field">
        <label for="sleep-h">Horas de sueño</label>
        <input id="sleep-h" type="number" inputmode="decimal" step="0.5" min="0" max="16" class="field num" data-bind="sleep.hours" data-type="number" value="${day.sleep.hours ?? ''}" placeholder="7,5">
      </div>
      <div class="row-label">Calidad del sueño <small>1 fatal · 5 genial</small></div>
      ${chips('sleep.quality', scale(5), day.sleep.quality, { type: 'number' })}
      <div class="row-label">Nivel de estrés <small>1 nada · 5 mucho</small></div>
      ${chips('stress', scale(5), day.stress, { type: 'number' })}
    </section>

    <section class="card">
      <h2>Movimiento</h2>
      <div class="row-label">Gimnasio</div>
      ${chips('gym.done', [{ value: 'true', label: 'He ido' }, { value: 'false', label: 'Hoy no' }], day.gym.done, { type: 'bool' })}
      <div class="gym-type ${day.gym.done === true ? '' : 'hidden'}">
        <div class="row-label">¿Qué has hecho?</div>
        ${chips('gym.type', GYM_TYPES.map((g) => ({ value: g, label: g })), day.gym.type)}
      </div>
      <div class="inline-field">
        <label for="steps">Pasos</label>
        <input id="steps" type="number" inputmode="numeric" min="0" class="field num wide" data-bind="steps" data-type="number" value="${day.steps ?? ''}" placeholder="8000">
      </div>
      <div class="actions tight">
        <a class="btn small ghost" href="shortcuts://run-shortcut?name=${encodeURIComponent('Pasos Nereas')}">Abrir atajo de Salud</a>
        <button type="button" class="btn small ghost" data-pastesteps>Pegar pasos</button>
      </div>
    </section>

    <section class="card">
      <h2>Hábitos</h2>
      ${habitsHtml(date)}
    </section>

    <section class="card">
      <h2>Ciclo</h2>
      <div class="row-label">Regla</div>
      ${chips('flow', FLOWS.map((f) => ({ value: f.id, label: f.name })), cyc.flow, { scope: 'cycle' })}
      <div class="row-label">Síntomas</div>
      ${chips('symptoms', SYMPTOMS.map((s) => ({ value: s, label: s })), cyc.symptoms, { scope: 'cycle', multi: true })}
    </section>

    <section class="card">
      <h2>Notas</h2>
      <textarea rows="3" data-bind="notes" placeholder="Cómo te has sentido, emociones, algo que quieras contarle a tu coach…">${esc(day.notes)}</textarea>
    </section>
  `;

  const updateCount = () => {
    const done = supps.filter((s) => day.supps[s.id]).length;
    const c = view.querySelector('#supp-count');
    if (c) c.textContent = supps.length ? `${done} de ${supps.length}` : '';
  };

  const renderDepos = () => {
    const box = view.querySelector('#depos');
    const list = day.digestion.deposiciones;
    box.innerHTML = list.length
      ? list.map((d, i) => `
        <div class="depo">
          <input type="time" class="time" data-depo="${i}" data-field="time" value="${esc(d.time)}">
          <select class="field" data-depo="${i}" data-field="bristol">
            <option value="">¿Cómo ha sido?</option>
            ${BRISTOL.map((b, j) => `<option value="${j + 1}" ${Number(d.bristol) === j + 1 ? 'selected' : ''}>${b}</option>`).join('')}
          </select>
          <button type="button" class="icon-btn small" data-deldepo="${i}" aria-label="Quitar">×</button>
        </div>`).join('')
      : '<p class="muted small">Ninguna apuntada.</p>';
  };

  bind(view, { day: () => day, cycle: () => getCycleDay(date) }, (node) => {
    if (node.dataset.bind?.startsWith('supps.')) updateCount();
    if (node.dataset.chip === 'gym.done') {
      view.querySelector('.gym-type').classList.toggle('hidden', day.gym.done !== true);
    }
    if (node.dataset.chip === 'flow') {
      // Cambia el día del ciclo: refresca la franja superior.
      const inf = infoFor(date);
      const strip = view.querySelector('.cycle-strip');
      strip.className = `cycle-strip phase-${inf ? inf.phase.id : 'none'}`;
      strip.textContent = inf ? `Día ${inf.day} del ciclo · ${inf.phase.name}` : 'Marca el primer día de tu regla para ver el día del ciclo';
    }
  });

  const renderPhotos = async (slot) => {
    const box = view.querySelector(`[data-photos="${slot}"]`);
    const ids = day.meals[slot].photos || [];
    const thumbs = await Promise.all(ids.map(async (id) => {
      const url = await photoURL(id);
      return url ? `<button type="button" class="thumb" data-viewphoto="${slot}|${id}" style="background-image:url('${url}')" aria-label="Ver foto"></button>` : '';
    }));
    box.innerHTML = `${thumbs.join('')}
      <label class="add-photo" aria-label="Añadir foto">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
        <span>${ids.length ? '' : 'Foto'}</span>
        <input type="file" accept="image/*" multiple hidden data-addphoto="${slot}">
      </label>`;
  };

  view.addEventListener('change', async (e) => {
    const add = e.target.closest('[data-addphoto]');
    if (add) {
      const slot = add.dataset.addphoto;
      const files = [...add.files];
      if (!files.length) return;
      const meal = day.meals[slot];
      meal.photos ||= [];
      try {
        for (const f of files) {
          const id = `${date}-${slot}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
          await putPhoto(id, await compress(f));
          meal.photos.push(id);
        }
        if (!meal.time && isToday) {
          const time = view.querySelector(`[data-bind="meals.${slot}.time"]`);
          time.value = nowTime();
          time.dispatchEvent(new Event('input', { bubbles: true }));
        }
        save();
        renderPhotos(slot);
      } catch (err) {
        alert('No se ha podido guardar la foto: ' + err.message);
      }
      return;
    }
    const n = e.target.closest('[data-depo]');
    if (!n) return;
    const item = day.digestion.deposiciones[Number(n.dataset.depo)];
    item[n.dataset.field] = n.dataset.field === 'bristol' ? (n.value ? Number(n.value) : null) : n.value;
    save();
  });

  view.addEventListener('click', (e) => {
    const t = e.target;
    const go = t.closest('[data-go]');
    if (go) return navigate(addDays(date, Number(go.dataset.go)));
    const pick = t.closest('[data-date]');
    if (pick) return navigate(pick.dataset.date);
    if (t.closest('[data-today]')) return navigate(today());
    const now = t.closest('[data-now]');
    if (now) {
      const input = view.querySelector(`[data-bind="meals.${now.dataset.now}.time"]`);
      input.value = nowTime();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const use = t.closest('[data-useplan]');
    if (use) {
      const id = use.dataset.useplan;
      const ta = view.querySelector(`[data-bind="meals.${id}.text"]`);
      ta.value = ta.value ? `${ta.value}\n${plan[id]}` : plan[id];
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      const time = view.querySelector(`[data-bind="meals.${id}.time"]`);
      if (!time.value && isToday) {
        time.value = nowTime();
        time.dispatchEvent(new Event('input', { bubbles: true }));
      }
      toast('Apuntado');
      return;
    }
    const vp = t.closest('[data-viewphoto]');
    if (vp) {
      const [slot, id] = vp.dataset.viewphoto.split('|');
      photoURL(id).then((url) => {
        const { node, close } = sheet(`
          <img class="photo-full" src="${url}" alt="">
          <div class="actions">
            <button type="button" class="btn ghost" data-delphoto>Borrar foto</button>
            <button type="button" class="btn" data-close>Cerrar</button>
          </div>`);
        node.querySelector('[data-delphoto]').addEventListener('click', async () => {
          if (!confirm('¿Borrar esta foto?')) return;
          const list = day.meals[slot].photos;
          list.splice(list.indexOf(id), 1);
          save();
          await deletePhoto(id);
          close();
          renderPhotos(slot);
        });
      });
      return;
    }
    if (t.closest('[data-pastesteps]')) {
      navigator.clipboard?.readText?.().then((txt) => {
        const n = Number(String(txt).replace(/[^\d]/g, ''));
        if (!n || n > 200000) return toast('No hay pasos copiados');
        const input = view.querySelector('#steps');
        input.value = n;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        toast(`${n.toLocaleString('es-ES')} pasos`);
      }).catch(() => toast('No he podido leer lo copiado'));
      return;
    }
    if (t.closest('[data-adddepo]')) {
      day.digestion.deposiciones.push({ time: isToday ? nowTime() : '', bristol: null });
      save();
      renderDepos();
      return;
    }
    const del = t.closest('[data-deldepo]');
    if (del) {
      day.digestion.deposiciones.splice(Number(del.dataset.deldepo), 1);
      save();
      renderDepos();
    }
  });

  const focus = params.get('f');
  if (focus) {
    setTimeout(() => {
      const target = view.querySelector(focus === 'pasos' ? '#steps' : focus === 'agua' ? '#agua' : '#comidas');
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (focus === 'pasos') target?.focus({ preventScroll: true });
    }, 80);
  }

  bindWater(view);
  bindHabits(view);
  renderDepos();
  MEAL_SLOTS.forEach((s) => renderPhotos(s.id));
  updateCount();
  autoGrow(view);
}

function navigate(date) {
  location.hash = date === today() ? '#/hoy' : `#/hoy?d=${date}`;
}
