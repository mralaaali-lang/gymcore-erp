import { Request, Response } from 'express';
import { query } from '../config/database';
import logger from '../config/logger';
import { PERMISSIONS, ROLES, defaultPermissionsFor } from '../auth/permissions';

export const getRolesMatrix = (_req: Request, res: Response): void => {
  res.json({ data: {
    roles: ROLES.map((role) => ({ ...role, permissions: defaultPermissionsFor(role.code) })),
    permissions: PERMISSIONS,
  } });
};

export const listAuditLogs = async (req: Request, res: Response): Promise<void> => {
  const gymId = req.staff?.gym_id;
  if (!gymId) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const limit = Math.max(1, Math.min(parseInt(String(req.query.limit ?? '100'), 10) || 100, 500));
  const result = String(req.query.result ?? '').trim();
  try {
    const params: unknown[] = [gymId];
    let where = 'WHERE al.gym_id = $1';
    if (result === 'allowed' || result === 'denied') {
      params.push(result);
      where += ` AND al.result = $${params.length}`;
    }
    params.push(limit);
    const rows = await query(
      `SELECT al.id, al.created_at, al.actor_name, al.actor_role, al.action_description,
              al.permission, al.result, al.http_method, al.route, al.details, al.ip_address
         FROM activity_logs al
         ${where}
        ORDER BY al.created_at DESC
        LIMIT $${params.length}`,
      params
    );
    res.json({ data: rows.rows });
  } catch (error) {
    logger.error('listAuditLogs failed', { error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};
