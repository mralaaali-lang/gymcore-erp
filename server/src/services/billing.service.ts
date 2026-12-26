/**
 * billing.service.ts — Billing engine for GymCore ERP
 * Handles invoice creation, calculation, tax, payment linking, and reports.
 */

import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/database';
import logger from '../config/logger';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export interface InvoiceCreateInput {
  gym_id: string;
  tenant_id?: string;
  billing_period_start: string;
  billing_period_end: string;
  plan_id?: string;
  plan_name?: string;
  base_amount: number;
  tax_rate?: number;
  tax_amount?: number;
  discount_amount?: number;
  coupon_id?: string;
  currency?: string;
  due_date: string;
  notes?: string;
  created_by?: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  gym_id: string;
  tenant_id: string | null;
  billing_period_start: string;
  billing_period_end: string;
  plan_id: string | null;
  plan_name: string | null;
  base_amount: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  currency: string;
  status: string;
  due_date: string;
  paid_at: string | null;
  paid_amount: number;
  payment_method: string | null;
  payment_reference: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  total_revenue: number;
  pending_invoices: number;
  overdue_invoices: number;
  paid_invoices: number;
  month_over_month_growth: number;
  collection_rate: number;
}

/**
 * Generate a unique invoice number with gym prefix
 */
function generateInvoiceNumber(gym_id: string): string {
  const prefix = gym_id.slice(0, 8).toUpperCase();
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `INV-${prefix}-${timestamp}-${random}`;
}

/**
 * Create a new invoice
 */
