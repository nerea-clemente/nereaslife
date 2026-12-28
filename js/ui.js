import { getPath, setPath, save } from './store.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// Chips de selección única (o múltiple con multi=true).
export function chips(path, options, current, { scope = 'day', multi = false, type = 'text' } = {}) {
  return `<div class="chips">${options
    .map((o) => {
      const on = multi
        ? (current || []).map(String).includes(String(o.value))
        : current != null && String(current) === String(o.value);
      return `<button type="button" class="chip${on ? ' on' : ''}" data-chip="${esc(path)}" data-scope="${scope}" data-value="${esc(o.value)}" data-type="${type}"${multi ? ' data-multi' : ''}>${esc(o.label)}</button>`;
    })
    .join('')}</div>`;
}

export const scale = (n, labels) =>
  Array.from({ length: n }, (_, i) => ({ value: String(i + 1), label: labels ? labels[i] : String(i + 1) }));

// Conecta inputs y chips con los datos. targets: { day: () => obj, cycle: () => obj }
export function bind(root, targets, onChange) {
  const target = (node) => targets[node.dataset.scope || 'day']();

  root.addEventListener('input', (e) => {
    const node = e.target.closest('[data-bind]');
    if (!node) return;
    let v = node.type === 'checkbox' ? node.checked : node.value;
    if (node.dataset.type === 'number') v = v === '' ? null : Number(String(v).replace(',', '.'));
    setPath(target(node), node.dataset.bind, v);
    save();
    onChange?.(node);
  });

  root.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chip]');
    if (!chip) return;
    const path = chip.dataset.chip;
    const obj = target(chip);
    let val = chip.dataset.value;
    if (chip.dataset.type === 'number') val = Number(val);
    if (chip.dataset.type === 'bool') val = val === 'true';
    const group = chip.parentElement.querySelectorAll(`[data-chip="${CSS.escape(path)}"]`);
    if (chip.dataset.multi !== undefined) {
      const arr = [...(getPath(obj, path) || [])];
      const i = arr.indexOf(val);
      if (i >= 0) arr.splice(i, 1); else arr.push(val);
      setPath(obj, path, arr);
      chip.classList.toggle('on', i < 0);
    } else {
      const cur = getPath(obj, path);
      const next = cur === val ? null : val;
      setPath(obj, path, next);
      group.forEach((c) => c.classList.toggle('on', c === chip && next !== null));
    }
    save();
    onChange?.(chip);
  });
}

// Vuelve a pintar la pantalla actual. keep=true mantiene la posición del scroll.
export function rerender(keep = true) {
  window.__keepScroll = keep;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = el('<div id="toast" class="toast" role="status"></div>');
    document.body.append(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2200);
}

// Hoja inferior simple. Devuelve el elemento y una función para cerrarla.
export function sheet(html) {
  const back = el(`<div class="sheet-back"><div class="sheet" role="dialog">${html}</div></div>`);
  const close = () => back.remove();
  back.addEventListener('click', (e) => {
    if (e.target === back || e.target.closest('[data-close]')) close();
  });
  document.body.append(back);
  return { node: back.querySelector('.sheet'), close };
}

export function autoGrow(root) {
  const grow = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
  root.querySelectorAll('textarea').forEach(grow);
  root.addEventListener('input', (e) => { if (e.target.tagName === 'TEXTAREA') grow(e.target); });
}

export function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Comparte un archivo con la hoja de iOS (WhatsApp, Mail, Archivos…) o lo descarga.
export async function shareFile(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
      // iOS pide que el compartir salga directamente de un toque.
      if (e.name === 'NotAllowedError') return 'needs-tap';
    }
  }
  downloadFile(blob, filename);
  return 'downloaded';
}

// Comparte texto (WhatsApp, Notas…). Si no se puede, lo copia.
export async function shareText(title, text) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast('Lista copiada');
  } catch {
    toast('No se ha podido compartir');
  }
}
