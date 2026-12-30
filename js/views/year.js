import { save, flush, uid } from '../store.js';
import { getYear, getMonth, goalStats, defaultPlanYear, MONTHS_CAP } from '../plan.js';
import { esc, bind, sheet, rerender, toast } from '../ui.js';
import { putPhoto, deletePhoto, photoURL, compress } from '../photos.js';

const TABS = [
  { id: 'vision', name: 'Visión' },
  { id: 'objetivos', name: 'Objetivos' },
  { id: 'meses', name: 'Meses' },
];

export function renderYear(view, params) {
  const year = Number(params.get('y')) || defaultPlanYear();
  const tab = params.get('t') || 'vision';
  const now = new Date();
  const month = Number(params.get('m')) || (now.getFullYear() === year ? now.getMonth() + 1 : 1);
  const Y = getYear(year);
  const link = (o) => {
    const p = new URLSearchParams({ y: year, t: tab, m: month, ...o });
    return `#/ano?${p}`;
  };

  const st = goalStats(Y);
  let body = '';
  if (tab === 'vision') body = visionTab(Y, year);
  if (tab === 'objetivos') body = goalsTab(Y);
  if (tab === 'meses') body = monthsTab(Y, year, month, link);

  view.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="${link({ y: year - 1 })}" aria-label="Año anterior">‹</a>
      <div class="top-title">
        <h1>Mi ${year}</h1>
        <p>${st.total ? `${st.done} de ${st.total} objetivos conseguidos` : 'Tu plan para el año, en un solo sitio'}</p>
      </div>
      <a class="icon-btn" href="${link({ y: year + 1 })}" aria-label="Año siguiente">›</a>
    </header>
    <nav class="segmented">
      ${TABS.map((t) => `<a href="${link({ t: t.id })}" class="${t.id === tab ? 'on' : ''}">${t.name}</a>`).join('')}
    </nav>
    ${body}
  `;

  bind(view, { day: () => Y }, (node) => {
    if (node.dataset.bind?.endsWith('.done')) {
      node.closest('.goal')?.classList.toggle('done', node.checked);
      if (node.dataset.bind.startsWith('areas.')) rerender();
    }
  });

  view.addEventListener('click', (e) => {
    const t = e.target;
    const add = t.closest('[data-addgoal]');
    if (add) {
      Y.areas[Number(add.dataset.addgoal)].goals.push({ id: uid(), text: '', done: false });
      flush();
      rerender();
      return focusLast(`[data-area="${add.dataset.addgoal}"] .goal textarea`);
    }
    const star = t.closest('[data-star]');
    if (star) {
      const [a, g] = star.dataset.star.split('.').map(Number);
      Y.areas[a].goals[g].star = !Y.areas[a].goals[g].star;
      flush();
      return rerender();
    }
    const delg = t.closest('[data-delgoal]');
    if (delg) {
      const [a, g] = delg.dataset.delgoal.split('.').map(Number);
      Y.areas[a].goals.splice(g, 1);
      flush();
      return rerender();
    }
    if (t.closest('[data-addarea]')) {
      Y.areas.push({ id: uid(), name: 'Nueva área', hint: '', goals: [] });
      flush();
      return rerender();
    }
    const dela = t.closest('[data-delarea]');
    if (dela) {
      const a = Y.areas[Number(dela.dataset.delarea)];
      if (!confirm(`¿Quitar el área "${a.name}" y sus objetivos?`)) return;
      Y.areas.splice(Number(dela.dataset.delarea), 1);
      flush();
      return rerender();
    }
    if (t.closest('[data-addstep]')) {
      getMonth(Y, month).steps.push({ id: uid(), text: '', done: false });
      flush();
      rerender();
      return focusLast('.steps .goal textarea');
    }
    const dels = t.closest('[data-delstep]');
    if (dels) {
      getMonth(Y, month).steps.splice(Number(dels.dataset.delstep), 1);
      flush();
      return rerender();
    }
    if (t.closest('[data-copysteps]')) {
      const prev = getMonth(Y, month - 1).steps.filter((s) => s.text && !s.done);
      if (!prev.length) return toast('No quedan pasos pendientes del mes anterior');
      const mo = getMonth(Y, month);
      prev.forEach((s) => mo.steps.push({ id: uid(), text: s.text, done: false }));
      flush();
      toast(`${prev.length} ${prev.length === 1 ? 'paso pasado' : 'pasos pasados'} a este mes`);
      return rerender();
    }
    if (t.closest('[data-addquote]')) return editQuote(Y, null);
    const tile = t.closest('[data-vision]');
    if (tile) {
      const i = Number(tile.dataset.vision);
      const item = Y.vision[i];
      if (item.type === 'quote') return editQuote(Y, i);
      return viewPhoto(Y, i);
    }
  });

  view.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-addvision]');
    if (!input || !input.files.length) return;
    try {
      for (const f of input.files) {
        const id = `vision-${year}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        await putPhoto(id, await compress(f, 1400));
        Y.vision.push({ type: 'photo', id });
      }
      flush();
      rerender();
    } catch (err) {
      alert('No se ha podido guardar la foto: ' + err.message);
    }
  });

  if (tab === 'vision') fillPhotos(view, Y);
}

