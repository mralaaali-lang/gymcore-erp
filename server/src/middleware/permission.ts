import { RequestHandler } from 'express';
import { defaultPermissionsFor, isKnownPermission } from '../auth/permissions';
import { auditFromRequest } from '../services/audit';

function authorize(codes: string[], any: boolean): RequestHandler {
  if (!codes.length || codes.some((code) => !isKnownPermission(code))) {
    throw new Error('Route declares an unknown permission');
  }
  return (req, res, next) => {
    if (!req.staff) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const granted = defaultPermissionsFor(req.staff.role);
    const allowed = any ? codes.some((c) => granted.includes(c)) : codes.every((c) => granted.includes(c));
    if (!allowed) {
      void auditFromRequest(req, 'محاولة وصول مرفوضة', {
        permission: codes.join(','), result: 'denied',
      }).finally(() => res.status(403).json({ error: 'Access denied.', code: 'PERMISSION_DENIED' }));
      return;
    }
    // Record successful capability-gated writes with route template only.
    // Do not duplicate controller events for staff create/update.
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
        !(codes.includes('staff.manage') && ['POST /api/staff', 'PUT /api/staff/:id', 'DELETE /api/staff/:id', 'POST /auth/register'].includes(`${req.method} ${req.route?.path}`))) {
      const json = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          void auditFromRequest(req, 'تنفيذ إجراء', { permission: codes.join(',') }).finally(() => {
            if (!res.headersSent && !res.destroyed) json(body);
          });
          return res;
        }
        return json(body);
      };
    }
    next();
  };
}

export const requirePermission = (...codes: string[]) => authorize(codes, false);
export const requireAnyPermission = (...codes: string[]) => authorize(codes, true);
