import { Request, Response } from 'express';
import crypto from 'crypto';
import { query } from '../config/database';
import { setTenantGymId } from '../config/tenantContext';
import { broadcastCheckIn } from '../services/realtime';
import { enqueueCheckIn } from '../services/queue';
import { whatsapp } from '../services/whatsapp';
import logger from '../config/logger';

const QR_WINDOW_SECONDS = 30;

// §34ح — house limit for a gym visit. A session still open after this window
// is treated as forgotten check-out and stamped automatically at read time.
export const SESSION_HOURS = 1;

/**
 * §34ح — lazy check-out: stamp any session older than the house limit with
 * check_out_time = check_in_time + 1h, right before anyone reads presence
 * numbers. No cron, no background writer — the "متواجدين الآن" figure and
 * the today-list can never show a ghost that left an hour ago.
 */
export async function closeStaleSessions(gym_id: string | undefined): Promise<void> {
  if (!gym_id) return;
  await query(
    `UPDATE attendance_logs
     SET check_out_time = check_in_time + INTERVAL '${SESSION_HOURS} hours'
     WHERE gym_id = $1 AND check_out_time IS NULL
       AND check_in_time < NOW() - INTERVAL '${SESSION_HOURS} hours'`,
    [gym_id]
  );
}

interface DecodedQrPayload {
  member_id: string;
  gym_id: string;
  timestamp: number;
  signature: string;
}

type QrDecodeResult =
  | { ok: true; payload: DecodedQrPayload }
  | { ok: false; status: number; error: string };

/**
 * Decodes a base64 QR payload, checks its rotation window, and verifies its
 * HMAC signature. Shared by both the staff-authenticated and public
 * verification endpoints so the security-critical logic exists in exactly
 * one place instead of being copy-pasted (previously it was duplicated
 * across verifyAndRegisterAttendance and verifyPublicQrPass, which is how
 * things silently drift out of sync over time).
 */
function decodeAndVerifyQr(qr_token: string, expectedGymId?: string): QrDecodeResult {
  let decodedData: Partial<DecodedQrPayload>;
  try {
    decodedData = JSON.parse(Buffer.from(qr_token, 'base64').toString('utf-8'));
  } catch {
    return { ok: false, status: 400, error: 'Invalid QR token encoding.' };
  }

  const { member_id, gym_id, timestamp, signature } = decodedData;
  if (!member_id || !gym_id || !timestamp || !signature) {
    return { ok: false, status: 400, error: 'Invalid QR token structure.' };
  }

  const tokenAgeSeconds = Math.abs(Date.now() - timestamp) / 1000;
  if (tokenAgeSeconds > QR_WINDOW_SECONDS) {
    return { ok: false, status: 400, error: `Access Denied. Expired QR code. Maximum window is ${QR_WINDOW_SECONDS} seconds.` };
  }

  if (expectedGymId && gym_id !== expectedGymId) {
    return { ok: false, status: 403, error: 'Tenant mismatch security alert. QR belongs to a different gym.' };
  }

  const systemSecret = (process.env.QR_SECRET_SALT as string) + gym_id;
  const localSignature = crypto
    .createHmac('sha256', systemSecret)
    .update(`${member_id}-${gym_id}-${timestamp}`)
    .digest('hex');

  if (localSignature !== signature) {
    return { ok: false, status: 400, error: 'Access Denied. Tampered or invalid QR signature.' };
  }

  return { ok: true, payload: { member_id, gym_id, timestamp, signature } };
}

/**
 * Runs every check that must pass before a member is let in and logged —
 * exists, not blacklisted, has an active subscription, hasn't already
 * checked in today — then records the attendance row and fires the
 * (best-effort) side effects. Shared by the QR flow and the manual-phone
 * fallback flow so both paths enforce identical business rules.
 */
