/** Small DOM helpers: escaping, toasts, modals, form data. */

export function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function toast(message, kind = '') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .3s';
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 320);
  }, 2800);
}

let onCloseCurrent = null;

export function openModal(html, { wide = false, onMount } = {}) {
  closeModal();
  const root = document.getElementById('modal-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  root.appendChild(backdrop);
  document.body.style.overflow = 'hidden';
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeModal(); });
  backdrop.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', closeModal));
  document.addEventListener('keydown', escHandler);
  onCloseCurrent = () => document.removeEventListener('keydown', escHandler);
  if (onMount) onMount(backdrop.querySelector('.modal'));
  return backdrop.querySelector('.modal');
}

function escHandler(e) { if (e.key === 'Escape') closeModal(); }

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  document.body.style.overflow = '';
  if (onCloseCurrent) { onCloseCurrent(); onCloseCurrent = null; }
}

export function formData(form) {
  const out = {};
  new FormData(form).forEach((value, key) => {
    if (typeof value === 'string') out[key] = value.trim();
  });
  return out;
}

export function todayPlus(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function stars(n) {
  return '★'.repeat(Number(n) || 0);
}

export function qs(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') search.set(k, v);
  });
  const s = search.toString();
  return s ? `?${s}` : '';
}

export function setBusy(button, busy, label) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span>${label ? ` ${esc(label)}` : ''}`;
  } else {
    button.disabled = false;
    if (button.dataset.label) button.innerHTML = button.dataset.label;
  }
}
