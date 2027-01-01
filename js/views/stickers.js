// Colección de stickers.

import { shortDate } from '../dates.js';
import { esc } from '../ui.js';
import { STICKERS, stickerSvg, earned, checkStickers } from '../stickers.js';

export function renderStickers(view) {
  checkStickers();
  const got = earned();
  const n = STICKERS.filter((s) => got[s.id]).length;
  view.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="#/mas" aria-label="Volver">‹</a>
      <div class="top-title"><h1>Stickers</h1><p>${n} de ${STICKERS.length}</p></div>
      <span style="width:44px"></span>
    </header>
    <p class="muted small">Se ganan con lo que ya apuntas. No hay rachas ni se pierden.</p>
    <div class="sticker-grid">
      ${STICKERS.map((s) => `
        <div class="sticker-card ${got[s.id] ? '' : 'off'}">
          ${stickerSvg(s, { earned: !!got[s.id] })}
          <b>${esc(s.name)}</b>
          <small>${got[s.id] ? `El ${shortDate(got[s.id])}` : esc(s.how)}</small>
        </div>`).join('')}
    </div>
  `;
}
