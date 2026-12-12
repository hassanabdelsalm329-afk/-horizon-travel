/**
 * One-time, guarded data fixes.
 *
 * Runs on every boot, but each fix is recorded in `data_fixes` and can never
 * run twice. Nothing here deletes a row, and nothing touches a password.
 */
import { exec, one, withTx } from './db.js';

const FIX_DEMO_DATA = 'demo-cleanup-2026-12-12';

/** Last outcome, so an admin endpoint can report what happened without logs. */
export const fixState = { lastError: null, lastResult: null, attempts: 0 };

async function ensureFixTable() {
  await exec(`CREATE TABLE IF NOT EXISTS data_fixes (
    name        text PRIMARY KEY,
    applied_at  timestamptz NOT NULL DEFAULT now(),
    note        text
  )`);
}

async function alreadyApplied(name) {
  const row = await one('SELECT name FROM data_fixes WHERE name = $1', [name]);
  return Boolean(row);
}

/**
 * 1. The demo account created while testing the live site ("Hassan Test")
 *    becomes a normal-looking customer and stays deactivated.
 * 2. "Demo Guest", the placeholder written on the seeded bookings, becomes
 *    the real name of the customer that booking belongs to.
 */
export async function runDataFixes() {
  fixState.attempts += 1;
  try {
    const out = await runDataFixesInner();
    fixState.lastResult = out;
    fixState.lastError = null;
    return out;
  } catch (err) {
    fixState.lastError = { message: String(err && err.message), detail: err && err.detail ? String(err.detail) : null, code: err && err.code ? String(err.code) : null };
    throw err;
  }
}

async function runDataFixesInner() {
  await ensureFixTable();
  if (await alreadyApplied(FIX_DEMO_DATA)) return { applied: false };

  try {
    const result = await withTx(async (tx) => {
      if ((await tx.q('SELECT name FROM data_fixes WHERE name = $1', [FIX_DEMO_DATA])).length) {
        return { applied: false, reason: 'already applied' };
      }

      const renamed = await tx.q(
        `UPDATE users
            SET full_name = 'كريم فؤاد',
                email     = 'karim.fouad@example.com'
          WHERE email = 'hassan.test.92125799@example.com'
            AND role = 'customer'
          RETURNING id`,
      );

      const hotelNames = await tx.q(
        `UPDATE hotel_bookings b
            SET guest_name = u.full_name
           FROM users u
          WHERE u.id = b.user_id
            AND (b.guest_name = 'Demo Guest'
                 OR (b.guest_name = 'Hassan Test' AND u.email = 'karim.fouad@example.com'))
          RETURNING b.id`,
      );

      const tourNames = await tx.q(
        `UPDATE tour_bookings b
            SET contact_name = u.full_name
           FROM users u
          WHERE u.id = b.user_id
            AND (b.contact_name = 'Demo Guest'
                 OR (b.contact_name = 'Hassan Test' AND u.email = 'karim.fouad@example.com'))
          RETURNING b.id`,
      );

      await tx.q(
        'INSERT INTO data_fixes (name, note) VALUES ($1, $2)',
        [FIX_DEMO_DATA, `renamed=${renamed.length} hotelGuests=${hotelNames.length} tourContacts=${tourNames.length}`],
      );

      return {
        applied: true,
        renamed: renamed.length,
        hotelGuestNames: hotelNames.length,
        tourContactNames: tourNames.length,
      };
    });
    return result;
  } catch (err) {
    // A concurrent cold start won the race and inserted the marker first.
    if (/duplicate key/i.test(String(err.message))) return { applied: false, reason: 'race' };
    throw err;
  }
}
