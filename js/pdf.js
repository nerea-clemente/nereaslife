import { state, peekDay, peekCycleDay, MEAL_SLOTS, MOMENTS, dayHasData } from './store.js';
import { eachDay, longDate, rangeLabel } from './dates.js';
import { infoFor, stats, FLOWS } from './cycle.js';
import { BRISTOL } from './views/today.js';
import { photoForPdf } from './photos.js';

const LEVEL = ['nada', 'leve', 'moderada', 'mucha'];
const FEEL = { bien: 'Bien', regular: 'Regular', mal: 'Mal' };

function loadScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = res;
    s.onerror = () => rej(new Error('No se pudo cargar ' + src));
    document.head.append(s);
  });
}

async function getJsPDF() {
  if (!window.jspdf) await loadScript('vendor/jspdf.umd.min.js');
  if (!window.jspdf.jsPDF.API.autoTable) await loadScript('vendor/jspdf.plugin.autotable.min.js');
  return window.jspdf.jsPDF;
}

export function summarize(from, to) {
  const dates = eachDay(from, to);
  const days = dates.map((d) => peekDay(d)).filter(dayHasData);
  const supps = state.settings.supplements;
  const num = (arr) => arr.filter((v) => v != null && !Number.isNaN(v));
  const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const sleep = num(days.map((d) => d.sleep?.hours));
  const sleepQ = num(days.map((d) => d.sleep?.quality));
  const stress = num(days.map((d) => d.stress));
  const steps = num(days.map((d) => d.steps));
  let taken = 0;
  days.forEach((d) => supps.forEach((s) => { if (d.supps?.[s.id]) taken++; }));
  return {
    total: dates.length,
    logged: days.length,
    sleep: avg(sleep),
    sleepQ: avg(sleepQ),
    stress: avg(stress),
    steps: avg(steps),
    gym: days.filter((d) => d.gym?.done === true).length,
    suppPct: days.length && supps.length ? Math.round((taken / (days.length * supps.length)) * 100) : null,
  };
}

const fmt = (n, dec = 1) => (n == null ? '—' : n.toLocaleString('es-ES', { maximumFractionDigits: dec }));

// Fotos del día en fila, 34 mm de alto, con el nombre de la comida debajo.
async function drawPhotos(doc, d, y, { M, W, muted }) {
  const items = [];
  for (const sl of MEAL_SLOTS) {
    for (const id of d.meals?.[sl.id]?.photos || []) {
      const p = await photoForPdf(id).catch(() => null);
      if (p) items.push({ ...p, label: sl.name });
    }
  }
  if (!items.length) return y;
  const H = 34;
  let x = M;
  y += 3;
  for (const it of items) {
    const w = Math.min(H * (it.w / it.h), 60);
    const h = w === 60 ? 60 * (it.h / it.w) : H;
    if (x + w > W - M) { x = M; y += H + 8; }
    if (y + H + 6 > 285) { doc.addPage(); y = 18; x = M; }
    doc.addImage(it.data, 'JPEG', x, y + (H - h) / 2, w, h, undefined, 'FAST');
    doc.setFontSize(7.5);
    doc.setTextColor(...muted);
    doc.text(it.label, x, y + H + 3.5);
    x += w + 4;
  }
  return y + H + 5;
}

