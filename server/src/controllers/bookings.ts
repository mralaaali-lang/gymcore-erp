import { Request, Response } from 'express';
import { query, getClient } from '../config/database';
import logger from '../config/logger';
import { auditFromRequest } from '../services/audit';
import { verifyOwnerApprovalCode } from './gym';

export const bookFitnessClass = async (req: Request, res: Response): Promise<void> => {
  const { class_id } = req.body;
  const member_id = req.staff?.member_id;
  const gym_id = req.staff?.gym_id;

  if (!class_id) {
    res.status(400).json({ error: 'Class ID is required.' });
    return;
  }

  if (!member_id) {
    res.status(401).json({ error: 'Member authentication required.' });
    return;
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const subCheck = await client.query(
      `SELECT id FROM member_subscriptions
       WHERE member_id = $1 AND gym_id = $2 AND status = 'active' AND end_date >= CURRENT_DATE
       LIMIT 1`,
      [member_id, gym_id]
    );

    if (subCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(403).json({ error: 'Active subscription required to book a class.' });
      return;
    }

    const classCheck = await client.query(
      `SELECT capacity, title, start_time, is_cancelled,
              (SELECT COUNT(*) FROM class_bookings WHERE class_id = $1 AND status = 'confirmed')::int as booked_count
       FROM fitness_classes
       WHERE id = $1 AND gym_id = $2 AND is_cancelled = false
       FOR UPDATE`,
      [class_id, gym_id]
    );

    if (classCheck.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Class not found or has been cancelled.' });
      return;
    }

    const { capacity, booked_count, title, start_time } = classCheck.rows[0];

    if (new Date(start_time) < new Date()) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Cannot book a class that has already started.' });
      return;
    }

    if (parseInt(booked_count) >= capacity) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Class booking is full. Maximum capacity reached.' });
      return;
    }

    await client.query(
      `INSERT INTO class_bookings (gym_id, class_id, member_id) VALUES ($1, $2, $3)`,
      [gym_id, class_id, member_id]
    );

    await client.query('COMMIT');

    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [gym_id, null, `Member booked class "${title}" (${class_id})`, req.ip]
    );

    res.status(201).json({ success: true, message: 'Class successfully booked via mobile app.' });
  } catch (error: unknown) {
    await client.query('ROLLBACK');
    const pgError = error as { code?: string; message: string };
    if (pgError.code === '23505') {
      res.status(400).json({ error: 'You already have a confirmed booking for this class.' });
    } else {
      logger.error('Class booking failed', { requestId: (req as any).requestId, error: pgError.message });
      res.status(500).json({ error: 'Internal system failure.' });
    }
  } finally {
    client.release();
  }
};