async function performCheckIn(
  member_id: string,
  gym_id: string,
  entry_method: 'qr_code' | 'manual_phone',
  verified_by_staff_id: string | undefined,
  res: Response,
  /**
   * When the check-in really happened. Set only by the offline queue on the
   * front desk: a check-in taken while the internet was down is replayed later
   * and must keep its original time (and its original day for the "already
   * checked in today" rule), not the replay time.
   */
  happenedAt?: Date,
): Promise<void> {
  const statusCheck = await query(
    `SELECT m.id, m.full_name, decrypt_sensitive(m.phone_encrypted) as phone_number, m.is_blacklisted, m.allowed_days, s.status, s.end_date
     FROM members m
     LEFT JOIN LATERAL (
       SELECT status, end_date FROM member_subscriptions
       WHERE member_id = m.id AND gym_id = m.gym_id
       ORDER BY created_at DESC LIMIT 1
     ) s ON true
     WHERE m.id = $1 AND m.gym_id = $2`,
    [member_id, gym_id]
  );

  if (statusCheck.rows.length === 0) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const member = statusCheck.rows[0];

  if (member.is_blacklisted) {
    res.status(403).json({ error: 'Access Denied. Profile is blacklisted.' });
    return;
  }

  // سياسة الدخول من الإعدادات (grid واحد): سماح بعد الانتهاء + دخول بلا
  // اشتراك + مواعيد العمل + أيام التشغيل. الفارغ = بلا قيد.
  let graceDays = 0;
  let allowNoSub = false;
  let workOpen: string | null = null;
  let workClose: string | null = null;
  let workDays: string[] | null = null;
  try {
    const pol = await query(
      `SELECT setting_key, setting_value FROM gym_settings
       WHERE gym_id = $1 AND setting_key IN
         ('sub_grace_days', 'allow_no_sub', 'work_open', 'work_close', 'work_days')`,
      [gym_id]
    );
    for (const row of pol.rows) {
      const v = String(row.setting_value ?? '').trim();
      if (row.setting_key === 'sub_grace_days') {
        const n = parseInt(v, 10);
        if (Number.isFinite(n) && n > 0) graceDays = Math.min(n, 90);
      }
      if (row.setting_key === 'allow_no_sub') allowNoSub = v === 'true';
      if (row.setting_key === 'work_open' && /^\d{2}:\d{2}/.test(v)) workOpen = v.slice(0, 5);
      if (row.setting_key === 'work_close' && /^\d{2}:\d{2}/.test(v)) workClose = v.slice(0, 5);
      if (row.setting_key === 'work_days' && v) {
        const list = v.split(',').map((d) => d.trim()).filter(Boolean);
        if (list.length > 0 && list.length < 7) workDays = list;
      }
    }
  } catch { /* permissive defaults stand */ }

  if (workOpen && workClose) {
    const nowRes = await query(`SELECT now()::time AS t, EXTRACT(DOW FROM CURRENT_DATE)::int AS dow`);
    const now = String(nowRes.rows[0]?.t ?? '').slice(0, 5);
    const inHours = workOpen <= workClose
      ? (now >= workOpen && now <= workClose)
      : (now >= workOpen || now <= workClose);
    if (!inHours) {
      res.status(403).json({ error: `Access Denied. خارج مواعيد العمل (${workOpen}–${workClose}).` });
      return;
    }
    if (workDays) {
      const dayMap = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
      if (!workDays.includes(dayMap[Number(nowRes.rows[0]?.dow ?? -1)] ?? '')) {
        res.status(403).json({ error: 'Access Denied. الصالة مغلقة اليوم.' });
        return;
      }
    }
  }

  if (!member.status || member.status !== 'active') {
    if (member.status === 'frozen' || member.status === 'cancelled') {
      res.status(403).json({ error: `Access Denied. subscription is ${member.status}.` });
      return;
    }
    const endLeft = member.end_date ? member.end_date : null;
    let graced = false;
    if (graceDays > 0 && endLeft) {
      const g = await query(`SELECT $1::date >= CURRENT_DATE - ($2 || ' days')::interval AS ok`, [endLeft, graceDays]);
      graced = g.rows[0]?.ok === true;
    }
    if (!graced && !(allowNoSub && !member.status)) {
      const reason = !member.status ? 'no active subscription found' : `subscription is ${member.status}`;
      res.status(403).json({ error: `Access Denied. ${reason}.` });
      return;
    }
  }

  // أيام الحضور المسموحة للعضو (فارغ = كل الأيام) — تمنع بصمة/يدوي معًا
  // لأن كل المسارات تمر هنا. اليوم بتوقيت قاعدة البيانات (نفس عرف
  // «حضر اليوم» الحالي في هذه الشاشة).
  const allowedDays = member.allowed_days as string[] | null;
  if (allowedDays && allowedDays.length > 0) {
    const dowRes = await query(`SELECT EXTRACT(DOW FROM CURRENT_DATE)::int AS dow`);
    const dayMap = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const today = dayMap[Number(dowRes.rows[0]?.dow ?? -1)] ?? '';
    if (!allowedDays.includes(today)) {
      res.status(403).json({ error: 'Access Denied. اليوم خارج أيام الحضور المسموحة لهذا العضو.' });
      return;
    }
  }

  const dayOf = happenedAt ? happenedAt.toISOString().slice(0, 10) : null;
  const todayCheck = dayOf
    ? await query(
        `SELECT id FROM attendance_logs
         WHERE member_id = $1 AND gym_id = $2 AND check_in_time::date = $3::date`,
        [member_id, gym_id, dayOf],
      )
    : await query(
        `SELECT id FROM attendance_logs
         WHERE member_id = $1 AND gym_id = $2 AND check_in_time::date = CURRENT_DATE`,
        [member_id, gym_id]
      );

  if (todayCheck.rows.length > 0) {
    res.status(400).json({ error: 'Member has already checked in today.' });
    return;
  }

  const attendanceResult = happenedAt
    ? await query(
        `INSERT INTO attendance_logs (gym_id, member_id, entry_method, verified_by_staff_id, check_in_time)
         VALUES ($1, $2, $3, $4, $5) RETURNING id, check_in_time`,
        [gym_id, member_id, entry_method, verified_by_staff_id || null, happenedAt.toISOString()],
      )
    : await query(
        `INSERT INTO attendance_logs (gym_id, member_id, entry_method, verified_by_staff_id)
         VALUES ($1, $2, $3, $4) RETURNING id, check_in_time`,
        [gym_id, member_id, entry_method, verified_by_staff_id || null]
      );

  if (verified_by_staff_id) {
    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [gym_id, verified_by_staff_id, `Check-in verified for member ${member.full_name} (${member_id}) via ${entry_method}`, null]
    );
  }

  try {
    broadcastCheckIn({
      type: 'checkin',
      gym_id,
      member_name: member.full_name,
      check_in_time: attendanceResult.rows[0].check_in_time,
      entry_method,
    });
  } catch { /* real-time broadcast is best-effort, never block check-in on it */ }

  try {
    await enqueueCheckIn({ memberId: member_id, gymId: gym_id, timestamp: new Date().toISOString() });
  } catch { /* queue is best-effort */ }

  // Fixed bug: the SQL above now actually selects phone_number (the old
  // verifyAndRegisterAttendance query didn't), so this notification is no
  // longer silently sent to an empty string for staff-verified check-ins.
  whatsapp.sendMessage({
    to: member.phone_number || '',
    memberName: member.full_name,
    type: 'attendance',
    gymName: undefined,
  }).catch(() => {});

  res.status(200).json({
    success: true,
    message: 'Access Granted. Welcome!',
    record: attendanceResult.rows[0],
  });
}