export async function buildReport(from, to, { photos = true } = {}) {
  const jsPDF = await getJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 14;
  const plum = [32, 46, 67];
  const soft = [243, 240, 234];
  const ink = [46, 42, 43];
  const muted = [138, 143, 134];
  const cs = stats();

  // Cabecera
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...plum);
  doc.text('Diario de nutrición', M, 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...ink);
  const who = [state.settings.name, state.settings.coachName ? `para ${state.settings.coachName}` : ''].filter(Boolean).join(' · ');
  doc.text(`${who ? who + ' · ' : ''}${rangeLabel(from, to)}`, M, 27);

  // Resumen
  const s = summarize(from, to);
  doc.autoTable({
    startY: 33,
    margin: { left: M, right: M },
    theme: 'plain',
    styles: { fontSize: 9, cellPadding: 2.2, textColor: ink, halign: 'center' },
    headStyles: { fillColor: soft, textColor: plum, fontStyle: 'bold' },
    head: [['Días apuntados', 'Sueño medio', 'Calidad sueño', 'Estrés medio', 'Pasos medios', 'Gimnasio', 'Suplementos']],
    body: [[
      `${s.logged} de ${s.total}`,
      s.sleep == null ? '—' : `${fmt(s.sleep)} h`,
      s.sleepQ == null ? '—' : `${fmt(s.sleepQ)} / 5`,
      s.stress == null ? '—' : `${fmt(s.stress)} / 5`,
      s.steps == null ? '—' : fmt(Math.round(s.steps), 0),
      `${s.gym} ${s.gym === 1 ? 'día' : 'días'}`,
      s.suppPct == null ? '—' : `${s.suppPct} %`,
    ]],
  });

  let y = doc.lastAutoTable.finalY + 8;
  const supps = state.settings.supplements;

  for (const date of eachDay(from, to)) {
    const d = peekDay(date);
    const c = peekCycleDay(date);
    if (!dayHasData(d) && !c?.flow && !c?.symptoms?.length) continue;

    if (y > 250) { doc.addPage(); y = 18; }
    const info = infoFor(date, cs);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...plum);
    doc.text(longDate(date), M, y);
    if (info) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...muted);
      doc.text(info.irregular && info.phase.id !== "menstrual" ? `Día ${info.day} del ciclo` : `Día ${info.day} del ciclo · fase ${info.phase.name.toLowerCase()}`, W - M, y, { align: 'right' });
    }
    y += 2.5;

    if (d) {
      const rows = MEAL_SLOTS
        .filter((sl) => sl.id !== 'extra' || d.meals.extra?.text)
        .map((sl) => {
          const m = d.meals?.[sl.id] || {};
          return [sl.name, m.time || '—', m.text || '—', FEEL[m.feel] || '—'];
        });
      doc.autoTable({
        startY: y,
        margin: { left: M, right: M },
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 2, textColor: ink, lineColor: [227, 220, 209], lineWidth: 0.2, valign: 'top' },
        headStyles: { fillColor: soft, textColor: plum, fontStyle: 'bold' },
        columnStyles: { 0: { cellWidth: 28, fontStyle: 'bold' }, 1: { cellWidth: 15 }, 3: { cellWidth: 26 } },
        head: [['', 'Hora', 'Qué he comido', 'Cómo me sentó']],
        body: rows,
      });
      y = doc.lastAutoTable.finalY;

      if (photos) y = await drawPhotos(doc, d, y, { M, W, muted });
    }

    const lines = [];
    if (d) {
      const g = d.digestion || {};
      const dig = [];
      if (g.hinchazon != null) dig.push(`Hinchazón: ${LEVEL[g.hinchazon]}${g.hinchazonDonde ? ` (${g.hinchazonDonde})` : ''}`);
      else if (g.hinchazonDonde) dig.push(`Hinchazón: ${g.hinchazonDonde}`);
      if (g.gases != null) dig.push(`Gases: ${LEVEL[g.gases]}`);
      if (dig.length) lines.push(['Digestión', dig.join(' · ')]);
      if (g.deposiciones?.length) {
        const list = g.deposiciones.map((x) => `${x.bristol ? BRISTOL[x.bristol - 1].replace(' · ', ', ') : 'sin tipo'}${x.time ? ` (${x.time})` : ''}`);
        lines.push(['Deposiciones', `${g.deposiciones.length}: ${list.join('; ')}`]);
      } else if (dig.length) {
        lines.push(['Deposiciones', 'Ninguna']);
      }
      const sl = [];
      if (d.sleep?.hours != null) sl.push(`${fmt(d.sleep.hours)} h`);
      if (d.sleep?.quality != null) sl.push(`calidad ${d.sleep.quality}/5`);
      if (sl.length) lines.push(['Sueño', sl.join(' · ')]);
      if (d.stress != null) lines.push(['Estrés', `${d.stress}/5`]);
      if (supps.length && Object.values(d.supps || {}).some(Boolean)) {
        const name = (x) => `${x.name}${x.moment ? ` (${MOMENTS.find((m) => m.id === x.moment)?.name.toLowerCase() || ''})` : ''}`;
        const yes = supps.filter((x) => d.supps[x.id]).map(name);
        const no = supps.filter((x) => !d.supps[x.id]).map(name);
        lines.push(['Suplementos', `Tomados: ${yes.join(', ')}${no.length ? `. Sin tomar: ${no.join(', ')}` : '. Todos tomados'}`]);
      } else if (supps.length && dayHasData(d)) {
        lines.push(['Suplementos', 'Sin apuntar']);
      }
      const mv = [];
      if (d.gym?.done === true) mv.push(`Gimnasio: sí${d.gym.type ? ` (${d.gym.type.toLowerCase()})` : ''}`);
      if (d.gym?.done === false) mv.push('Gimnasio: no');
      if (d.steps != null) mv.push(`${fmt(d.steps, 0)} pasos`);
      if (mv.length) lines.push(['Movimiento', mv.join(' · ')]);
      if (d.water) {
        const ml = Number(state.settings.bottleMl) || 750;
        lines.push(['Agua', `${fmt(d.water)} owalas (${fmt((d.water * ml) / 1000, 2)} L)`]);
      }
      const hb = (state.settings.habits || []).filter((h) => h.name);
      if (hb.length && d.habits && Object.values(d.habits).some(Boolean)) {
        lines.push(['Hábitos', hb.map((h) => `${h.name}: ${d.habits[h.id] ? 'sí' : 'no'}`).join(' · ')]);
      }
    }
    if (c?.flow || c?.symptoms?.length) {
      const parts = [];
      if (c.flow) parts.push(`Regla: ${FLOWS.find((f) => f.id === c.flow)?.name.toLowerCase()}`);
      if (c.symptoms?.length) parts.push(`Síntomas: ${c.symptoms.join(', ').toLowerCase()}`);
      lines.push(['Ciclo', parts.join(' · ')]);
    }
    if (d?.notes) lines.push(['Notas', d.notes]);

    if (lines.length) {
      doc.autoTable({
        startY: y,
        margin: { left: M, right: M },
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 2, textColor: ink, lineColor: [227, 220, 209], lineWidth: 0.2 },
        columnStyles: { 0: { cellWidth: 28, fontStyle: 'bold', textColor: plum } },
        body: lines,
      });
      y = doc.lastAutoTable.finalY;
    }
    y += 9;
  }

  if (s.logged === 0) {
    doc.setFontSize(10);
    doc.setTextColor(...muted);
    doc.text('No hay nada apuntado en estas fechas.', M, y);
  }

  // Pie con número de página
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...muted);
    doc.text(`${i} / ${pages}`, W - M, doc.internal.pageSize.getHeight() - 8, { align: 'right' });
  }

  return doc.output('blob');
}
