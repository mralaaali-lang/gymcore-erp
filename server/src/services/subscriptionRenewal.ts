/**
 * subscriptionRenewal.ts — الفاتورة المدفوعة بتمدّد الاشتراك.
 *
 * قبل كده: الفاتورة كانت بتتقفل «مدفوعة» والاشتراك واقف مكانه، فالصالة اللي
 * دفعت سنة بتتقفل في تاريخها القديم. القاعدة هنا: أي فاتورة اشتراك بتتحصّل
 * بتقدّم تاريخ تجديد العقد وتاريخ انتهاء اشتراك الصالة دورة كاملة
 * (شهر أو سنة حسب دورة العقد)، محسوبة من الأبعد بين النهارده وتاريخ التجديد
 * الحالي — عشان التحصيل المتأخر مايخصمش مدة مدفوعة.
 */
import { PoolClient } from 'pg';
import logger from '../config/logger';

export interface RenewalResult {
  extended: boolean;
  contractId?: string;
  gymId?: string;
  previousRenewal?: string | null;
  newRenewal?: string;
  reason?: string;
}

/**
 * توحيد التاريخ لـYYYY-MM-DD. عمود `date` بيرجع Date object من الـdriver،
 * و`String(date).slice(0,10)` بيطلع "Wed Jan 13" → new Date(...) بترمي
 * «Invalid time value» وتفشل الفاتورة كلها.
 */
function toIsoDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const raw = String(value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function addCycle(dateIso: string, cycle: string): string {
  const d = new Date(`${toIsoDate(dateIso)}T00:00:00Z`);
  if (cycle === 'yearly') d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * يمدّد اشتراك الصالة بعد تحصيل فاتورة. بيتنادى داخل نفس الـtransaction
 * اللي بتتقفل فيه الفاتورة، فإما الاتنين ينجحوا أو مفيش حاجة تتغيّر.
 */
export async function extendSubscriptionForPaidInvoice(
  client: PoolClient,
  invoiceId: string
): Promise<RenewalResult> {
  const inv = await client.query(
    `SELECT id, gym_id, contract_id, invoice_number FROM billing_invoices WHERE id = $1`,
    [invoiceId]
  );
  if (!inv.rows.length) return { extended: false, reason: 'invoice_not_found' };
  const invoice = inv.rows[0];

  // العقد: المربوط بالفاتورة، وإلا العقد الساري للصالة (فاتورة يدوية مثلاً).
  const contract = await client.query(
    `SELECT id, gym_id, cycle, renewal_date, status
       FROM platform_contracts
      WHERE (id = $1) OR (gym_id = $2 AND status = 'active')
      ORDER BY (id = $1) DESC
      LIMIT 1`,
    [invoice.contract_id, invoice.gym_id]
  );
  if (!contract.rows.length) return { extended: false, reason: 'no_active_contract' };
  const c = contract.rows[0];
  if (c.status !== 'active') return { extended: false, reason: 'contract_not_active' };

  const today = new Date().toISOString().slice(0, 10);
  const current = c.renewal_date ? toIsoDate(c.renewal_date) : null;
  const base = current && current > today ? current : today;
  const next = addCycle(base, c.cycle);

  await client.query(`UPDATE platform_contracts SET renewal_date = $2, updated_at = now() WHERE id = $1`, [c.id, next]);
  await client.query(
    // مفيش عمود updated_at على gyms — كتابته كانت بتفشل العملية كلها.
    `UPDATE gyms
        SET subscription_expires_at = $2::date,
            subscription_status = 'active'
      WHERE id = $1`,
    [c.gym_id, next]
  );

  logger.info('Subscription extended by paid invoice', {
    invoice: invoice.invoice_number, gym: c.gym_id, previous: current, next,
  });
  return { extended: true, contractId: c.id, gymId: c.gym_id, previousRenewal: current, newRenewal: next };
}
