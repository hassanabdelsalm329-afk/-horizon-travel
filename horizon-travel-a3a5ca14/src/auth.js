/** Authentication: scrypt password hashing, DB-backed sessions, role guards. */
import crypto from 'node:crypto';
import { q, one } from './db.js';
import { unauthorized, forbidden, HttpError } from './util.js';

const SESSION_COOKIE = 'ht_session';
const SESSION_DAYS = 7;
const SCRYPT_KEYLEN = 64;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expected] = parts;
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  const a = Buffer.from(derived, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function parseCookies(header = '') {
  const out = {};
  header.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  });
  return out;
}

export function setSessionCookie(res, token, maxAgeSeconds = SESSION_DAYS * 86400) {
  const secure = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === '1';
  const bits = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) bits.push('Secure');
  res.append('Set-Cookie', bits.join('; '));
}

export function clearSessionCookie(res) {
  res.append('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await q(
    `INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, now() + interval '${SESSION_DAYS} days')`,
    [token, userId],
  );
  return token;
}

export async function destroySession(token) {
  if (!token) return;
  await q('DELETE FROM sessions WHERE token = $1', [token]);
}

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    locale: row.locale,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

/** Attach req.user (or null) from the session cookie. */
export async function loadUser(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies[SESSION_COOKIE];
    req.sessionToken = token || null;
    req.user = null;
    if (token) {
      const row = await one(
        `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
          WHERE s.token = $1 AND s.expires_at > now() AND u.is_active = true`,
        [token],
      );
      if (row) req.user = row;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req, res, next) {
  if (!req.user) return next(unauthorized('لازم تسجل الدخول الأول / Please sign in first'));
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return next(unauthorized('لازم تسجل الدخول الأول / Please sign in first'));
  if (req.user.role !== 'admin') return next(forbidden('هذه الصفحة للإدارة فقط / Admins only'));
  next();
}

/** Very small in-memory throttle for the login endpoint. */
const attempts = new Map();
export function loginThrottle(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = attempts.get(key) || { count: 0, resetAt: now + 60000 };
  if (now > entry.resetAt) { entry.count = 0; entry.resetAt = now + 60000; }
  entry.count += 1;
  attempts.set(key, entry);
  if (entry.count > 20) {
    return next(new HttpError(429, 'محاولات دخول كثيرة، جرب بعد دقيقة / Too many attempts, try again in a minute', 'rate_limited'));
  }
  return next();
}
