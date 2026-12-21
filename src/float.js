// Fenêtres flottantes : on les déplace par leur barre de titre, on les réduit, et elles gardent leur place.
const KEY = 'antimatiere.ui.';

export function makeFloat(el, id) {
  const head = el.querySelector('.fw-head');
  const area = el.parentElement;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY + id)) || {}; } catch { saved = {}; }
  const save = () => localStorage.setItem(KEY + id, JSON.stringify(saved));
  const place = () => {
    if (saved.x === undefined) return; // position par défaut (CSS)
    const W = area.clientWidth, H = area.clientHeight;
    const x = Math.max(0, Math.min(W - 80, saved.x)), y = Math.max(64, Math.min(H - 40, saved.y));
    el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.right = 'auto';
  };
  el.classList.toggle('collapsed', !!saved.min);
  place();
  window.addEventListener('resize', place);
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input')) return;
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
    if (e.target.closest('button, input')) return;
    saved = { min: saved.min }; el.style.left = el.style.top = el.style.right = ''; save();
  });
  const min = el.querySelector('.fw-min');
  if (min) min.addEventListener('click', () => { saved.min = !saved.min; el.classList.toggle('collapsed', saved.min); min.textContent = saved.min ? '+' : '—'; save(); });
  if (min) min.textContent = saved.min ? '+' : '—';
}
