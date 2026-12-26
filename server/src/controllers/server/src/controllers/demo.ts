/**
 * Demo entry — the one-click way into the demo gym.
 *
 * POST /api/demo/enter
 *   No body, no password. Builds the demo gym if it is missing (or stale) and
 *   signs the caller in as its manager, with the same cookies a normal login
 *   would set, so the console opens exactly as a real gym owner sees it.
 *
 * Why this exists: the demo is the thing a gym owner is shown on a phone. A
 * password field in front of it loses half the people who would have looked.
 *
 * Guard rails:
 *   - Only the demo gym is ever touched; the staff user is looked up by the
 *     demo gym's id, never by email alone.
 *   - The route is rate-limited by the same limiter the login form uses.
 *   - DEMO_GYM=false switches the whole thing off (the route then 404s).
 */
import { Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { query, getAdminClient } from '../config/database';
import { setTenantGymId } from '../config/tenantContext';
import logger from '../config/logger';
import type { TokenPayload } from '../middleware/auth';
import { demoEnabled, ensureDemoGym, refreshDemoGymIfDue, DEMO_SUBDOMAIN } from '../services/demoGym';

const JWT_SECRET = process.env.JWT_SECRET as string;

const cookieOptions = (maxAge: number) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  maxAge,
  path: '/',
});

export const enterDemo = async (_req: Request, res: Response): Promise<void> => {
  if (!demoEnabled()) {
    res.status(404).json({ error: 'Demo is disabled.' });
    return;
  }

  try {
    // Cheap path first: if the demo gym is there and fresh, do not rebuild it.
    const existing = await query(
      `SELECT id FROM gyms WHERE subdomain = $1 AND is_active = true`,
      [DEMO_SUBDOMAIN],
    ).catch(() => ({ rows: [] as { id: string }[] }));

    if (!existing.rows.length) {
      await ensureDemoGym(true);
    } else {
      await refreshDemoGymIfDue();
    }

    const adminClient = await getAdminClient();
    let staff;
    try {
      const result = await adminClient.query(
        `SELECT s.id, s.gym_id, s.role, s.full_name
           FROM staff_users s
           JOIN gyms g ON g.id = s.gym_id
          WHERE g.subdomain = $1 AND s.role = 'manager' AND s.is_active = true
          ORDER BY s.created_at
          LIMIT 1`,
        [DEMO_SUBDOMAIN],
      );
      await adminClient.query('COMMIT');
      staff = result.rows[0];
    } catch (e) {
      await adminClient.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      adminClient.release();
    }

    if (!staff) {
      logger.error('Demo gym has no active manager after seeding');
      res.status(500).json({ error: 'Demo gym is not ready yet. Try again in a moment.' });
      return;
    }

    setTenantGymId(staff.gym_id);

    const jti = crypto.randomUUID();
    const payload: TokenPayload = {
      staff_user_id: staff.id,
      gym_id: staff.gym_id,
      role: staff.role,
      jti,
    };

    const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: '5m' });
    const refreshToken = jwt.sign(
      { staff_user_id: staff.id, gym_id: staff.gym_id, type: 'refresh', jti },
      JWT_SECRET,
      { expiresIn: '7d' },
    );

    res.cookie('access_token', accessToken, cookieOptions(5 * 60 * 1000));
    res.cookie('refresh_token', refreshToken, cookieOptions(7 * 24 * 60 * 60 * 1000));

    await query(
      `INSERT INTO refresh_tokens (staff_user_id, gym_id, token_jti, expires_at)
       VALUES ($1, $2, $3, NOW() + INTERVAL '7 days')`,
      [staff.id, staff.gym_id, jti],
    );

    logger.info('Demo entry', { gymId: staff.gym_id, staffId: staff.id });

    res.json({
      data: {
        demo: true,
        role: staff.role,
        gym_id: staff.gym_id,
        full_name: staff.full_name,
        redirect: '/admin/dashboard',
      },
    });
  } catch (error) {
    logger.error('Demo entry failed', { error: (error as Error).message });
    res.status(500).json({ error: 'تعذّر تجهيز النسخة التجريبية. جرّب تاني بعد شوية.' });
  }
};
