import { renderHome } from './views/home.js';
import { renderYear } from './views/year.js';
import { renderToday } from './views/today.js';
import { renderCycle } from './views/cycle.js';
import { renderMenu } from './views/menu.js';
import { renderReport } from './views/report.js';
import { renderSettings } from './views/settings.js';
import { renderShopping, renderPrices } from './views/shopping.js';
import { renderPatterns } from './views/patterns.js';
import { renderAgenda } from './views/agenda.js';
import { renderMoney } from './views/money.js';
import { renderForMe } from './views/forme.js';
import { renderChallenge } from './views/challenge.js';
import { renderMemories } from './views/memories.js';
import { renderMore } from './views/more.js';
import { renderEdit } from './views/edit.js';
import { renderStickers } from './views/stickers.js';
import { announceStickers } from './stickers.js';
import { flush } from './store.js';

const routes = {
  inicio: renderHome,
  hoy: renderToday,
  ano: renderYear,
  ciclo: renderCycle,
  parami: renderForMe,
  reto: renderChallenge,
  menu: renderMenu,
  informe: renderReport,
  ajustes: renderSettings,
  compra: renderShopping,
  precios: renderPrices,
  patrones: renderPatterns,
  agenda: renderAgenda,
  dinero: renderMoney,
  memorias: renderMemories,
  mas: renderMore,
  edit: renderEdit,
  stickers: renderStickers,
};

// Pantallas que cuelgan de una pestaña.
const TAB_OF = { menu: 'mas', ciclo: 'mas', compra: 'mas', precios: 'mas', patrones: 'mas', informe: 'mas', ano: 'mas', parami: 'mas', reto: 'inicio', dinero: 'mas', ajustes: 'mas', edit: 'mas', stickers: 'mas' };

const main = document.getElementById('main');
let lastRoute = null;

function route() {
  flush();
  const hash = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = hash.split('?');
  const name = routes[path] ? path : 'inicio';
  const params = new URLSearchParams(query);

  const view = document.createElement('div');
  const keepScroll = name === lastRoute && (name === 'ciclo' || name === 'agenda' || window.__keepScroll);
  view.className = `view view-${name}${keepScroll ? ' still' : ''}`;
  window.__keepScroll = false;
  const y = window.scrollY;
  routes[name](view, params);
  main.replaceChildren(view);
  // Ajusta la altura de los textos ahora que ya se ven.
  view.querySelectorAll('textarea:not(.paste)').forEach((t) => {
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 2 + 'px';
  });
  window.scrollTo(0, keepScroll ? y : 0);
  lastRoute = name;
  // Stickers nuevos: se avisa con calma, después de pintar.
  setTimeout(() => { try { announceStickers(); } catch { /* nada */ } }, 400);

  document.querySelectorAll('.tabbar a').forEach((a) => {
    a.classList.toggle('active', a.dataset.tab === (TAB_OF[name] || name));
  });
}

window.addEventListener('hashchange', route);
route();

// Pide al navegador que no borre los datos por falta de espacio.
navigator.storage?.persist?.();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
