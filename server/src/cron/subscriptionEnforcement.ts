import { getAdminClient } from '../config/database';
import cron from 'node-cron';
import logger from '../config/logger';
import { logPlatformAudit } from '../utils/platformAudit';

/**
 * Gym subscription enforcement.
 *
 * Product decision 2026-12-26 (the owner): no blind auto-suspension. A gym that
 * has not renewed keeps READING everything — its members, payments, reports —
 * and stops writing (no new member, no edit, no new payment). The sequence is:
 *
 *   expiry − 14 days   first warning (in-app)
 *   expiry −  7 days   second warning
 *   expiry +  7 days   read-only mode (subscription_status = 'readonly')
 *   renewal            back to 'active' automatically
 *
 * Read-only is enforced in middleware/readOnlyGuard.ts, not by blocking login:
 * the owner must still be able to get in, see the numbers, and pay us.
 */
export const GRACE_DAYS = 7;
export const WARN_DAYS = [14, 7];

export const executeSubscriptionEnforcement = async (): Promise<number> => {
  const client = await getAdminClient();
  try {
    await client.query('BEGIN');

    // 1) Grace is over: read-only. is_active stays true on purpose.
    const locked = await client.query(
      `UPDATE gyms
       SET subscription_status = 'readonly'
       WHERE deleted_at IS NULL
         AND is_active = true
         AND subscription_status IN ('active', 'trial')
         AND subscription_expires_at IS NOT NULL
         AND subscription_expires_at < NOW() - make_interval(days => $1::int)
       RETURNING id, name, subscription_expires_at`,
      [GRACE_DAYS]
    );

    for (const gym of locked.rows) {
      const expiredOn = new Date(gym.subscription_expires_at).toISOString().slice(0, 10);
      await client.query(
        `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
         VALUES ($1, NULL, $2, 'system')`,
        [
          gym.id,
          `وضع القراءة فقط: الاشتراك انتهى في ${expiredOn} والمهلة (${GRACE_DAYS} أيام) خلصت — البيانات متاحة للقراءة والكتابة متوقفة لحد التجديد`,
        ]
      );
    }

    // 2) Renewed (or extended): writes come back on their own.
    const restored = await client.query(
      `UPDATE gyms
       SET subscription_status = 'active'
       WHERE deleted_at IS NULL
         AND subscription_status = 'readonly'
         AND subscription_expires_at IS NOT NULL
         AND subscription_expires_at > NOW()
       RETURNING id, name`
    );

    await client.query('COMMIT');

    for (const gym of locked.rows) {
      await logPlatformAudit({
        action: 'UPDATE', tableName: 'gyms', recordId: gym.id,
        newValues: { read_only: true, subscription_expires_at: gym.subscription_expires_at, grace_days: GRACE_DAYS },
      });
    }
    for (const gym of restored.rows) {
      await logPlatformAudit({
        action: 'UPDATE', tableName: 'gyms', recordId: gym.id,
        newValues: { read_only: false },
      });
    }

    if (locked.rowCount) logger.info(`Subscription enforcement put ${locked.rowCount} gym(s) in read-only mode`);
    if (restored.rowCount) logger.info(`Subscription enforcement restored writes for ${restored.rowCount} gym(s)`);
    return locked.rowCount ?? 0;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Subscription enforcement failed', { error: (error as Error).message });
    throw error;
  } finally {
    client.release();
  }
};

/**
 * The two warnings before expiry (14 and 7 days). One row per gym per window,
 * so a restart or a re-run never spams the owner with duplicates.
 */
export const sendRenewalWarnings = async (): Promise<number> => {
  const client = await getAdminClient();
  try {
    let sent = 0;
    for (const days of WARN_DAYS) {
      const due = await client.query(
        `SELECT g.id, g.name, g.subscription_expires_at
           FROM gyms g
          WHERE g.deleted_at IS NULL
            AND g.is_active = true
            AND g.subscription_expires_at IS NOT NULL
            AND g.subscription_expires_at BETWEEN NOW() AND NOW() + make_interval(days => $1::int)
            AND NOT EXISTS (
              SELECT 1 FROM activity_logs a
               WHERE a.gym_id = g.id
                 AND a.action_description LIKE $2
                 AND a.created_at > NOW() - INTERVAL '20 days'
            )`,
        [days, `تذكير تجديد قبل ${days} يوم%`]
      );
      for (const gym of due.rows) {
        const on = new Date(gym.subscription_expires_at).toISOString().slice(0, 10);
        await client.query(
          `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
           VALUES ($1, NULL, $2, 'system')`,
          [gym.id, `تذكير تجديد قبل ${days} يوم — الاشتراك بينتهي في ${on}`]
        );
        sent++;
      }
    }
    if (sent) logger.info(`Renewal warnings queued: ${sent}`);
    return sent;
  } finally {
    client.release();
  }
};

if (require.main === module) {
  executeSubscriptionEnforcement()
    .then((count) => {
      logger.info(`Enforcement one-shot complete (${count} suspended)`);
      process.exit(0);
    })
    .catch((err) => {
      logger.error('Enforcement fatal error', { error: (err as Error).message });
      process.exit(1);
    });
}

export function scheduleSubscriptionEnforcement(): void {
  // 02:10 — right after the member-subscription cleanup at 02:00, staggered.
  cron.schedule('10 2 * * *', () => {
    sendRenewalWarnings().catch(() => {});
    executeSubscriptionEnforcement().catch(() => {});
  });
  logger.info('Gym subscription enforcement scheduled for 02:10 AM');

  // Boot-time pass: guarantees the suspended-state is correct immediately after
  // deploy/restart instead of waiting for the nightly tick (idempotent update).
  executeSubscriptionEnforcement().catch((err) => {
    logger.error('Boot-time subscription enforcement failed', { error: (err as Error).message });
  });
}
