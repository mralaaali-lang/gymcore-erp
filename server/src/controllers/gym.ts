import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { query } from '../config/database';
import logger from '../config/logger';

/**
 * Owner approval code (product decision 2026-12-26).
 *
 * Money that leaves the drawer — a refund, a voided payment, a frozen plan —
 * is not a cashier's call. The owner sets a 4-6 digit code once; from then on
 * anyone who is not the manager has to type it for those actions. The code is
 * stored as a bcrypt hash in gym_settings and never returned by any endpoint.
 */
export const APPROVAL_CODE_KEY = 'owner_approval_code';

export type ApprovalCheck = 'ok' | 'missing' | 'wrong' | 'not_set';

export async function verifyOwnerApprovalCode(gymId: string, code: unknown): Promise<ApprovalCheck> {
  const r = await query(
    `SELECT setting_value FROM gym_settings WHERE gym_id = $1 AND setting_key = $2`,
    [gymId, APPROVAL_CODE_KEY],
  );
  if (!r.rows.length) return 'not_set';
  const supplied = String(code ?? '').trim();
  if (!supplied) return 'missing';
  const ok = await bcrypt.compare(supplied, String(r.rows[0].setting_value));
  return ok ? 'ok' : 'wrong';
}

/** POST /api/gym/approval-code — the owner sets (or replaces) the code. */
export const setApprovalCode = async (req: Request, res: Response): Promise<void> => {
  const gym_id = req.staff?.gym_id;
  const code = String((req.body as { code?: string })?.code ?? '').trim();
  if (!/^\d{4,6}$/.test(code)) {
    res.status(400).json({ error: 'كود الموافقة لازم يكون من ٤ لـ٦ أرقام.' });
    return;
  }
  try {
    const hash = await bcrypt.hash(code, 10);
    await query(
      `INSERT INTO gym_settings (gym_id, setting_key, setting_value, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (gym_id, setting_key)
       DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = NOW()`,
      [gym_id, APPROVAL_CODE_KEY, hash],
    );
    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, $2, 'تعيين كود موافقة المالك', $3)`,
      [gym_id, req.staff?.staff_user_id ?? null, req.ip ?? null],
    );
    res.json({ data: { approval_code_set: true } });
  } catch (e) {
    logger.error('setApprovalCode failed', { error: (e as Error).message });
    res.status(500).json({ error: 'Internal error' });
  }
};

/** DELETE /api/gym/approval-code — the owner removes it. */
export const clearApprovalCode = async (req: Request, res: Response): Promise<void> => {
  const gym_id = req.staff?.gym_id;
  try {
    await query(`DELETE FROM gym_settings WHERE gym_id = $1 AND setting_key = $2`, [gym_id, APPROVAL_CODE_KEY]);
    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, $2, 'إلغاء كود موافقة المالك', $3)`,
      [gym_id, req.staff?.staff_user_id ?? null, req.ip ?? null],
    );
    res.json({ data: { approval_code_set: false } });
  } catch (e) {
    logger.error('clearApprovalCode failed', { error: (e as Error).message });
    res.status(500).json({ error: 'Internal error' });
  }
};

// === ANNOUNCEMENTS ===
export const listAnnouncements = async (req: Request, res: Response) => {
  const gym_id = req.staff?.gym_id;
  try {
    const r = await query(`SELECT a.*, su.full_name AS staff_name FROM announcements a LEFT JOIN staff_users su ON a.staff_user_id=su.id WHERE a.gym_id=$1 ORDER BY a.is_pinned DESC, a.created_at DESC`, [gym_id]);
    res.json({ data: r.rows });
  } catch (e: any) { logger.error('listAnnouncements failed', { error: e.message }); res.status(500).json({ error: 'Internal error' }); }
};