// ====================================================================
// Staff-authenticated QR check-in (front desk scans a member's rotating pass)
// ====================================================================
export const verifyAndRegisterAttendance = async (req: Request, res: Response): Promise<void> => {
  const { qr_token } = req.body;
  const staff_gym_id = req.staff?.gym_id;
  const verified_by_staff_id = req.staff?.staff_user_id;

  if (!qr_token) {
    res.status(400).json({ error: 'QR token is required.' });
    return;
  }

  const decoded = decodeAndVerifyQr(qr_token, staff_gym_id);
  if (!decoded.ok) {
    res.status(decoded.status).json({ error: decoded.error });
    return;
  }

  try {
    await performCheckIn(decoded.payload.member_id, decoded.payload.gym_id, 'qr_code', verified_by_staff_id, res);
  } catch (error) {
    logger.error('QR verification failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal validation failure.' });
  }
};

/**
 * §35ب — unified check-in lookup for the front-desk smart field.
 * One query string is matched against the four real identity keys a
 * receptionist can actually have on hand: full name (ILIKE), phone
 * (plaintext column or hash), and the member UUID itself (the "code"
 * printed on some member cards / used by the pass payload). There is no
 * separate membership-code column in the members table, so we resolve
 * against what exists rather than inventing a fake one.
 */