export async function createInvoice(input: InvoiceCreateInput): Promise<Invoice> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const invoiceNumber = generateInvoiceNumber(input.gym_id);
    const taxAmount = input.tax_amount ?? Math.round(input.base_amount * (input.tax_rate ?? 0) * 100) / 100;
    const discountAmount = input.discount_amount ?? 0;
    const totalAmount = Math.round((input.base_amount + taxAmount - discountAmount) * 100) / 100;

    const result = await client.query(
      `INSERT INTO billing_invoices (
        id, invoice_number, gym_id, tenant_id, billing_period_start, billing_period_end,
        plan_id, plan_name, base_amount, tax_amount, discount_amount, total_amount,
        currency, status, due_date, notes, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      RETURNING *`,
      [
        uuidv4(), invoiceNumber, input.gym_id, input.tenant_id ?? null,
        input.billing_period_start, input.billing_period_end,
        input.plan_id ?? null, input.plan_name ?? null,
        input.base_amount, taxAmount, discountAmount, totalAmount,
        input.currency ?? 'EGP', 'pending', input.due_date,
        input.notes ?? null, input.created_by ?? null,
      ]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Get invoice by ID
 */
export async function getInvoiceById(invoiceId: string): Promise<Invoice | null> {
  const result = await pool.query(
    'SELECT * FROM billing_invoices WHERE id = $1',
    [invoiceId]
  );
  return result.rows[0] ?? null;
}

/**
 * Get invoices for a gym with optional filters
 */
export async function getInvoices(filters: {
  gym_id?: string;
  status?: string;
  from_date?: string;
  to_date?: string;
  page?: number;
  limit?: number;
}): Promise<{ invoices: Invoice[]; total: number; page: number; limit: number }> {
  const { gym_id, status, from_date, to_date, page = 1, limit = 20 } = filters;
  const offset = (page - 1) * limit;

  let query = 'SELECT * FROM billing_invoices WHERE 1=1';
  const params: unknown[] = [];
  let paramIndex = 1;

  if (gym_id) {
    query += ` AND gym_id = $${paramIndex++}`;
    params.push(gym_id);
  }
  if (status) {
    query += ` AND status = $${paramIndex++}`;
    params.push(status);
  }
  if (from_date) {
    query += ` AND billing_period_start >= $${paramIndex++}`;
    params.push(from_date);
  }
  if (to_date) {
    query += ` AND billing_period_end <= $${paramIndex++}`;
    params.push(to_date);
  }

  query += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
  params.push(limit, offset);

  const result = await pool.query(query, params);

  const countResult = await pool.query(
    `SELECT COUNT(*) as total FROM billing_invoices WHERE 1=1` +
    [gym_id, status, from_date, to_date].reduce((sql, val, i) => {
      if (val) {
        const field = ['gym_id', 'status', 'billing_period_start', 'billing_period_end'][i];
        const op = field === 'billing_period_start' ? '>=' : field === 'billing_period_end' ? '<=' : '=';
        return sql + ` AND ${field} ${op} $${i + 1}`;
      }
      return sql;
    }, '')
  , gym_id ? [gym_id] : []);

  // Simpler count query
  let countQuery = 'SELECT COUNT(*) as total FROM billing_invoices WHERE 1=1';
  const countParams: unknown[] = [];
  let countIdx = 1;
  if (gym_id) { countQuery += ` AND gym_id = $${countIdx++}`; countParams.push(gym_id); }
  if (status) { countQuery += ` AND status = $${countIdx++}`; countParams.push(status); }
  if (from_date) { countQuery += ` AND billing_period_start >= $${countIdx++}`; countParams.push(from_date); }
  if (to_date) { countQuery += ` AND billing_period_end <= $${countIdx++}`; countParams.push(to_date); }
  const countResult2 = await pool.query(countQuery, countParams);

  return {
    invoices: result.rows,
    total: parseInt(countResult2.rows[0].total, 10),
    page,
    limit,
  };
}

/**
 * Update invoice status
 */
export async function updateInvoiceStatus(
  invoiceId: string,
  status: string,
  paidAmount?: number,
  paymentMethod?: string,
  paymentReference?: string
): Promise<Invoice | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const setParts: string[] = ['updated_at = CURRENT_TIMESTAMP'];
    const params: unknown[] = [];
    let paramIndex = 1;

    setParts.push(`status = $${paramIndex++}`);
    params.push(status);

    if (paidAmount !== undefined) {
      setParts.push(`paid_amount = $${paramIndex++}`);
      params.push(paidAmount);
      setParts.push(`paid_at = CURRENT_TIMESTAMP`);
    }
    if (paymentMethod) {
      setParts.push(`payment_method = $${paramIndex++}`);
      params.push(paymentMethod);
    }
    if (paymentReference) {
      setParts.push(`payment_reference = $${paramIndex++}`);
      params.push(paymentReference);
    }

    const query = `UPDATE billing_invoices SET ${setParts.join(', ')} WHERE id = $${paramIndex++} RETURNING *`;
    params.push(invoiceId);

    const result = await client.query(query, params);
    await client.query('COMMIT');
    return result.rows[0] ?? null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Get dashboard statistics
 */
export async function getDashboardStats(gym_id?: string): Promise<DashboardStats> {
  let baseQuery = 'SELECT * FROM billing_invoices WHERE 1=1';
  const params: unknown[] = [];
  let paramIndex = 1;

  if (gym_id) {
    baseQuery += ` AND gym_id = $${paramIndex++}`;
    params.push(gym_id);
  }

  const result = await pool.query(baseQuery, params);
  const invoices = result.rows;

  const totalRevenue = invoices
    .filter((inv: Invoice) => inv.status === 'paid' || inv.status === 'partial')
    .reduce((sum: number, inv: Invoice) => sum + (inv.paid_amount || 0), 0);

  const pendingInvoices = invoices.filter((inv: Invoice) => inv.status === 'pending').length;
  const overdueInvoices = invoices.filter((inv: Invoice) => inv.status === 'overdue').length;
  const paidInvoices = invoices.filter((inv: Invoice) => inv.status === 'paid').length;

  // Collection rate
  const totalInvoiced = invoices.reduce((sum: number, inv: Invoice) => sum + inv.total_amount, 0);
  const collectionRate = totalInvoiced > 0 ? Math.round((totalRevenue / totalInvoiced) * 10000) / 100 : 0;

  return {
    total_revenue: totalRevenue,
    pending_invoices: pendingInvoices,
    overdue_invoices: overdueInvoices,
    paid_invoices: paidInvoices,
    month_over_month_growth: 0, // TODO: implement month-over-month comparison
    collection_rate: collectionRate,
  };
}

/**
 * The plan catalogue, applied at boot (idempotent).
 *
 * Product decision 2026-12-26 (the owner): two plans, sold by the limits they
 * carry rather than by name.
 *   صالة صغيرة — 5,500 EGP/year or 1,900 EGP for 3 months
 *                 200 members, 1 branch, 3 staff (owner + 2 trainers),
 *                 member portal NOT included.
 *   صالة كبيرة — 9,000 EGP/year or 3,200 EGP for 3 months
 *                 unlimited members, 3 branches, 10 staff, member portal on,
 *                 and the room to agree a custom deal on top.
 * The internal names stay 'Starter'/'Pro': the gyms.plan_tier trigger maps
 * tiers by name, so renaming the rows would break every insert into gyms.
 * What the customer reads is name_ar, which is what the screens show.
 *
 * price_monthly carries the 3-month instalment (1,900 / 3 and 3,200 / 3) so a
 * quarterly term totals the price the owner quoted; price_yearly is the yearly
 * price. Anything else in the catalogue is switched off, and every gym that was
 * on a retired plan moves to the large one so nobody silently loses branches or
 * members they were already paying for.
 */
export async function ensurePlanCatalog(): Promise<void> {
  // features is read by gym_effective_features() as {"modules": {...flags}} —
  // an array here yields an empty feature list and every gated screen 403s.
  const plans = [
    {
      name: 'Starter',
      name_ar: 'صالة صغيرة',
      monthly: 633.33,
      yearly: 5500,
      max_staff: 3,
      max_members: 200,
      max_gyms: 1,
      modules: {
        dashboard: true, members: true, subscriptions: true, attendance: true,
        daily_reports: true, class_booking: true, products: true, inventory: false,
        training: false, member_portal: false, multi_branch: false,
      },
    },
    {
      name: 'Pro',
      name_ar: 'صالة كبيرة',
      monthly: 1066.67,
      yearly: 9000,
      max_staff: 10,
      max_members: -1,
      max_gyms: 3,
      modules: {
        dashboard: true, members: true, subscriptions: true, attendance: true,
        daily_reports: true, class_booking: true, products: true, inventory: true,
        training: true, member_portal: true, multi_branch: true,
      },
    },
  ];

  for (const plan of plans) {
    await query(
      `INSERT INTO billing_plans (name, name_ar, price_monthly, price_yearly, max_staff, max_members, max_gyms, features, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, true)
       ON CONFLICT (name) DO UPDATE SET
         name_ar = EXCLUDED.name_ar,
         price_monthly = EXCLUDED.price_monthly,
         price_yearly = EXCLUDED.price_yearly,
         max_staff = EXCLUDED.max_staff,
         max_members = EXCLUDED.max_members,
         max_gyms = EXCLUDED.max_gyms,
         features = EXCLUDED.features,
         is_active = true`,
      [
        plan.name, plan.name_ar, plan.monthly, plan.yearly,
        plan.max_staff, plan.max_members, plan.max_gyms, JSON.stringify({ modules: plan.modules }),
      ],
    );
  }

  // Only these two are sellable; the rest stay as rows so old references keep
  // resolving, but no screen offers them.
  await query(`UPDATE billing_plans SET is_active = false WHERE name NOT IN ('Starter','Pro')`);

  // Nobody loses what they already pay for: everyone else moves to the large plan.
  await query(
    `UPDATE gyms g
        SET plan_id = (SELECT id FROM billing_plans WHERE name = 'Pro')
      WHERE g.plan_id IS NULL
         OR g.plan_id IN (SELECT id FROM billing_plans WHERE name NOT IN ('Starter','Pro'))`,
  );

  // Contracts can be signed for three months as well as monthly/yearly.
  for (const table of ['platform_contracts', 'billing_contracts']) {
    await query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = '${table}') THEN
          EXECUTE 'ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${table}_cycle_check';
          BEGIN
            EXECUTE 'ALTER TABLE ${table} ADD CONSTRAINT ${table}_cycle_check CHECK (cycle IN (''monthly'',''quarterly'',''yearly''))';
          EXCEPTION WHEN duplicate_object THEN NULL;
          END;
        END IF;
      END $$;
    `).catch((error: Error) =>
      logger.warn(`cycle constraint update skipped for ${table}`, { error: error.message }),
    );
  }

  // 'readonly' is the state a gym lands in when the grace period runs out: it
  // keeps reading everything and stops writing. Widen the check constraint once.
  await query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM pg_constraint
         WHERE conrelid = 'gyms'::regclass AND conname = 'chk_subscription_status'
      ) THEN
        ALTER TABLE gyms DROP CONSTRAINT chk_subscription_status;
      END IF;
      ALTER TABLE gyms ADD CONSTRAINT chk_subscription_status
        CHECK (subscription_status IN ('active','suspended','expired','trial','readonly'));
    END $$;
  `);
}
