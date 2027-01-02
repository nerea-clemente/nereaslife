import { state, save, flush, MOMENTS, uid, exportBackup, replaceState } from '../store.js';
import { importRoutine } from '../routine.js';
import { importForMe } from './forme.js';
import { importChallenge } from './challenge.js';
import { getYear } from '../plan.js';
import { today, diffDays, iso } from '../dates.js';
import { esc, bind, toast, shareFile, rerender } from '../ui.js';
import { allPhotos, putPhoto, blobToDataURL } from '../photos.js';
import { isThumbKey } from '../memories.js';
import { vevent, openCalendarFile } from '../ics.js';
import { finMonthOf, inFinMonth } from '../finmonth.js';
import { setTransferDone } from '../budget.js';
import { money } from '../money.js';


export function renderSettings(view) {
  const st = state.settings;
  const last = st.lastBackup ? diffDays(today(), iso(new Date(st.lastBackup))) : null;
  const backupText = last == null ? 'Todavía no has hecho ninguna copia.'
    : last === 0 ? 'Última copia: hoy.'
    : `Última copia: hace ${last} ${last === 1 ? 'día' : 'días'}.`;

  view.innerHTML = `
    <header class="top"><div class="top-title left"><h1>Ajustes</h1></div></header>

    <section class="card">
      <h2>Tú</h2>
      <label class="stack">Tu nombre<input class="field" data-bind="name" value="${esc(st.name)}"></label>
      <label class="stack">Nombre de tu coach <small>(sale en el PDF)</small><input class="field" data-bind="coachName" value="${esc(st.coachName)}" placeholder="Opcional"></label>
    </section>

    <section class="card">
      <h2>Suplementos y medicación</h2>
      <div id="supps">
        ${st.supplements.map((s, i) => `
          <div class="supp-row">
            <input class="field" data-bind="supplements.${i}.name" value="${esc(s.name)}" placeholder="Nombre">
            <input class="field" data-bind="supplements.${i}.dose" value="${esc(s.dose)}" placeholder="Dosis">
            <select class="field" data-bind="supplements.${i}.moment">
              ${MOMENTS.map((m) => `<option value="${m.id}" ${m.id === s.moment ? 'selected' : ''}>${m.name}</option>`).join('')}
            </select>
            <button type="button" class="icon-btn small" data-delsupp="${i}" aria-label="Quitar">×</button>
          </div>`).join('')}
      </div>
      <button type="button" class="btn small ghost" data-addsupp>+ Añadir</button>
      <div class="row-label reminders-label">Recordatorios</div>
      ${MOMENTS.filter((m) => st.supplements.some((x) => x.moment === m.id)).map((m) => `
        <div class="inline-field"><label>${m.name}</label><input type="time" class="time" data-bind="suppTimes.${m.id}" value="${esc(st.suppTimes?.[m.id] || '')}"></div>`).join('')}
      <button type="button" class="btn small" data-suppcal>Añadir recordatorios al calendario</button>
    </section>

    <section class="card">
      <h2>Agua</h2>
      <div class="inline-field"><label>Tamaño de tu owala (ml)</label><input type="number" inputmode="numeric" class="field num" data-bind="bottleMl" data-type="number" value="${st.bottleMl}"></div>
      <div class="inline-field"><label>Owalas al día</label><input type="number" inputmode="decimal" step="0.5" class="field num" data-bind="waterGoal" data-type="number" value="${st.waterGoal}"></div>
      <p class="muted small">La Owala FreeSip de 24 oz son 710 ml y la de 32 oz, 946 ml. Mira el número que viene en la base.</p>
    </section>

    <section class="card">
      <h2>Hábitos</h2>
      ${(st.habits || []).map((h, i) => `
        <div class="habit-row">
          <input class="field" data-bind="habits.${i}.name" value="${esc(h.name)}" placeholder="Nombre del hábito">
          <button type="button" class="icon-btn small" data-delhabit="${i}" aria-label="Quitar">×</button>
        </div>`).join('')}
      <button type="button" class="btn small ghost" data-addhabit>+ Añadir hábito</button>
    </section>

    <section class="card">
      <h2>Pasos, entrenos y sueño desde Salud</h2>
      <p class="small">Una web no puede leer Salud directamente, pero un atajo del iPhone sí. Se prepara una vez en la app Atajos (Shortcuts), con un atajo llamado <b>Salud Nereas</b>. Acciones, con su nombre en inglés:</p>
      <ol class="steps-list small">
        <li><b>Find Health Samples</b>: Type Steps, Start Date is Today, Group By Day. Luego <b>Calculate Statistics</b> (Sum).</li>
        <li><b>Find Health Samples</b>: Type Exercise Minutes, Start Date is Today, Group By Day. Luego <b>Calculate Statistics</b> (Sum).</li>
        <li><b>Find Health Samples</b>: Type Sleep Analysis, Start Date is in the last 1 day, Value is not In Bed, Value is not Awake. Luego <b>Get Details of Health Sample</b> (Duration) y <b>Calculate Statistics</b> (Sum).</li>
        <li><b>Text</b>, con tres líneas: pasos y su número; ejercicio y sus minutos; sueño y la suma del sueño.</li>
        <li><b>Copy to Clipboard</b> el texto.</li>
      </ol>
      <p class="small">Después, en Inicio (toca los pasos) o en el Diario: <b>Traer de Salud</b>, vuelve a la app y <b>Pegar de Salud</b>.</p>
    </section>

    <section class="card">
      <h2>Ciclo</h2>
      <p class="muted small">Se usan hasta que haya reglas registradas; después calculo tu media.</p>
      <div class="inline-field"><label>Duración del ciclo (días)</label><input type="number" inputmode="numeric" class="field num" data-bind="cycleLength" data-type="number" value="${st.cycleLength}"></div>
      <div class="inline-field"><label>Duración de la regla (días)</label><input type="number" inputmode="numeric" class="field num" data-bind="periodLength" data-type="number" value="${st.periodLength}"></div>
    </section>

    <section class="card">
      <h2>Copia de seguridad</h2>
      <p class="small">Todo se guarda solo en este iPhone. Haz una copia de vez en cuando y guárdala en Archivos o iCloud Drive por si cambias de móvil o borras la app.</p>
      <p class="muted small">${backupText}</p>
      <label class="check">
        <input type="checkbox" id="backupphotos" checked>
        <span class="box"></span>
        <span>Incluir recuerdos y fotos de comidas <small>(la copia ocupa más)</small></span>
      </label>
      <label class="check">
        <input type="checkbox" id="backupreto">
        <span class="box"></span>
        <span>Incluir también las fotos de progreso del reto</span>
      </label>
      <div class="actions">
        <button type="button" class="btn" data-backup>Hacer copia</button>
        <label class="btn ghost">Restaurar o importar<input type="file" accept=".json,application/json" hidden data-restore></label>
      </div>
    </section>

    <p class="muted small center">Nereas Life | versión 0.4</p>
  `;

  bind(view, { day: () => st });

  view.addEventListener('click', async (e) => {
    if (e.target.closest('[data-addsupp]')) {
      st.supplements.push({ id: uid(), name: '', dose: '', moment: 'cualquiera' });
      flush();
      rerender();
      return;
    }
    const del = e.target.closest('[data-delsupp]');
    if (del) {
      const s = st.supplements[Number(del.dataset.delsupp)];
      if (!confirm(`¿Quitar ${s.name || 'este suplemento'}? Lo ya apuntado en días anteriores se queda guardado.`)) return;
      st.supplements.splice(Number(del.dataset.delsupp), 1);
      flush();
      rerender();
      return;
    }
    if (e.target.closest('[data-addhabit]')) {
      st.habits ||= [];
      st.habits.push({ id: uid(), name: '' });
      flush();
      rerender();
      setTimeout(() => view.querySelector(`[data-bind="habits.${st.habits.length - 1}.name"]`)?.focus(), 50);
      return;
    }
    const dh = e.target.closest('[data-delhabit]');
    if (dh) {
      const h = st.habits[Number(dh.dataset.delhabit)];
      if (!confirm(`¿Quitar ${h.name || 'este hábito'}? Los días ya marcados se quedan guardados.`)) return;
      st.habits.splice(Number(dh.dataset.delhabit), 1);
      flush();
      rerender();
      return;
    }
    if (e.target.closest('[data-suppcal]')) {
      flush();
      const events = MOMENTS.map((m) => {
        const items = st.supplements.filter((x) => x.moment === m.id && x.name);
        const time = st.suppTimes?.[m.id];
        if (!items.length || !time) return null;
        return vevent({
          uid: `supp-${m.id}`,
          date: today(),
          time,
          minutes: 5,
          title: `Toma: ${items.map((x) => x.name + (x.dose ? ` (${x.dose})` : '')).join(', ')}`,
          note: 'Recordatorio de Nereas Life. Márcalo en el diario cuando lo tomes.',
          alarm: '0',
          rrule: 'FREQ=DAILY',
        });
      }).filter(Boolean);
      if (!events.length) return toast('Pon una hora a alguna toma');
      openCalendarFile(events, 'suplementos.ics');
      return;
    }
    if (e.target.closest('[data-backup]')) {
      let json = exportBackup();
      const withPhotos = view.querySelector('#backupphotos').checked;
      const withReto = view.querySelector('#backupreto').checked;
      if (withPhotos || withReto) {
        toast('Preparando la copia…');
        const data = JSON.parse(json);
        data.photos = {};
        for (const p of await allPhotos()) {
          if (isThumbKey(p.id)) continue; // las miniaturas se rehacen al restaurar
          const reto = String(p.id).startsWith('reto-');
          if (reto ? !withReto : !withPhotos) continue;
          data.photos[p.id] = await blobToDataURL(p.blob);
        }
        json = JSON.stringify(data);
      }
      const blob = new Blob([json], { type: 'application/json' });
      const r = await shareFile(blob, `nereaslife-copia-${today()}.json`, 'Copia de Nereas Life');
      if (r !== 'cancelled') toast('Copia creada');
      rerender();
    }
  });

  view.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-restore]');
    if (!input || !input.files[0]) return;
    try {
      const data = JSON.parse(await input.files[0].text());
      if (data.kind === 'nereaslife-cycle') {
        const entries = Object.entries(data.days || {});
        let added = 0;
        for (const [date, flow] of entries) {
          const cur = state.cycle.days[date];
          if (cur?.flow) continue;
          state.cycle.days[date] = { symptoms: [], ...(cur || {}), flow };
          added++;
        }
        flush();
        toast(added ? `${added} días de regla importados` : 'Ya tenías estos días');
        input.value = '';
        return;
      }
      if (data.kind === 'nereaslife-year') {
        const Y = getYear(data.year);
        const has = Y.areas.some((a) => a.goals.some((g) => g.text));
        if (has && !confirm(`Esto cambia tus objetivos de ${data.year} por los del archivo. ¿Seguimos?`)) { input.value = ''; return; }
        Y.areas = data.areas.map((a) => ({ id: uid(), name: a.name, hint: '', goals: a.goals.map((g) => ({ id: uid(), text: g.text, done: false, star: !!g.star })) }));
        flush();
        toast(`Objetivos de ${data.year} importados`);
        input.value = '';
        location.hash = `#/ano?y=${data.year}&t=objetivos`;
        return;
      }
      if (data.kind === 'nereaslife-challenge') {
        importChallenge(data);
        flush();
        toast(`${data.challenge.name} importado: lo tienes en Inicio`);
        input.value = '';
        return;
      }
      if (data.kind === 'nereaslife-forme') {
        importForMe(data);
        flush();
        toast('Para mí importado: lo tienes en Inicio');
        input.value = '';
        return;
      }
      if (data.kind === 'nereaslife-routine') {
        importRoutine(data);
        flush();
        toast('Rutina importada: la tienes en Inicio');
        input.value = '';
        return;
      }
      if (data.kind === 'nereaslife-money') {
        const m = money();
        const hasTx = m.tx.length > 0;
        if (!confirm(`Esto pone tu presupuesto${hasTx ? '. Tus movimientos ya apuntados se quedan' : ''}. ¿Seguimos?`)) { input.value = ''; return; }
        const d = data.money || {};
        for (const k of ['currency', 'alt', 'altRate', 'income', 'incomeNote', 'weekly', 'taxiMax', 'since', 'stores', 'transferWords', 'holidays', 'klarnaFreeSince']) if (d[k] !== undefined) m[k] = d[k];
        delete m.businessName;
        if (d.startBalance) m.startBalance = { ...(m.startBalance || {}), ...d.startBalance };
        for (const id of data.remove?.transfers || []) {
          m.transfers = (m.transfers || []).filter((t) => t.id !== id);
          for (const done of Object.values(m.transfersDone || {})) delete done[id];
        }
        // Movimientos ya hechos que trae el archivo: se actualizan si ya estaban.
        for (const t of d.tx || []) { const i = m.tx.findIndex((x) => x.id === t.id); if (i >= 0) m.tx[i] = t; else m.tx.push(t); }
        // Transferencias que se marcaron como hechas y no lo estaban.
        for (const u of data.undone || []) { const tr = (m.transfers || []).find((x) => x.id === u.transfer); if (!tr) continue; setTransferDone(tr, u.month, false); if (u.skip) m.transfersDone[u.month][tr.id] = 'skip'; }
        for (const [mo, done] of Object.entries(d.transfersDone || {})) m.transfersDone = { ...(m.transfersDone || {}), [mo]: { ...(m.transfersDone?.[mo] || {}), ...done } };
        // Listas con id: se actualizan las que ya estaban y se añaden las nuevas.
        for (const k of ['transfers', 'trips']) {
          m[k] ||= [];
          for (const x of d[k] || []) { const i = m[k].findIndex((y) => y.id === x.id); if (i >= 0) m[k][i] = { ...m[k][i], ...x }; else m[k].push(x); }
        }
        if (d.categories) {
          // Se conservan las categorías con movimientos que no estén en el archivo.
          const keep = m.categories.filter((c) => !d.categories.some((n) => n.id === c.id) && m.tx.some((t) => t.cat === c.id));
          m.categories = [...d.categories, ...keep];
        }
        if (d.fixed) {
          m.fixed = d.fixed;
          // Los fijos ya apuntados pasan a su categoría nueva, y los de este mes toman el importe nuevo.
          const fixedCats = new Set(d.fixed.map((f) => f.cat));
          for (const t of m.tx) {
            const f = d.fixed.find((x) => x.name === t.note);
            if (!f || t.type !== 'gasto' || !(fixedCats.has(t.cat) || t.cat === 'fijos')) continue;
            t.cat = f.cat;
            if (inFinMonth(t.date, finMonthOf(today())) && Number(f.amount)) t.amount = Number(f.amount);
          }
        }
        if (d.rules) m.rules = { ...(m.rules || {}), ...d.rules };
        // Si ya se importó antes, se actualiza en vez de duplicarse.
        for (const g of d.goals || []) {
          const cur = m.goals.find((x) => x.id === g.id);
          if (cur) Object.assign(cur, g); else m.goals.push(g);
        }
        let ev = 0;
        for (const e of data.events || []) {
          const i = state.events.findIndex((x) => x.id === e.id);
          if (i >= 0) state.events[i] = e; else { state.events.push(e); ev++; }
        }
        flush();
        toast(`Presupuesto importado${data.version ? ` (${data.version})` : ''}${ev ? ` y ${ev} recordatorios en la agenda` : ''}`);
        input.value = '';
        return;
      }
      if (!data.days || !data.settings) throw new Error('No parece una copia de Nereas Life');
      if (!confirm('Esto sustituye todo lo que hay ahora en la app por la copia. ¿Seguimos?')) return;
      const photos = data.photos || {};
      delete data.photos;
      for (const [id, url] of Object.entries(photos)) {
        await putPhoto(id, await (await fetch(url)).blob());
      }
      replaceState(data);
      toast('Copia restaurada');
      rerender();
    } catch (err) {
      alert('No se ha podido leer la copia: ' + err.message);
    }
  });

  view.addEventListener('input', () => save());
}