export const createAnnouncement = async (req: Request, res: Response) => {
  const { title, content, target_audience, is_pinned } = req.body;
  const gym_id = req.staff?.gym_id;
  const staff_user_id = req.staff?.staff_user_id;
  try {
    const r = await query(`INSERT INTO announcements (gym_id, staff_user_id, title, content, target_audience, is_pinned) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [gym_id, staff_user_id, title, content, target_audience || 'all', is_pinned || false]);
    res.status(201).json({ data: r.rows[0] });
  } catch (e: any) { logger.error('createAnnouncement failed', { error: e.message }); res.status(500).json({ error: 'Internal error' }); }
};

// === SETTINGS ===
export const getSettings = async (req: Request, res: Response) => {
  const gym_id = req.staff?.gym_id;
  try {
    // Merge gym_settings (key-value) with gyms table columns.
    // This ensures edits made by super-admin on the gyms table are reflected.
    const [gymRows, settingsRows] = await Promise.all([
      query(`SELECT name, phone, address_street, address_state,
                    address_country, timezone, date_format, time_format,
                    first_day_of_week, language, logo_url, currency
             FROM gyms WHERE id=$1`, [gym_id]),
      query(`SELECT setting_key, setting_value FROM gym_settings WHERE gym_id=$1`, [gym_id]),
    ]);
    const gym = gymRows.rows[0] as Record<string, unknown> | undefined;
    const settings: Record<string, string> = {};
    if (gym) {
      settings.gym_name = (gym.name as string) || '';
      settings.gym_phone = (gym.phone as string) || '';
      settings.gym_address = (gym.address_street as string) || '';
      settings.gym_state = (gym.address_state as string) || '';
      settings.gym_country = (gym.address_country as string) || 'Egypt';
      settings.gym_timezone = (gym.timezone as string) || 'Africa/Cairo';
      settings.date_format = (gym.date_format as string) || 'DD/MM/YYYY';
      settings.time_format = (gym.time_format as string) || '12h';
      settings.first_day_of_week = (gym.first_day_of_week as string) || 'Sunday';
      settings.language_setting = (gym.language as string) || 'ar';
      settings.logo_url = (gym.logo_url as string) || '';
      settings.currency = (gym.currency as string) || 'EGP';
    }
    // gym_settings overrides any gyms column (more specific per-gym config)
    settingsRows.rows.forEach((row: any) => {
      // The approval code is a hash; it never leaves the server. The screen
      // only needs to know whether one is set.
      if (row.setting_key === APPROVAL_CODE_KEY) {
        settings.owner_approval_code_set = 'true';
        return;
      }
      settings[row.setting_key] = row.setting_value;
    });
    if (!settings.owner_approval_code_set) settings.owner_approval_code_set = 'false';
    res.json({ data: settings });
  } catch (e: any) { logger.error('getSettings failed', { error: e.message }); res.status(500).json({ error: 'Internal error' }); }
};

export const updateSettings = async (req: Request, res: Response) => {
  const gym_id = req.staff?.gym_id;
  const settings = req.body;
  try {
    // Map known setting keys back to gyms table columns for sync
    const gymColumnMap: Record<string, string> = {
      gym_name: 'name',
      gym_phone: 'phone',
      gym_address: 'address_street',
      gym_state: 'address_state',
      gym_country: 'address_country',
      gym_timezone: 'timezone',
      date_format: 'date_format',
      time_format: 'time_format',
      first_day_of_week: 'first_day_of_week',
      language_setting: 'language',
      // units_system intentionally unmapped: the gyms.units_system column was
      // dropped in migration 040_tenant_schema_cleanup — mapping it here would
      // emit `UPDATE gyms SET units_system=…` and 500 the whole settings save.
      logo_url: 'logo_url',
      currency: 'currency',
    };
    const gymUpdates: Record<string, string> = {};
    for (const [key, value] of Object.entries(settings)) {
      const col = gymColumnMap[key];
      if (col) gymUpdates[col] = value as string;
    }
    if (Object.keys(gymUpdates).length > 0) {
      const sets = Object.entries(gymUpdates)
        .map(([col], i) => `${col} = $${i + 1}`)
        .join(', ');
      const values = Object.values(gymUpdates);
      await query(`UPDATE gyms SET ${sets} WHERE id = $${values.length + 1}`, [...values, gym_id]);
    }

    for (const [key, value] of Object.entries(settings)) {
      await query(`INSERT INTO gym_settings (gym_id, setting_key, setting_value) VALUES ($1,$2,$3) ON CONFLICT (gym_id, setting_key) DO UPDATE SET setting_value=EXCLUDED.setting_value, updated_at=NOW()`, [gym_id, key, value]);
    }
    res.json({ success: true });
  } catch (e: any) { logger.error('updateSettings failed', { error: e.message }); res.status(500).json({ error: 'Internal error' }); }
};