export const cancelClassBooking = async (req: Request, res: Response): Promise<void> => {
  const { booking_id } = req.params;
  const member_id = req.staff?.member_id;
  const gym_id = req.staff?.gym_id;

  try {
    const result = await query(
      `UPDATE class_bookings SET status = 'cancelled'
       WHERE id = $1 AND member_id = $2 AND gym_id = $3 AND status = 'confirmed'
       RETURNING id, status`,
      [booking_id, member_id, gym_id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Booking not found or already cancelled.' });
      return;
    }

    res.status(200).json({ success: true, message: 'Booking cancelled successfully.' });
  } catch (error) {
    logger.error('Cancel booking failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

export const getMyBookings = async (req: Request, res: Response): Promise<void> => {
  const member_id = req.staff?.member_id;
  const gym_id = req.staff?.gym_id;

  try {
    const result = await query(
      `SELECT cb.id, cb.status, cb.booked_at,
              fc.title, fc.start_time, fc.end_time, fc.capacity,
              su.full_name as coach_name
       FROM class_bookings cb
       JOIN fitness_classes fc ON cb.class_id = fc.id
       JOIN staff_users su ON fc.coach_id = su.id
       WHERE cb.member_id = $1 AND cb.gym_id = $2 AND fc.start_time >= CURRENT_TIMESTAMP
       ORDER BY fc.start_time ASC`,
      [member_id, gym_id]
    );

    res.status(200).json({ data: result.rows });
  } catch (error) {
    logger.error('Failed to fetch member bookings', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

/**
 * العضو بيطلب تجميد — مش بيجمّد.
 *
 * قرار علاء (13 ديسمبر): التجميد محتاج موافقة الصالة. فالمسار ده بيسجّل طلب
 * (subscription_freeze_requests) وبيرجّعه للعضو بحالة pending؛ التنفيذ الفعلي
 * في approveFreezeRequest اللي بيتنادى من شاشة الصالة.
 */
export const requestSubscriptionFreeze = async (req: Request, res: Response): Promise<void> => {
  const { subscription_id, freeze_days, note } = req.body as { subscription_id?: string; freeze_days?: number; note?: string };
  const member_id = req.staff?.member_id;
  const gym_id = req.staff?.gym_id;

  if (!subscription_id || !freeze_days || Number(freeze_days) <= 0) {
    res.status(400).json({ error: 'اختار الاشتراك وعدد أيام التجميد الأول.' });
    return;
  }

  // سياسة الصالة: حد أقصى للأيام
  let freezeMax = 30;
  try {
    const s = await query(
      `SELECT setting_value FROM gym_settings WHERE gym_id = $1 AND setting_key = 'member_freeze_days_max'`,
      [gym_id]
    );
    const v = parseInt(String(s.rows[0]?.setting_value ?? ''), 10);
    if (Number.isFinite(v) && v >= 0) freezeMax = Math.min(v, 365);
  } catch { /* default stands */ }
  if (Number(freeze_days) > freezeMax) {
    res.status(400).json({ error: `عدد الأيام أكبر من حد الصالة (${freezeMax} يوم) — قلّل العدد.` });
    return;
  }

  try {
    const sub = await query(
      `SELECT id, status, is_frozen, end_date FROM member_subscriptions
        WHERE id = $1 AND member_id = $2 AND gym_id = $3 AND end_date >= CURRENT_DATE`,
      [subscription_id, member_id, gym_id]
    );
    if (sub.rows.length === 0) {
      res.status(404).json({ error: 'مفيش اشتراك نشط على حسابك — كلّم الاستقبال.' });
      return;
    }
    if (sub.rows[0].status !== 'active' || sub.rows[0].is_frozen) {
      res.status(400).json({ error: sub.rows[0].is_frozen ? 'الاشتراك مجمّد بالفعل.' : 'الاشتراك مش نشط — ماينفعش يتجمّد.' });
      return;
    }

    const existing = await query(
      `SELECT id FROM subscription_freeze_requests WHERE subscription_id = $1 AND status = 'pending'`,
      [subscription_id]
    );
    if (existing.rows.length > 0) {
      res.status(409).json({ error: 'فيه طلب تجميد مستني موافقة الصالة بالفعل على الاشتراك ده.' });
      return;
    }

    const created = await query(
      `INSERT INTO subscription_freeze_requests (gym_id, member_id, subscription_id, requested_days, member_note)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, status, requested_days, created_at`,
      [gym_id, member_id, subscription_id, Number(freeze_days), note ? String(note).slice(0, 500) : null]
    );

    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, NULL, $2, $3)`,
      [gym_id, `Freeze request from member ${member_id}: ${freeze_days} days`, req.ip]
    );

    res.status(201).json({
      success: true,
      message: 'طلب التجميد اتبعت للصالة — التجميد مابيبدأش غير بعد الموافقة.',
      data: created.rows[0],
    });
  } catch (error) {
    logger.error('Freeze request failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal system error.' });
  }
};

/** حالة آخر طلب للعضو الحالي — الشاشة بتعرضها بدل ما تفضل فاضية. */
export const getMyFreezeRequest = async (req: Request, res: Response): Promise<void> => {
  const member_id = req.staff?.member_id;
  const gym_id = req.staff?.gym_id;
  try {
    const r = await query(
      `SELECT id, subscription_id, requested_days, status, decision_note, decided_at, created_at
         FROM subscription_freeze_requests
        WHERE member_id = $1 AND gym_id = $2
        ORDER BY created_at DESC LIMIT 1`,
      [member_id, gym_id]
    );
    res.status(200).json({ data: r.rows[0] ?? null });
  } catch (error) {
    logger.error('Freeze request lookup failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

/** قائمة طلبات التجميد للصالة (المعلّقة أولًا). */
export const listFreezeRequests = async (req: Request, res: Response): Promise<void> => {
  const gym_id = req.staff?.gym_id;
  const status = String(req.query.status ?? 'pending');
  try {
    const r = await query(
      `SELECT r.id, r.requested_days, r.status, r.member_note, r.created_at, r.decided_at, r.decision_note,
              m.full_name AS member_name, decrypt_sensitive(m.phone_encrypted) AS member_phone,
              s.end_date AS subscription_end
         FROM subscription_freeze_requests r
         JOIN members m ON m.id = r.member_id
         JOIN member_subscriptions s ON s.id = r.subscription_id
        WHERE r.gym_id = $1 AND ($2 = 'all' OR r.status = $2)
        ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.created_at DESC
        LIMIT 100`,
      [gym_id, status]
    );
    res.status(200).json({ data: r.rows, count: r.rows.length });
  } catch (error) {
    logger.error('List freeze requests failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal server error.' });
  }
};

/** الموافقة = تنفيذ التجميد فعليًا (نفس منطق التمديد) + تسجيل القرار. */
export const approveFreezeRequest = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const gym_id = req.staff?.gym_id;
  const staff_user_id = req.staff?.staff_user_id;
  const approvalCode = (req.body as { approval_code?: string })?.approval_code;
  try {
    // Freezing a plan moves money in effect (it extends the contract for free),
    // so it takes the owner's code when anyone else approves it.
    if (req.staff?.role !== 'manager') {
      const check = await verifyOwnerApprovalCode(gym_id as string, approvalCode);
      if (check !== 'not_set' && check !== 'ok') {
        res.status(403).json({
          code: 'OWNER_APPROVAL_REQUIRED',
          error: check === 'missing' ? 'تجميد الاشتراك محتاج كود موافقة المالك.' : 'كود موافقة المالك غلط.',
        });
        return;
      }
    }
    const reqRow = await query(
      `SELECT r.id, r.subscription_id, r.requested_days, r.status, r.member_id
         FROM subscription_freeze_requests r
        WHERE r.id = $1 AND r.gym_id = $2`,
      [id, gym_id]
    );
    if (reqRow.rows.length === 0) { res.status(404).json({ error: 'الطلب مش موجود.' }); return; }
    const row = reqRow.rows[0];
    if (row.status !== 'pending') { res.status(400).json({ error: 'الطلب ده اتحسم قبل كده.' }); return; }

    let freezeExtends = true;
    try {
      const s = await query(
        `SELECT setting_value FROM gym_settings WHERE gym_id = $1 AND setting_key = 'freeze_extend_end'`,
        [gym_id]
      );
      if (s.rows[0]) freezeExtends = String(s.rows[0].setting_value) !== 'false';
    } catch { /* default stands */ }

    const start = new Date();
    const end = new Date();
    end.setDate(start.getDate() + Number(row.requested_days));
    const startIso = start.toISOString().split('T')[0];
    const endIso = end.toISOString().split('T')[0];

    const frozen = await query(
      `UPDATE member_subscriptions
          SET status = 'frozen', is_frozen = true, freeze_start_date = $1, freeze_end_date = $2
              ${freezeExtends ? `, end_date = end_date + ($3::integer * INTERVAL '1 day')` : ''}
        WHERE id = $4 AND gym_id = $5 AND status = 'active' AND is_frozen = false
        RETURNING id, status, end_date, freeze_end_date`,
      freezeExtends
        ? [startIso, endIso, Number(row.requested_days), row.subscription_id, gym_id]
        : [startIso, endIso, row.subscription_id, gym_id]
    );
    if (frozen.rows.length === 0) {
      res.status(400).json({ error: 'الاشتراك مش نشط أو مجمّد بالفعل — ماتنفّذش التجميد.' });
      return;
    }

    await query(
      `UPDATE subscription_freeze_requests
          SET status = 'approved', decided_by = $1, decided_at = now(), updated_at = now()
        WHERE id = $2`,
      [staff_user_id ?? null, id]
    );
    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [gym_id, staff_user_id ?? null, `Approved freeze request ${id} for member ${row.member_id}: ${row.requested_days} days`, req.ip]
    );
    await auditFromRequest(req, 'الموافقة على تجميد اشتراك', {
      permission: 'subscriptions.cancel',
      details: { request_id: id, member_id: row.member_id, days: row.requested_days },
    });

    res.status(200).json({ success: true, data: frozen.rows[0] });
  } catch (error) {
    logger.error('Approve freeze failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal system error.' });
  }
};

/** الرفض = الطلب بيقفل بسبب، والاشتراك مابيتغيّرش. */
export const rejectFreezeRequest = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { note } = req.body as { note?: string };
  const gym_id = req.staff?.gym_id;
  const staff_user_id = req.staff?.staff_user_id;
  try {
    const r = await query(
      `UPDATE subscription_freeze_requests
          SET status = 'rejected', decided_by = $1, decided_at = now(),
              decision_note = $2, updated_at = now()
        WHERE id = $3 AND gym_id = $4 AND status = 'pending'
        RETURNING id, member_id, requested_days`,
      [staff_user_id ?? null, note ? String(note).slice(0, 500) : null, id, gym_id]
    );
    if (r.rows.length === 0) { res.status(404).json({ error: 'الطلب مش موجود أو اتحسم قبل كده.' }); return; }
    await query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description, ip_address)
       VALUES ($1, $2, $3, $4)`,
      [gym_id, staff_user_id ?? null, `Rejected freeze request ${id} for member ${r.rows[0].member_id}`, req.ip]
    );
    await auditFromRequest(req, 'رفض تجميد اشتراك', {
      permission: 'subscriptions.cancel',
      details: { request_id: id, member_id: r.rows[0].member_id, note: note ?? null },
    });
    res.status(200).json({ success: true, data: r.rows[0] });
  } catch (error) {
    logger.error('Reject freeze failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal system error.' });
  }
};
export const toggleMobileSubscriptionFreeze = async (req: Request, res: Response): Promise<void> => {
  const { subscription_id, freeze_days } = req.body;
  const member_id = req.staff?.member_id;
  const gym_id = req.staff?.gym_id;

  if (!subscription_id || !freeze_days || freeze_days <= 0) {
    res.status(400).json({ error: 'اختار الاشتراك وعدد أيام التجميد الأول.' });
    return;
  }

  // سياسة التجميد من الإعدادات: حد أقصى + هل يمدد تاريخ الانتهاء
  let freezeMax = 30;
  let freezeExtends = true;
  try {
    const s = await query(
      `SELECT setting_key, setting_value FROM gym_settings
       WHERE gym_id = $1 AND setting_key IN ('member_freeze_days_max', 'freeze_extend_end')`,
      [gym_id]
    );
    for (const row of s.rows) {
      if (row.setting_key === 'member_freeze_days_max') {
        const v = parseInt(String(row.setting_value), 10);
        if (Number.isFinite(v) && v >= 0) freezeMax = Math.min(v, 365);
      }
      if (row.setting_key === 'freeze_extend_end') freezeExtends = String(row.setting_value) !== 'false';
    }
  } catch { /* defaults stand */ }
  if (freeze_days > freezeMax) {
    res.status(400).json({ error: `عدد الأيام أكبر من حد الصالة (${freezeMax} يوم) — قلّل العدد.` });
    return;
  }

  try {
    const subResult = await query(
      `SELECT id, status, end_date, is_frozen
       FROM member_subscriptions
       WHERE id = $1 AND member_id = $2 AND gym_id = $3 AND end_date >= CURRENT_DATE`,
      [subscription_id, member_id, gym_id]
    );

    if (subResult.rows.length === 0) {
      res.status(404).json({ error: 'مفيش اشتراك نشط على حسابك — كلّم الاستقبال.' });
      return;
    }

    const subscription = subResult.rows[0];

    if (subscription.status !== 'active') {
      res.status(400).json({ error: 'الاشتراك مش نشط — ماينفعش يتجمّد.' });
      return;
    }

    if (subscription.is_frozen) {
      res.status(400).json({ error: 'الاشتراك مجمّد بالفعل.' });
      return;
    }

    const freeze_start_date = new Date();
    const freeze_end_date = new Date();
    freeze_end_date.setDate(freeze_start_date.getDate() + parseInt(freeze_days));

    const result = await query(
      `UPDATE member_subscriptions
       SET status = 'frozen', is_frozen = true, freeze_start_date = $1, freeze_end_date = $2
           ${freezeExtends ? `, end_date = end_date + ($3::integer * INTERVAL '1 day')` : ''}
       WHERE id = $4 RETURNING id, status, end_date`,
      freezeExtends
        ? [freeze_start_date.toISOString().split('T')[0], freeze_end_date.toISOString().split('T')[0], freeze_days, subscription_id]
        : [freeze_start_date.toISOString().split('T')[0], freeze_end_date.toISOString().split('T')[0], subscription_id]
    );

    res.status(200).json({
      success: true,
      message: 'Subscription successfully frozen and extended.',
      updated_profile: result.rows[0],
    });
  } catch (error) {
    logger.error('Subscription freeze failed', { requestId: (req as any).requestId, error: (error as Error).message });
    res.status(500).json({ error: 'Internal system error.' });
  }
};
