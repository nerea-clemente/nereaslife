// Saca ingredientes de un texto de comida ("Pollo al curry con arroz basmati y brócoli")
// y los clasifica por sección del súper. Lo usan la lista de la compra y los patrones.

export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

const NUM_WORDS = 'un|una|uno|unos|unas|dos|tres|cuatro|cinco|seis|medio|media|1/2|½';
const UNITS = 'g|gr|grs|gramos?|kg|ml|cl|l|litros?|uds?|unidades?|onzas?|cucharadas?|cucharaditas?|cdas?|cdtas?|tazas?|vasos?|rebanadas?|pu[nñ]ados?|piezas?|latas?|filetes?|lonchas?|rodajas?|porci[oó]n(?:es)?|raci[oó]n(?:es)?|scoops?|cazos?|bol(?:es)?|botes?|chorritos?|chorros?|pizcas?|dientes?';
const QTY = new RegExp(`^(?:(?:\\d+[\\d.,/]*|${NUM_WORDS})\\s*(?:(?:${UNITS})\\b\\.?)?\\s*(?:de\\s+)?)`, 'i');
const LEADING = /^(?:de|del|la|el|los|las|un|una|unos|unas|algo de|un poco de|poco de|mucho|mucha)\s+/i;
const METHODS = /\b(?:al horno|a la plancha|a la parrilla|a la brasa|al vapor|al microondas|en freidora de aire|en airfryer|en air fryer|salteados?|salteadas?|cocidos?|cocidas?|hervidos?|hervidas?|asados?|asadas?|a la plancha|picados?|picadas?|troceados?|troceadas?|rallados?|ralladas?|caseros?|caseras?|natural(?:es)?|light|bajo en grasa|desnatados?|al gusto|opcional)\b/gi;
const SPLIT = /\s*(?:,|;|\+|\/|\n|•|·|\(|\)|\bcon\b|\by\b|\be\b|\bo\b|\bsobre\b|\bacompa[nñ]ad[oa]s? de\b|\bjunto a\b|\bmas\b|\bmás\b|\bal\b)\s*/i;

const SKIP = new Set(['', 'nada', 'libre', 'comida libre', 'cena libre', 'agua', 'infusion', 'infusiones', 'opcion', 'opciones', 'ayuno', 'resto', 'sobras', 'lo mismo', 'igual', 'etc']);

export function extractIngredients(text) {
  if (!text) return [];
  const out = [];
  const cleaned = text.replace(/\d+\s*%/g, (m) => m.replace(/\s/g, '')).replace(METHODS, ' ');
  for (let part of cleaned.split(SPLIT)) {
    part = part.replace(/\s+/g, ' ').trim().replace(/[.:!¡?¿-]+$/g, '').trim();
    for (let i = 0; i < 3; i++) part = part.replace(QTY, '').replace(LEADING, '').trim();
    part = part.replace(/^(?:tostadas?|rebanadas?|bocadillo|sandwich|s[aá]ndwich) de /i, '').replace(/\s+de\s+\d.*$/, '').trim();
    if (part.length < 3 || SKIP.has(norm(part))) continue;
    if (/^\d/.test(part)) continue;
    out.push(part.charAt(0).toUpperCase() + part.slice(1));
  }
  return out;
}

// Clave para agrupar "Nueces" y "nueces", "tomates" y "tomate".
export function keyOf(name) {
  return norm(name).replace(/\s+/g, ' ').split(' ').map((w) => (w.length > 4 ? w.replace(/(es|s)$/, '') : w)).join(' ');
}

export const SECTIONS = [
  { id: 'fruta', name: 'Fruta y verdura', words: 'manzana platano fresa arandano frambuesa mora naranja mandarina kiwi pera uva melon sandia pina mango limon lima aguacate tomate lechuga espinaca brocoli calabacin berenjena pimiento cebolla ajo zanahoria pepino verdura ensalada champinon seta esparrago calabaza rucula canonigo patata boniato coliflor alcachofa puerro fruta apio remolacha col repollo kale granada higo melocoton nectarina cereza papaya maiz edamame guisante perejil cilantro albahaca hierbabuena jengibre' },
  { id: 'proteina', name: 'Carne y pescado', words: 'pollo pavo ternera cerdo lomo jamon salmon merluza atun bacalao gamba langostino sardina dorada lubina pescado carne hamburguesa solomillo conejo mejillon pulpo calamar sepia caballa boqueron trucha rape emperador lenguado chorizo fuet salchicha pechuga muslo contramuslo cordero tofu tempeh seitan surimi anchoa' },
  { id: 'lacteos', name: 'Huevos y lácteos', words: 'huevo tortilla clara yogur yogurt kefir queso leche requeson mantequilla nata skyr cuajada mozzarella burrata ricotta feta parmesano' },
  { id: 'cereales', name: 'Pan y cereales', words: 'pan tostada arroz pasta avena quinoa cuscus harina cereal tortita wrap espagueti macarron noodle biscote galleta muesli granola fideo tallarin gnocchi pita bagel crackers' },
  { id: 'despensa', name: 'Despensa', words: 'lenteja garbanzo alubia legumbre aceite aceituna nuez nueces almendra anacardo avellana pistacho semilla chia lino sesamo chocolate cacao miel hummus especia curry sal pimienta conserva cacahuete mermelada cafe te proteina whey vinagre mostaza salsa soja caldo tahini pipas datil pasas canela vainilla edulcorante sirope' },
];

const SECTION_RX = SECTIONS.map((s) => ({
  id: s.id,
  rx: new RegExp(`\\b(?:${s.words.split(' ').filter(Boolean).sort((a, b) => b.length - a.length).join('|')})`),
}));

const PHRASES = [
  [/\bfrutos secos|crema de cacahuete|tomate frito|salsa de tomate/, 'despensa'],
  [/\bbebida (?:de avena|de almendra|vegetal)/, 'lacteos'],
  [/\bjudias? verdes?|frutos rojos/, 'fruta'],
];

export function sectionOf(name) {
  const n = norm(name);
  for (const [rx, id] of PHRASES) if (rx.test(n)) return id;
  for (const s of SECTION_RX) if (s.rx.test(n)) return s.id;
  return 'otros';
}