function focusLast(selector) {
  setTimeout(() => {
    const all = document.querySelectorAll(selector);
    all[all.length - 1]?.focus();
  }, 60);
}

function visionTab(Y, year) {
  return `
    <section class="card word-card">
      <label for="word">Tu palabra para ${year}</label>
      <input id="word" class="word-input" data-bind="word" value="${esc(Y.word)}" placeholder="calma, crecimiento, brillo…" autocomplete="off">
      <p class="muted small">Una palabra que resuma cómo quieres que se sienta el año.</p>
    </section>

    <section class="card">
      <h2>Tablero de visión</h2>
      <div class="vision-grid">
        ${Y.vision.map((v, i) => v.type === 'quote'
          ? `<button type="button" class="vtile quote" data-vision="${i}"><span>${esc(v.text)}</span></button>`
          : `<button type="button" class="vtile photo" data-vision="${i}" data-photoid="${esc(v.id)}" aria-label="Foto"></button>`).join('')}
        <label class="vtile add">
          <span>+ Foto</span>
          <input type="file" accept="image/*" multiple hidden data-addvision>
        </label>
        <button type="button" class="vtile add" data-addquote><span>+ Frase</span></button>
      </div>
    </section>

    <section class="card">
      <h2>Mirando atrás: ${year - 1}</h2>
      <label class="stack">Lo que he conseguido<textarea rows="2" data-bind="reflection.wins">${esc(Y.reflection.wins)}</textarea></label>
      <label class="stack">Lo que he aprendido<textarea rows="2" data-bind="reflection.lessons">${esc(Y.reflection.lessons)}</textarea></label>
      <label class="stack">Lo que dejo atrás<textarea rows="2" data-bind="reflection.leave">${esc(Y.reflection.leave)}</textarea></label>
    </section>
  `;
}

function goalsTab(Y) {
  return `
    ${starred(Y).length ? `
      <section class="card">
        <div class="card-head"><h2>Prioridades</h2></div>
        ${starred(Y).map(([ai, gi, g]) => goalRow(`areas.${ai}.goals.${gi}`, g, '', '', `${ai}.${gi}`, true)).join('')}
      </section>` : ''}
    ${Y.areas.map((a, ai) => `
      <section class="card area" data-area="${ai}">
        <div class="area-head">
          <input class="title-input" data-bind="areas.${ai}.name" value="${esc(a.name)}" aria-label="Nombre del área">
          <button type="button" class="icon-btn small" data-delarea="${ai}" aria-label="Quitar área">×</button>
        </div>
        ${a.hint ? `<p class="muted small">${esc(a.hint)}</p>` : ''}
        ${a.goals.map((g, gi) => goalRow(`areas.${ai}.goals.${gi}`, g, `data-delgoal="${ai}.${gi}"`, 'Objetivo concreto', `${ai}.${gi}`)).join('')}
        <button type="button" class="btn small ghost" data-addgoal="${ai}">+ Objetivo</button>
      </section>`).join('')}
    <button type="button" class="btn ghost block" data-addarea>+ Añadir área</button>
  `;
}

const starred = (Y) => Y.areas.flatMap((a, ai) => a.goals.map((g, gi) => [ai, gi, g])).filter(([, , g]) => g.star && g.text);

function goalRow(path, g, delAttr, placeholder, starKey = null, readOnly = false) {
  return `
    <div class="goal ${g.done ? 'done' : ''}">
      <label class="check"><input type="checkbox" data-bind="${path}.done" ${g.done ? 'checked' : ''}><span class="box"></span></label>
      ${readOnly ? `<p class="goal-text">${esc(g.text)}</p>` : `<textarea rows="1" data-bind="${path}.text" placeholder="${placeholder}">${esc(g.text)}</textarea>`}
      ${starKey ? `<button type="button" class="star-btn ${g.star ? 'on' : ''}" data-star="${starKey}" aria-label="${g.star ? 'Quitar de prioridades' : 'Marcar como prioridad'}">${g.star ? '★' : '☆'}</button>` : ''}
      ${readOnly ? '' : `<button type="button" class="icon-btn small" ${delAttr} aria-label="Quitar">×</button>`}
    </div>`;
}

