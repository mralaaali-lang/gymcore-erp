import { Request } from 'express';
import { query } from '../config/database';
import logger from '../config/logger';

/**
 * Activity log writer — every entry carries who did it and when.
 *
 * `activity_logs.created_at` is the time; `actor_name` / `actor_role` are
 * filled here, and a database trigger (`trg_activity_actor`, migration 090)
 * fills them for the ~20 legacy call sites that insert with a staff_user_id
 * only. That means the whole log reads the same way regardless of which
 * controller wrote the row: a person's name, their role, what they did, and
 * whether it was allowed.
 */

export interface AuditInput {
  gymId: string | null;
  staffUserId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  action: string;
  permission?: string | null;
  result?: 'allowed' | 'denied';
  httpMethod?: string | null;
  route?: string | null;
  details?: Record<string, unknown> | null;
  ip?: string | null;
}

export async function writeAudit(entry: AuditInput): Promise<void> {
  try {
    await query(
      `INSERT INTO activity_logs
         (gym_id, staff_user_id, actor_name, actor_role, action_description,
          permission, result, http_method, route, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        entry.gymId,
        entry.staffUserId ?? null,
        entry.actorName ?? null,
        entry.actorRole ?? null,
        entry.action,
        entry.permission ?? null,
        entry.result ?? 'allowed',
        entry.httpMethod ?? null,
        entry.route ?? null,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ip ?? null,
      ]
    );
  } catch (err) {
    // Auditing must never break the request it describes.
    logger.warn('Failed to write audit entry', { action: entry.action, error: (err as Error).message });
  }
}

/** Audit helper bound to the request's actor. */
export function auditFromRequest(
  req: Request,
  action: string,
  opts: {
    permission?: string | null;
    result?: 'allowed' | 'denied';
    details?: Record<string, unknown> | null;
  } = {}
): Promise<void> {
  const staff = req.staff;
  return writeAudit({
    gymId: staff?.gym_id ?? null,
    staffUserId: staff?.staff_user_id ?? null,
    actorName: req.actorName ?? null,
    actorRole: staff?.role ?? null,
    action,
    permission: opts.permission?.slice(0, 64) ?? null,
    result: opts.result ?? 'allowed',
    httpMethod: req.method,
    route: typeof req.route?.path === 'string' ? req.route.path : null,
    details: opts.details ?? null,
    ip: req.ip ?? null,
  });
}
