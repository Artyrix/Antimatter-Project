// Fenêtres flottantes : on les déplace par leur barre de titre, on les réduit, et elles gardent leur place.
const KEY = 'antimatiere.ui.';

// opts.at : position par défaut, 'right' (défaut), 'left' ou 'center'.
export function makeFloat(el, id, opts = {}) {
  const head = el.querySelector('.fw-head');
  const area = el.parentElement;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY + id)) || {}; } catch { saved = {}; }
  const save = () => localStorage.setItem(KEY + id, JSON.stringify(saved));
  const TOP = 64, M = 8; // sous la barre du haut ; marge sur les trois autres bords
  // Toujours entièrement dans l'écran : bloquée à gauche, à droite, en haut (barre) et en bas.
  const place = () => {
    el.style.maxHeight = 'none'; // hauteur naturelle, pour la faire remonter plutôt que l'écraser
    const W = area.clientWidth, H = area.clientHeight, w = el.offsetWidth;
    const def = saved.x === undefined;
    const x0 = def ? (opts.x ?? (opts.at === 'center' ? (W - w) / 2 : opts.at === 'left' ? 96 : W - w - 16)) : saved.x, y0 = def ? (opts.y ?? 76) : saved.y;
    const x = Math.max(M, Math.min(W - w - M, x0));
    const y = Math.max(TOP, Math.min(H - Math.min(el.offsetHeight, H - TOP - M) - M, y0));
    el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.right = 'auto';
    el.style.maxHeight = `${H - y - M}px`;
  };
  el.classList.toggle('collapsed', !!saved.min);
  place();
  window.addEventListener('resize', place);
  new ResizeObserver(() => place()).observe(el);
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, .seg')) return;
    const r = el.getBoundingClientRect(), a = area.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    el.classList.add('dragging');
    head.setPointerCapture(e.pointerId);
    const move = (ev) => { saved.x = ev.clientX - a.left - ox; saved.y = ev.clientY - a.top - oy; place(); };
    const up = () => { el.classList.remove('dragging'); head.removeEventListener('pointermove', move); head.removeEventListener('pointerup', up); save(); };
    head.addEventListener('pointermove', move); head.addEventListener('pointerup', up);
  });
  // Double-clic sur la barre : retour à la place d'origine.
  head.addEventListener('dblclick', (e) => {
    if (e.target.closest('button, input, .seg')) return;
    saved = { min: saved.min }; place(); save();
  });
  const min = el.querySelector('.fw-min');
  if (min) min.addEventListener('click', () => { saved.min = !saved.min; el.classList.toggle('collapsed', saved.min); min.textContent = saved.min ? '+' : '—'; save(); });
  if (min) min.textContent = saved.min ? '+' : '—';
}
