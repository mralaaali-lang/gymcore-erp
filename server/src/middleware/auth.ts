import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import pool, { query } from '../config/database';
import { type GymRole, isStaffRole } from '../auth/permissions';
import logger from '../config/logger';
import { setTenantGymId } from '../config/tenantContext';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TokenPayload {
  staff_user_id?: string;
  member_id?: string;
  gym_id: string;
  role: GymRole;
  jti?: string;
}

declare global {
  namespace Express {
    interface Request {
      staff?: TokenPayload;
      /** Actor name for the audit log. */
      actorName?: string;
    }
  }
}

export const authenticateAndIsolateTenant = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const authHeader = req.headers.authorization;
  let token: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (req.cookies.access_token) {
    token = req.cookies.access_token;
  }

  if (!token) {
    res.status(401).json({ error: 'Access denied. No token provided.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as TokenPayload;
    if (!decoded.gym_id || (!decoded.staff_user_id && (!decoded.member_id || decoded.role !== 'member'))) {
      res.status(401).json({ error: 'Invalid identity.' });
      return;
    }
    req.staff = decoded;

    if (decoded.gym_id) {
      setTenantGymId(decoded.gym_id);
    }

    // Verify staff + gym still active on every request (TOCTOU prevention)
    if (decoded.staff_user_id) {
      const result = await query(
        `SELECT s.role, s.full_name, s.is_active AS staff_active, g.is_active AS gym_active
         FROM staff_users s JOIN gyms g ON s.gym_id = g.id
         WHERE s.id = $1 AND s.gym_id = $2 AND s.deleted_at IS NULL`,
        [decoded.staff_user_id, decoded.gym_id]
      );
      if (result.rows.length === 0 || !result.rows[0].staff_active || !result.rows[0].gym_active) {
        res.status(403).json({ error: 'Access denied. Account or gym is deactivated.' });
        return;
      }
      const { role, full_name } = result.rows[0];
      if (!isStaffRole(role)) {
        res.status(403).json({ error: 'Access denied. Unknown staff role.' });
        return;
      }
      req.staff = { ...decoded, role, member_id: undefined };
      req.actorName = full_name;
    }

    if (req.staff.role === 'member') {
      // معرّف عضو مش UUID سليم = توكن مش سليم، مش 500 من القاعدة.
      if (!UUID_RE.test(String(req.staff.member_id))) {
        res.status(401).json({ error: 'Invalid identity.' });
        return;
      }
      const member = await query(
        `SELECT m.full_name FROM members m JOIN gyms g ON g.id = m.gym_id
         WHERE m.id = $1 AND m.gym_id = $2 AND m.deleted_at IS NULL
           AND COALESCE(m.is_blacklisted, false) = false AND g.is_active`,
        [req.staff.member_id, req.staff.gym_id]
      );
      if (!member.rows.length) {
        res.status(403).json({ error: 'Access denied. Account or gym is deactivated.' });
        return;
      }
      req.actorName = member.rows[0].full_name;
    }

    // Check if this specific session (jti) has been revoked
    if (decoded.jti) {
      const sessionCheck = await pool.query(
        `SELECT revoked_at FROM user_sessions WHERE token_jti = $1 AND staff_user_id = $2`,
        [decoded.jti, decoded.staff_user_id]
      );
      if (sessionCheck.rows.length === 0 || sessionCheck.rows[0].revoked_at) {
        // 401 (not 403): the credential itself is no longer valid, so the
        // client must re-authenticate — the frontend refresh interceptor
        // keys on 401. 403 here left users stuck on silent dead dashboards.
        res.status(401).json({ error: 'Session has been revoked. Please log in again.' });
        return;
      }
      // Update last_active_at
      await pool.query(
        `UPDATE user_sessions SET last_active_at = NOW() WHERE token_jti = $1`,
        [decoded.jti]
      ).catch(() => {});
    }

    // Read-only gym: everything is readable, nothing is writable.
    if (
      req.staff?.gym_id &&
      WRITE_METHODS.has(req.method) &&
      !READ_ONLY_ALLOWED.some((re) => re.test(req.path)) &&
      (await gymIsReadOnly(req.staff.gym_id))
    ) {
      res.status(403).json({
        code: 'READ_ONLY_MODE',
        error: 'الاشتراك منتهي والمهلة خلصت — بياناتك كلها متاحة للقراءة، والكتابة بترجع أول ما تجدد الاشتراك.',
      });
      return;
    }

    next();
  } catch (error) {
    // 401 (not 403): invalid/expired token means "not authenticated" — this
    // is what triggers the frontend's refresh-and-retry flow. A stale 5-min
    // access token previously returned 403, which the client never refreshes,
    // leaving every staff API call dead until a hard logout.
    res.status(401).json({ error: 'Invalid or expired token.' });
  }
};


/**
 * Read-only mode (product decision 2026-12-26): when a gym's subscription is
 * past its grace period the gym keeps reading everything and stops writing.
 * The state lives on gyms.subscription_status = 'readonly' and is set by
 * cron/subscriptionEnforcement.ts. Cached for a minute so this check does not
 * add a query to every request, and flipped back the moment a gym renews.
 */
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// Writes a read-only gym must still be able to make: signing in and out, and
// anything that lets it pay us and come back.
const READ_ONLY_ALLOWED = [/^\/auth\//, /^\/platform\//, /^\/api\/billing/, /^\/api\/demo\//];

const readOnlyCache = new Map<string, { readonly: boolean; at: number }>();
const READ_ONLY_TTL_MS = 60_000;

async function gymIsReadOnly(gymId: string): Promise<boolean> {
  const hit = readOnlyCache.get(gymId);
  if (hit && Date.now() - hit.at < READ_ONLY_TTL_MS) return hit.readonly;
  const r = await pool.query(`SELECT subscription_status FROM gyms WHERE id = $1`, [gymId]);
  const readonly = r.rows[0]?.subscription_status === 'readonly';
  readOnlyCache.set(gymId, { readonly, at: Date.now() });
  return readonly;
}

export const requireRole = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.staff) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (!roles.includes(req.staff.role)) {
      res.status(403).json({ error: `Access denied. Required role: ${roles.join(' or ')}` });
      return;
    }

    next();
  };
};
