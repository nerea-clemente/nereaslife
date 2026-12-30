// Lee extractos bancarios (PDF con texto o CSV) en el propio móvil: nada se envía a ningún sitio.
// Devuelve movimientos { date, text, amount } con amount negativo para los cargos.

const MONTH_WORDS = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8,
  sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
};

const DATE_NUM = /(?<!\d)(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?(?!\d)/;
const DATE_ISO = /(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/;
const DATE_WORD = /(?<!\d)(\d{1,2})\.?\s+(ene|jan|feb|mar|abr|apr|may|jun|jul|ago|aug|sep|set|oct|nov|dic|dec)[a-z]*\.?(?:\s+(\d{4}))?/i;
// Importes con decimales: 1.234,56 · 1 234,56 · 1,234.56 · -12,50 · 12,50- · 12.50 CR
const AMOUNT = /(?<![\d.,])([-−–]\s?)?(\d{1,3}(?:[.,\s\u00a0'’]\d{3})+|\d+)([.,])(\d{2})(?![\d]|[.,/-]\d)(\s?[-−–])?(\s?(?:CR|DR|H|D)\b)?/g;

const SKIP_LINE = /\b(saldo anterior|saldo inicial|saldo final|saldo a|nuevo saldo|total|subtotal|opening balance|closing balance|balance brought|balance carried|página|page)\b/i;

function pad(n) { return String(n).padStart(2, '0'); }

function toIso(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

// Algunos bancos ponen el mes primero (12/30/2026). Se decide una vez por documento.
let monthFirst = false;
function detectOrder(text) {
  let dayFirst = 0, mFirst = 0;
  for (const m of text.matchAll(/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?!\d)/g)) {
    if (+m[1] > 12) dayFirst++;
    else if (+m[2] > 12) mFirst++;
  }
  monthFirst = mFirst > dayFirst;
}

function findDate(text, fallbackYear) {
  let m = text.match(DATE_ISO);
  if (m) return { iso: toIso(+m[1], +m[2], +m[3]), raw: m[0] };
  m = text.match(DATE_NUM);
  if (m) {
    let y = m[3] ? +m[3] : fallbackYear;
    if (y < 100) y += 2000;
    return { iso: monthFirst ? toIso(y, +m[1], +m[2]) : toIso(y, +m[2], +m[1]), raw: m[0], noYear: !m[3] };
  }
  m = text.match(DATE_WORD);
  if (m) {
    const y = m[3] ? +m[3] : fallbackYear;
    return { iso: toIso(y, MONTH_WORDS[m[2].toLowerCase().slice(0, 3)], +m[1]), raw: m[0], noYear: !m[3] };
  }
  return null;
}

function parseAmountMatch(m) {
  const int = m[2].replace(/[.,\s\u00a0'’]/g, '');
  let n = Number(`${int}.${m[4]}`);
  const neg = !!m[1] || !!m[5] || /D|DR/i.test(m[6] || '');
  if (neg) n = -n;
  return { value: n, raw: m[0], signed: !!m[1] || !!m[5] || !!m[6] };
}

function findAmounts(text) {
  const out = [];
  AMOUNT.lastIndex = 0;
  let m;
  while ((m = AMOUNT.exec(text))) out.push(parseAmountMatch(m));
  return out;
}

// Año por defecto: el que más aparece en el documento, o el actual.
function guessYear(text) {
  const years = (text.match(/\b20\d{2}\b/g) || []).reduce((acc, y) => ((acc[y] = (acc[y] || 0) + 1), acc), {});
  const best = Object.entries(years).sort((a, b) => b[1] - a[1])[0];
  return best ? Number(best[0]) : new Date().getFullYear();
}

export function parseLines(lines) {
  const year = guessYear(lines.join('\n'));
  detectOrder(lines.join('\n'));
  const rows = [];
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line.length < 8 || SKIP_LINE.test(line)) continue;
    const date = findDate(line, year);
    if (!date?.iso) continue;
    // Líneas con un rango de fechas ("del 1.12 al 31.12") son cabeceras, no movimientos.
    if (findDate(line.replace(date.raw, ' '), year)?.noYear === false) continue;
    const amounts = findAmounts(line.replace(date.raw, ' '));
    if (!amounts.length) continue;
    // Con dos o más importes, el último suele ser el saldo.
    const amt = amounts.length >= 2 ? amounts[amounts.length - 2] : amounts[0];
    let text = line.replace(date.raw, ' ');
    for (const a of amounts) text = text.replace(a.raw, ' ');
    text = text.replace(DATE_NUM, ' ').replace(DATE_ISO, ' ').replace(/\s+/g, ' ').replace(/^[\s|·:;-]+|[\s|·:;-]+$/g, '').trim();
    // Columnas de estado que algunos bancos ponen al final ("Executed No", "Pending").
    text = text.replace(/\s+(executed|pending|reserved|booked|ejecutad[oa]|pendiente|udført|reserveret)(\s+(no|yes|sí|si|ja|nej))?$/i, '').trim();
    if (!text) text = 'Sin concepto';
    rows.push({ date: date.iso, text, amount: amt.value, signed: amt.signed });
  }
  // Si el extracto no marca signos, casi todo serán cargos: los que parecen ingresos se dejan en positivo.
  if (rows.length && !rows.some((r) => r.amount < 0)) {
    for (const r of rows) if (!/n[oó]mina|salario|salary|sueldo|ingreso|abono|transferencia recibida|devoluci[oó]n|refund/i.test(r.text)) r.amount = -Math.abs(r.amount);
  }
  return rows.map(({ signed, ...r }) => r);
}

async function pdfLines(file) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = [];
    for (const it of content.items) {
      if (!it.str || !it.str.trim()) continue;
      const y = it.transform[5];
      const x = it.transform[4];
      let row = rows.find((r) => Math.abs(r.y - y) < 3);
      if (!row) rows.push((row = { y, items: [] }));
      row.items.push({ x, s: it.str, w: it.width });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.items.sort((a, b) => a.x - b.x);
      let out = '';
      let end = null;
      for (const it of r.items) {
        out += end != null && it.x - end > 2 ? '  ' : '';
        out += it.s;
        end = it.x + it.w;
      }
      lines.push(out);
    }
  }
  return lines;
}

function splitCsvLine(line, sep) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q;
    } else if (c === sep && !q) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const H_DATE = /fecha|date|datum|f\.? ?valor|booking|posted/i;
const H_TEXT = /concepto|descrip|detalle|text|merchant|payee|movimiento|narrative|details/i;
const H_AMOUNT = /importe|amount|cantidad|monto|betrag/i;
const H_DEBIT = /cargo|debe|debit|withdraw/i;
const H_CREDIT = /abono|haber|credit|deposit/i;
const H_BALANCE = /saldo|balance/i;

function csvRows(text) {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sample = lines.slice(0, 5).join('\n');
  const sep = [';', '\t', ','].sort((a, b) => sample.split(b).length - sample.split(a).length)[0];
  const table = lines.map((l) => splitCsvLine(l, sep));
  const headIdx = table.findIndex((r) => r.some((c) => H_DATE.test(c)) && r.some((c) => H_AMOUNT.test(c) || H_DEBIT.test(c) || H_TEXT.test(c)));
  const num = (v) => {
    if (!v) return null;
    const m = findAmounts(String(v).includes(',') || String(v).includes('.') ? v : `${v},00`)[0];
    return m ? m.value : null;
  };
  if (headIdx >= 0) {
    const h = table[headIdx];
    const col = (rx, not) => h.findIndex((c) => rx.test(c) && !(not && not.test(c)));
    const cDate = col(H_DATE);
    const cText = col(H_TEXT);
    const cAmount = col(H_AMOUNT, H_BALANCE);
    const cDebit = col(H_DEBIT);
    const cCredit = col(H_CREDIT);
    const year = guessYear(text);
    detectOrder(text);
    const rows = [];
    for (const r of table.slice(headIdx + 1)) {
      const d = findDate(r[cDate] || '', year);
      if (!d?.iso) continue;
      let amount = cAmount >= 0 ? num(r[cAmount]) : null;
      if (amount == null && (cDebit >= 0 || cCredit >= 0)) {
        const deb = num(r[cDebit]);
        const cre = num(r[cCredit]);
        amount = (cre ? Math.abs(cre) : 0) - (deb ? Math.abs(deb) : 0);
      }
      if (amount == null || amount === 0) continue;
      const textCol = cText >= 0 ? r[cText] : r.filter((c, i) => i !== cDate && i !== cAmount && !/\d[.,]\d{2}$/.test(c)).sort((a, b) => b.length - a.length)[0];
      rows.push({ date: d.iso, text: (textCol || 'Sin concepto').replace(/\s+/g, ' ').trim(), amount });
    }
    if (rows.length) return rows;
  }
  // Sin cabecera reconocible: se trata cada fila como una línea de texto.
  return parseLines(table.map((r) => r.join('  ')));
}

export async function readStatement(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt') || file.type.includes('csv') || file.type.startsWith('text/')) {
    return csvRows(await file.text());
  }
  const lines = await pdfLines(file);
  if (!lines.join('').trim()) throw new Error('Este PDF no tiene texto (parece escaneado). Descarga el extracto desde la web o la app del banco.');
  return parseLines(lines);
}