function monthsTab(Y, year, month, link) {
  const mo = getMonth(Y, month);
  const q = Math.ceil(month / 3);
  Y.quarters[q] ||= { focus: '' };
  return `
    <div class="month-chips">
      ${MONTHS_CAP.map((name, i) => `<a href="${link({ m: i + 1 })}" class="chip ${i + 1 === month ? 'on' : ''}">${name.slice(0, 3)}</a>`).join('')}
    </div>

    <section class="card">
      <h2>${MONTHS_CAP[month - 1]} ${year}</h2>
      <label class="stack">Foco del trimestre ${q}<textarea rows="1" data-bind="quarters.${q}.focus" placeholder="Lo más importante de estos tres meses">${esc(Y.quarters[q].focus)}</textarea></label>
      <label class="stack">Foco del mes<textarea rows="1" data-bind="months.${month}.focus" placeholder="¿En qué me centro este mes?">${esc(mo.focus)}</textarea></label>
    </section>

    <section class="card steps">
      <h2>Pasos pequeños</h2>
      ${mo.steps.map((s, i) => goalRow(`months.${month}.steps.${i}`, s, `data-delstep="${i}"`, 'Un paso que puedas hacer este mes')).join('')}
      <div class="actions tight">
        <button type="button" class="btn small ghost" data-addstep>+ Paso</button>
        ${month > 1 ? '<button type="button" class="btn small ghost" data-copysteps>Traer pendientes del mes anterior</button>' : ''}
      </div>
    </section>

    <section class="card">
      <h2>Revisión del mes</h2>
      <label class="stack">¿Cómo ha ido?<textarea rows="2" data-bind="months.${month}.review.check">${esc(mo.review.check)}</textarea></label>
      <label class="stack">¿Qué ajusto?<textarea rows="2" data-bind="months.${month}.review.adjust">${esc(mo.review.adjust)}</textarea></label>
      <label class="stack">¿Qué celebro?<textarea rows="2" data-bind="months.${month}.review.celebrate">${esc(mo.review.celebrate)}</textarea></label>
    </section>
  `;
}

async function fillPhotos(view, Y) {
  for (const tile of view.querySelectorAll('[data-photoid]')) {
    const url = await photoURL(tile.dataset.photoid);
    if (url) tile.style.backgroundImage = `url('${url}')`;
  }
}

async function viewPhoto(Y, i) {
  const item = Y.vision[i];
  const url = await photoURL(item.id);
  const { node, close } = sheet(`
    <img class="photo-full" src="${url}" alt="">
    <div class="actions">
      <button type="button" class="btn ghost" data-del>Quitar del tablero</button>
      <button type="button" class="btn" data-close>Cerrar</button>
    </div>`);
  node.querySelector('[data-del]').addEventListener('click', async () => {
    if (!confirm('¿Quitar esta foto del tablero?')) return;
    Y.vision.splice(i, 1);
    flush();
    await deletePhoto(item.id);
    close();
    rerender();
  });
}

function editQuote(Y, i) {
  const item = i == null ? null : Y.vision[i];
  const { node, close } = sheet(`
    <h2>${item ? 'Editar frase' : 'Nueva frase'}</h2>
    <textarea class="quote-input" rows="3" placeholder="Hecho es mejor que perfecto">${esc(item?.text || '')}</textarea>
    <div class="actions">
      ${item ? '<button type="button" class="btn ghost" data-del>Quitar</button>' : '<button type="button" class="btn ghost" data-close>Cancelar</button>'}
      <button type="button" class="btn" data-ok>Guardar</button>
    </div>`);
  const ta = node.querySelector('textarea');
  setTimeout(() => ta.focus(), 50);
  node.querySelector('[data-ok]').addEventListener('click', () => {
    const text = ta.value.trim();
    if (!text) return close();
    if (item) item.text = text; else Y.vision.push({ type: 'quote', text });
    save();
    flush();
    close();
    rerender();
  });
  node.querySelector('[data-del]')?.addEventListener('click', () => {
    Y.vision.splice(i, 1);
    flush();
    close();
    rerender();
  });
}
