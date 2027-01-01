// Más: todo lo que no cabe en la barra de abajo, en tiles con el color de cada área.

import { defaultPlanYear } from '../plan.js';
import { esc } from '../ui.js';
import { weekState } from '../budget.js';
import { fmtMoney } from '../money.js';
import { activeChallenges, upcomingChallenges, challenges } from './challenge.js';

export function renderMore(view) {
  const y = defaultPlanYear();
  const wk = weekState();
  const ch = activeChallenges()[0] || upcomingChallenges()[0] || challenges()[0];

  view.innerHTML = `
    <header class="page-hello"><h1>Más</h1></header>

    <div class="more-grid">
      <a class="more-tile navy wide" href="#/dinero">
        <span><span class="hand">Money matters</span><b>Dinero</b></span>
        ${wk ? `<span class="small">${fmtMoney(wk.left, { alt: false })} esta semana ›</span>` : '<span class="small">›</span>'}
      </a>
      <a class="more-tile butter" href="#/ano?y=${y}"><span class="hand">My ${y}</span><b>Mi año</b></a>
      <a class="more-tile pink" href="#/parami"><span class="hand">Just for joy</span><b>Para mí</b></a>
      <a class="more-tile matcha" href="#/menu"><span class="hand">Nourish</span><b>Menú</b></a>
      <a class="more-tile matcha" href="#/compra"><span class="hand">Groceries</span><b>Compra</b></a>
      <a class="more-tile lavender" href="#/ciclo"><span class="hand">Feeling good</span><b>Ciclo</b></a>
      <a class="more-tile lavender" href="#/patrones"><span class="hand">Little patterns</span><b>Patrones</b></a>
    </div>

    <nav class="list-card">
      ${ch ? `<a href="#/reto?id=${encodeURIComponent(ch.id)}"><span>${esc(ch.name)}</span><span>›</span></a>` : ''}
      <a href="#/informe"><span>Informe para tu coach</span><span>›</span></a>
      <a href="#/precios"><span>Precios</span><span>›</span></a>
      <a href="#/ajustes"><span>Ajustes y copia de seguridad</span><span>›</span></a>
    </nav>
  `;
}