export const lookupMembersForCheckIn = async (req: Request, res: Response): Promise<void> => {
  const gym_id = req.staff?.gym_id;
  const q = String(req.query.q ?? '').trim();

  if (!gym_id) {
    res.status(401).json({ error: 'Access denied.' });
    return;
  }
  if (q.length < 2) {
    res.status(200).json({ data: [] });
    return;
  }

  try {
    const result = await query(
      `SELECT m.id, m.full_name, m.is_blacklisted, m.card_code,
              decrypt_sensitive(m.phone_encrypted) AS phone_number,
              (SELECT status FROM member_subscriptions
               WHERE member_id = m.id AND gym_id = m.gym_id
               ORDER BY created_at DESC LIMIT 1) AS sub_status
       FROM members m
       WHERE m.gym_id = $1 AND m.deleted_at IS NULL
         AND (m.full_name ILIKE $2 OR m.phone_number ILIKE $2
              OR m.phone_hash = phone_hash($3) OR m.id::text = $3
              OR m.card_code = $3)
       ORDER BY m.full_name ILIKE $4 DESC, m.created_at DESC
       LIMIT 6`,
      [gym_id, `%${q}%`, q, `${q}%`]
    );
    res.status(200).json({ data: result.rows, count: result.rows.length });
  } catch (error) {
    logger.error('Attendance member lookup failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

export const getTodayAttendance = async (req: Request, res: Response): Promise<void> => {
  const gym_id = req.staff?.gym_id;
  const role = req.staff?.role;

  // §35ب — optional ?date=YYYY-MM-DD turns the today-list into a day log
  // (اليوم / أمس / تاريخ مختار in the redesigned attendance page).
  // Strict format guard before any cast; stale-session cleanup stays
  // today-only because it operates on open sessions, not history.
  const dateParam = String(req.query.date ?? '').trim();
  const dateFilter = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : null;
  if (dateParam && !dateFilter) {
    res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD.' });
    return;
  }

  try {
    // §34ح — settle forgotten exits first so the list's checkout state is
    // truthful at the moment it is read.
    if (role !== 'coach') await closeStaleSessions(gym_id);

    // مدرب: حضور أعضائه هو فقط (نفس نطاق قائمة الأعضاء) — الفلترة في SQL.
    // مدرب من غير staff_user_id في التوكن مالوش نطاق — بيرجع فاضي بدل ما
    // الاستعلام يقع أو (الأسوأ) يعرض حضور الصالة كلها.
    const coachStaffId = req.staff?.staff_user_id ?? null;
    if (role === 'coach' && !coachStaffId) {
      res.status(200).json({ data: [], count: 0 });
      return;
    }
    const coachScope = role === 'coach'
      ? `AND EXISTS (SELECT 1 FROM member_subscriptions msc
           WHERE msc.member_id = m.id AND msc.gym_id = m.gym_id AND msc.deleted_at IS NULL AND msc.status = 'active'
          AND CURRENT_DATE BETWEEN msc.start_date AND msc.end_date AND msc.coach_id = $3)`
      : '';
    const params: unknown[] = [gym_id, dateFilter];
    if (role === 'coach') params.push(coachStaffId);

    const result = await query(
      `SELECT al.id, al.check_in_time, al.check_out_time, al.entry_method, m.full_name, decrypt_sensitive(m.phone_encrypted) as phone_number,
              su.full_name as verified_by_name
       FROM attendance_logs al
       JOIN members m ON al.member_id = m.id
       LEFT JOIN staff_users su ON al.verified_by_staff_id = su.id
       WHERE al.gym_id = $1 AND al.deleted_at IS NULL AND al.check_in_time::date = COALESCE($2::date, CURRENT_DATE)
       ${coachScope}
       ORDER BY al.check_in_time DESC`,
      params
    );

    const rows = result.rows.map((row: Record<string, unknown>) => {
      if (role === 'coach') {
        const { phone_number, ...rest } = row;
        return rest;
      }
      return row;
    });

    res.status(200).json({ data: rows, count: rows.length });
  } catch (error) {
    logger.error('Failed to fetch today attendance', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

export const manualCheckIn = async (req: Request, res: Response): Promise<void> => {
  const { member_phone, member_id, checked_in_at } = req.body;
  // A replayed offline check-in keeps its own moment, but never one from the
  // future and never one older than two days (a stale queue is a mistake, not
  // history worth writing).
  let happenedAt: Date | undefined;
  if (checked_in_at) {
    const t = new Date(String(checked_in_at));
    const ageMs = Date.now() - t.getTime();
    if (!Number.isNaN(t.getTime()) && ageMs >= 0 && ageMs <= 48 * 60 * 60 * 1000) happenedAt = t;
  }
  const gym_id = req.staff?.gym_id;
  const verified_by_staff_id = req.staff?.staff_user_id;

  if (!gym_id) {
    res.status(401).json({ error: 'Access denied.' });
    return;
  }

  try {
    let resolvedMemberId = member_id as string | undefined;

    if (!resolvedMemberId) {
      const lookup = await query(`SELECT id FROM members WHERE (phone_number = $1 OR phone_hash = phone_hash($1)) AND gym_id = $2`, [member_phone, gym_id]);
      if (lookup.rows.length === 0) {
        res.status(404).json({ error: 'No member found with this phone number.' });
        return;
      }
      resolvedMemberId = lookup.rows[0].id;
    }

    await performCheckIn(resolvedMemberId!, gym_id, 'manual_phone', verified_by_staff_id, res, happenedAt);
  } catch (error) {
    logger.error('Manual check-in failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

// ====================================================================
// §34ح — MANUAL CHECK-OUT (front desk closes a session explicitly)
// ====================================================================
export const checkOutAttendance = async (req: Request, res: Response): Promise<void> => {
  const gym_id = req.staff?.gym_id;
  const staff_user_id = req.staff?.staff_user_id;
  const attendance_log_id = (req.body as { attendance_log_id?: string })?.attendance_log_id;

  if (!attendance_log_id) {
    res.status(400).json({ error: 'attendance_log_id is required.' });
    return;
  }

  try {
    const result = await query(
      `UPDATE attendance_logs
       SET check_out_time = NOW()
       WHERE id = $1 AND gym_id = $2 AND check_out_time IS NULL AND deleted_at IS NULL
       RETURNING id, check_in_time, check_out_time, member_id`,
      [attendance_log_id, gym_id]
    );

    if (result.rows.length === 0) {
      // Distinguish "no such row" from "already closed" so the message is honest.
      const exists = await query(
        `SELECT id, check_out_time FROM attendance_logs WHERE id = $1 AND gym_id = $2`,
        [attendance_log_id, gym_id]
      );
      if (exists.rows.length === 0) {
        res.status(404).json({ error: 'Attendance session not found.' });
        return;
      }
      res.status(400).json({ error: 'This session is already checked out.' });
      return;
    }

    const row = result.rows[0];
    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [gym_id, staff_user_id || null, `Check-out recorded for attendance ${row.id}`, null]
    );

    res.status(200).json({ data: row });
  } catch (error) {
    logger.error('Check-out failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

// ====================================================================
// PUBLIC QR PASS VERIFICATION — No staff JWT required
// Used by QR hardware at the entry gate
// ====================================================================
export const verifyPublicQrPass = async (req: Request, res: Response): Promise<void> => {
  const { qr_token } = req.body;

  if (!qr_token) {
    res.status(400).json({ error: 'QR token is required.' });
    return;
  }

  const decoded = decodeAndVerifyQr(qr_token);
  if (!decoded.ok) {
    // Public endpoint: keep responses generic (401) regardless of the
    // specific reason, so a scanner/attacker can't distinguish "expired"
    // from "bad signature" from "wrong tenant" by response content alone.
    res.status(401).json({ error: 'Invalid or expired QR pass.' });
    return;
  }

  // Public route has no authenticateAndIsolateTenant middleware to set this
  // (there's no staff JWT at all), so scope it explicitly from the QR's own
  // gym_id before running any query() calls that rely on RLS.
  setTenantGymId(decoded.payload.gym_id);

  try {
    await performCheckIn(decoded.payload.member_id, decoded.payload.gym_id, 'qr_code', undefined, res);
  } catch (error) {
    logger.error('Public QR pass verification failed', { error: (error as Error).message });
    res.status(401).json({ error: 'Invalid or expired QR pass.' });
  }
};
