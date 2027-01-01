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
};

// Pantallas que cuelgan de una pestaña.
const TAB_OF = { menu: 'inicio', ciclo: 'hoy', compra: 'inicio', precios: 'inicio', patrones: 'hoy', informe: 'inicio', ano: 'inicio', parami: 'inicio', reto: 'inicio' };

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
