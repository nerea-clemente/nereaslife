import { state, save, flush, MOMENTS, uid, exportBackup, replaceState } from '../store.js';
import { today, diffDays, iso } from '../dates.js';
import { esc, bind, toast, shareFile, rerender } from '../ui.js';
import { allPhotos, putPhoto, blobToDataURL } from '../photos.js';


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
        <span>Incluir las fotos <small>(la copia ocupa más)</small></span>
      </label>
      <div class="actions">
        <button type="button" class="btn" data-backup>Hacer copia</button>
        <label class="btn ghost">Restaurar o importar<input type="file" accept=".json,application/json" hidden data-restore></label>
      </div>
    </section>

    <p class="muted small center">Nereas Life · versión 0.3</p>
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
    if (e.target.closest('[data-backup]')) {
      let json = exportBackup();
      if (view.querySelector('#backupphotos').checked) {
        const data = JSON.parse(json);
        data.photos = {};
        for (const p of await allPhotos()) data.photos[p.id] = await blobToDataURL(p.blob);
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
