// Convierte el texto copiado del PDF del menú en un menú semanal.
// Entiende tanto "Lunes → Desayuno: …, Comida: …" como "Cena → Lunes y martes: …",
// y rangos tipo "Lunes a viernes".

const DAY_WORDS = [
  ['lunes'], ['martes'], ['miercoles', 'miércoles'], ['jueves'], ['viernes'], ['sabado', 'sábado'], ['domingo'],
];
const DAY_RE = 'lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo';
const SLOT_MAP = [
  [/^desayuno/i, 'desayuno'],
  [/^(comida|almuerzo)/i, 'comida'],
  [/^(snack|snacks|merienda|media\s+ma[ñn]ana|tentempi[eé])/i, 'snack'],
  [/^cena/i, 'cena'],
];

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const dayIndex = (w) => DAY_WORDS.findIndex((ws) => ws.some((x) => norm(x) === norm(w)));

function parseDaySpec(spec) {
  // "lunes a viernes", "lunes-miércoles", "lunes, martes y jueves", "todos los días"
  const s = norm(spec);
  if (/todos los dias|toda la semana/.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  if (/fin de semana|finde/.test(s)) return [5, 6];
  const out = new Set();
  const parts = s.split(/\s*(?:,|\sy\s|\/|\+)\s*/);
  for (const p of parts) {
    const r = p.match(new RegExp(`(${DAY_RE})\\s*(?:a|-|–|al)\\s*(${DAY_RE})`));
    if (r) {
      const a = dayIndex(r[1]), b = dayIndex(r[2]);
      for (let i = a; i <= b; i++) out.add(i);
      continue;
    }
    const one = p.match(new RegExp(`(${DAY_RE})`));
    if (one) out.add(dayIndex(one[1]));
  }
  return [...out].filter((i) => i >= 0);
}

const DAYSPEC_RE = new RegExp(
  `^((?:${DAY_RE}|todos los d[ií]as|toda la semana|fin de semana|finde)(?:\\s*(?:,|y|a|al|-|–|/|\\+)\\s*(?:${DAY_RE}))*)\\b\\s*[:\\-–.]?\\s*(.*)$`,
  'i',
);

export function parseMenuText(text) {
  const days = Array.from({ length: 7 }, () => ({}));
  let curDays = null;
  let curSlot = null;
  let found = 0;

  const add = (txt) => {
    txt = txt.replace(/^[•\-*·–]\s*/, '').trim();
    if (!txt || !curDays || !curSlot) return;
    for (const d of curDays) {
      days[d][curSlot] = days[d][curSlot] ? `${days[d][curSlot]}, ${txt}` : txt;
    }
    found++;
  };

  for (let raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const clean = line.replace(/^[•\-*·–]\s*/, '');

    const slot = SLOT_MAP.find(([re]) => re.test(clean));
    if (slot) {
      curSlot = slot[1];
      const rest = clean.replace(/^[^:\-–]*?(desayuno|comida|almuerzo|snacks?|merienda|media\s+ma[ñn]ana|tentempi[eé]|cena)s?\b\s*/i, '').replace(/^[:\-–.]\s*/, '');
      // ¿Viene "Cena lunes y martes: …"?
      const ds = rest.match(DAYSPEC_RE);
      if (ds && parseDaySpec(ds[1]).length) {
        curDays = parseDaySpec(ds[1]);
        add(ds[2]);
      } else {
        add(rest);
      }
      continue;
    }

    const ds = clean.match(DAYSPEC_RE);
    if (ds && parseDaySpec(ds[1]).length) {
      curDays = parseDaySpec(ds[1]);
      add(ds[2]);
      continue;
    }

    add(clean);
  }

  return { days, found };
}
