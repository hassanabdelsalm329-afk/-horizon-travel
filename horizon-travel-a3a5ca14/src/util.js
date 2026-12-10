/** Small shared helpers: validation, money, dates, references, errors. */

export class HttpError extends Error {
  constructor(status, message, code = null, details = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const bad = (msg, details) => new HttpError(400, msg, 'bad_request', details);
export const unauthorized = (msg = 'Authentication required') => new HttpError(401, msg, 'unauthorized');
export const forbidden = (msg = 'Not allowed') => new HttpError(403, msg, 'forbidden');
export const notFound = (msg = 'Not found') => new HttpError(404, msg, 'not_found');
export const conflict = (msg, details) => new HttpError(409, msg, 'conflict', details);

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function money(n) {
  const v = Number(n);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
}

export function str(value, { field = 'value', min = 1, max = 2000, required = true } = {}) {
  if (value === undefined || value === null) {
    if (required) throw bad(`${field} is required`);
    return null;
  }
  const s = String(value).trim();
  if (!s) {
    if (required) throw bad(`${field} is required`);
    return null;
  }
  if (s.length < min) throw bad(`${field} is too short`);
  if (s.length > max) throw bad(`${field} is too long (max ${max})`);
  return s;
}

export function int(value, { field = 'value', min = null, max = null, required = true, fallback = null } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw bad(`${field} is required`);
    return fallback;
  }
  const n = Number(value);
  if (!Number.isInteger(n)) throw bad(`${field} must be a whole number`);
  if (min !== null && n < min) throw bad(`${field} must be at least ${min}`);
  if (max !== null && n > max) throw bad(`${field} must be at most ${max}`);
  return n;
}

export function num(value, { field = 'value', min = null, max = null, required = true, fallback = null } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw bad(`${field} is required`);
    return fallback;
  }
  const n = Number(value);
  if (!Number.isFinite(n)) throw bad(`${field} must be a number`);
  if (min !== null && n < min) throw bad(`${field} must be at least ${min}`);
  if (max !== null && n > max) throw bad(`${field} must be at most ${max}`);
  return n;
}

export function bool(value, fallback = false) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  const s = String(value).toLowerCase();
  return s === 'true' || s === '1' || s === 'yes' || s === 'on';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
export function email(value, { field = 'email' } = {}) {
  const s = str(value, { field, max: 254 });
  if (!EMAIL_RE.test(s)) throw bad('صيغة البريد الإلكتروني غير صحيحة / Invalid email address');
  return s.toLowerCase();
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export function isoDate(value, { field = 'date', required = true } = {}) {
  if (!value) {
    if (required) throw bad(`${field} is required`);
    return null;
  }
  const s = String(value).slice(0, 10);
  if (!DATE_RE.test(s)) throw bad(`${field} must be in YYYY-MM-DD format`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw bad(`${field} is not a valid date`);
  return s;
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(days));
  return d.toISOString().slice(0, 10);
}

/** Whole nights between two YYYY-MM-DD dates. */
export function nightsBetween(a, b) {
  const start = Date.parse(`${a}T00:00:00Z`);
  const end = Date.parse(`${b}T00:00:00Z`);
  return Math.round((end - start) / 86400000);
}

export function daysUntil(iso) {
  const target = Date.parse(`${iso}T00:00:00Z`);
  const today = Date.parse(`${todayIso()}T00:00:00Z`);
  return Math.round((target - today) / 86400000);
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function reference(prefix) {
  let out = '';
  for (let i = 0; i < 6; i += 1) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return `${prefix}-${out}`;
}

export function parseJsonArray(value, fallback = []) {
  if (Array.isArray(value)) return value;
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function pickLocale(row, field, locale) {
  const suffix = locale === 'en' ? 'en' : 'ar';
  const alt = suffix === 'en' ? 'ar' : 'en';
  return row?.[`${field}_${suffix}`] ?? row?.[`${field}_${alt}`] ?? '';
}

export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
