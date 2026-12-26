/**
 * Demo gym — a realistic gym inside the production database so the product can
 * be shown on a phone without creating an account first.
 *
 * ensureDemoGym()        builds or rebuilds the demo gym: 64 members, their
 *                        plans, the payments behind them, 30 days of
 *                        attendance and a month of running costs, in Arabic.
 * refreshDemoGymIfDue()  rebuilds it when the data is stale. Called on boot
 *                        and every DEMO_GYM_RESET_HOURS, so whatever a
 *                        visitor did in the demo disappears on its own.
 * seedDemo()             the staging entry point (demo gym + first platform
 *                        super admin when none exists), kept for SEED_DEMO.
 *
 * The gym row, its branch and its staff users are created once and kept; a
 * reset only replaces the moving data. Every statement is filtered by the
 * demo gym's id, so a real gym is never in scope.
 */
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import pool, { getClient } from '../config/database';
import logger from '../config/logger';

export const DEMO_SUBDOMAIN = process.env.DEMO_GYM_SUBDOMAIN || 'demo';
export const DEMO_GYM_NAME = 'صالة النخبة — ديمو';
export const DEMO_OWNER_EMAIL = process.env.DEMO_GYM_EMAIL || 'demo-owner@gymcore.local';
export const DEMO_OWNER_PASSWORD = process.env.DEMO_GYM_PASSWORD || 'DemoGym@2026';
export const DEMO_OWNER_NAME = 'أحمد فتحي';
export const DEMO_RECEPTION_EMAIL = process.env.DEMO_GYM_RECEPTION_EMAIL || 'demo-reception@gymcore.local';
export const DEMO_RECEPTION_PASSWORD = process.env.DEMO_GYM_RECEPTION_PASSWORD || 'DemoReception@2026';
export const DEMO_RESET_HOURS = Number(process.env.DEMO_GYM_RESET_HOURS || 6);

export const demoEnabled = (): boolean => process.env.DEMO_GYM !== 'false';

type Client = import('pg').PoolClient;

/** Small deterministic PRNG so every reset produces the same believable gym. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MALE_NAMES = [
  'أحمد سيد', 'محمد عبد الله', 'محمود حسن', 'مصطفى كامل', 'كريم فؤاد', 'عمر خالد',
  'يوسف سامي', 'طارق عادل', 'حسام الدين', 'شريف منير', 'بلال رمضان', 'إسلام نبيل',
  'أيمن صابر', 'هشام لطفي', 'عمرو زكي', 'خالد منصور', 'سامح رشاد', 'وليد فتحي',
  'نادر عزت', 'رامي شوقي', 'زياد مجدي', 'عادل إبراهيم', 'سيد عبد الحميد', 'حازم طارق',
  'مروان ياسر', 'أنس علاء', 'باسم حمدي', 'تامر جمال', 'حاتم صلاح', 'رأفت سمير',
  'شادي نبيل', 'صفوت عادل', 'عصام الدين', 'فتحي محمود', 'قاسم أمين', 'لؤي حسن',
];

const FEMALE_NAMES = [
  'نور الهدى', 'سارة أحمد', 'مريم يوسف', 'هبة الله', 'دعاء سمير', 'رنا محمود',
  'آية عمرو', 'سلمى رضا', 'منة الله', 'إيمان فتحي', 'ياسمين صلاح', 'شيماء عادل',
  'نهاد كمال', 'أميرة سامي', 'بسنت خالد', 'جنة محمد', 'حبيبة طارق', 'رحمه سيد',
  'سندس مصطفى', 'فاطمة الزهراء', 'مي عبد الرحمن', 'ندى شريف', 'هدير رمضان', 'ولاء حسن',
  'أمنية رفعت', 'تسنيم علي', 'جواهر سعد', 'داليا فؤاد',
];

const OFFERS = [
  { title: 'شهر واحد', duration_days: 30, price: 350 },
  { title: '٣ شهور', duration_days: 90, price: 900 },
  { title: '٦ شهور', duration_days: 180, price: 1600 },
  { title: 'سنة كاملة', duration_days: 365, price: 2800 },
];

const EXPENSES: { description: string; amount: number; daysAgo: number }[] = [
  { description: 'إيجار الصالة — الشهر الحالي', amount: 12000, daysAgo: 26 },
  { description: 'فاتورة كهرباء', amount: 1840, daysAgo: 21 },
  { description: 'صيانة أجهزة الكارديو', amount: 950, daysAgo: 15 },
  { description: 'مرتبات فريق الاستقبال', amount: 9000, daysAgo: 10 },
  { description: 'مواد نظافة وتعقيم', amount: 620, daysAgo: 6 },
  { description: 'شراء دمبلز وأوزان إضافية', amount: 3400, daysAgo: 3 },
];

const MEMBER_COUNT = 64;

const iso = (d: Date): string => d.toISOString().slice(0, 10);
const daysAgo = (n: number): Date => {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - n);
  return d;
};

async function findDemoGymId(client: Client): Promise<string | null> {
  const r = await client.query('SELECT id FROM gyms WHERE subdomain = $1', [DEMO_SUBDOMAIN]);
  return r.rows.length ? (r.rows[0].id as string) : null;
}

/** Removes only the demo gym's moving data. Gym, branch and staff stay. */
async function clearDemoData(client: Client, gymId: string): Promise<void> {
  await client.query('DELETE FROM attendance_logs WHERE gym_id = $1', [gymId]);
  await client.query('DELETE FROM financial_transactions WHERE gym_id = $1', [gymId]);
  await client.query('DELETE FROM member_subscriptions WHERE gym_id = $1', [gymId]);
  await client.query('DELETE FROM members WHERE gym_id = $1', [gymId]);
  await client.query('DELETE FROM membership_offers WHERE gym_id = $1', [gymId]);
}

async function createDemoShell(client: Client): Promise<{ gymId: string; branchId: string; ownerId: string }> {
  const gymId = uuidv4();
  await client.query(
    `INSERT INTO gyms (id, name, subdomain, plan_tier, is_active)
     VALUES ($1, $2, $3, 'premium', true)`,
    [gymId, DEMO_GYM_NAME, DEMO_SUBDOMAIN],
  );
  // Put the demo on the large plan so every screen (member portal, classes,
  // products, training) is open — a demo with half its screens locked by the
  // plan guard would sell nothing.
  await client.query(
    `UPDATE gyms SET plan_id = (SELECT id FROM billing_plans WHERE name = 'Pro') WHERE id = $1`,
    [gymId],
  );

  const branchId = uuidv4();
  await client.query(
    `INSERT INTO branches (id, gym_id, name, code, is_active)
     VALUES ($1, $2, 'الفرع الرئيسي', $3, true)`,
    [branchId, gymId, `DEMO-${gymId.slice(0, 6).toUpperCase()}`],
  );

  const ownerHash = await bcrypt.hash(DEMO_OWNER_PASSWORD, 12);
  const ownerId = uuidv4();
  await client.query(
    `INSERT INTO staff_users (id, gym_id, email, password_hash, full_name, role, is_active)
     VALUES ($1, $2, $3, $4, $5, 'manager', true)`,
    [ownerId, gymId, DEMO_OWNER_EMAIL, ownerHash, DEMO_OWNER_NAME],
  );

  const receptionHash = await bcrypt.hash(DEMO_RECEPTION_PASSWORD, 12);
  await client.query(
    `INSERT INTO staff_users (id, gym_id, email, password_hash, full_name, role, is_active)
     VALUES ($1, $2, $3, $4, 'سارة عبد العزيز', 'receptionist', true)`,
    [uuidv4(), gymId, DEMO_RECEPTION_EMAIL, receptionHash],
  );

  return { gymId, branchId, ownerId };
}

async function fillDemoData(client: Client, gymId: string, branchId: string, ownerId: string): Promise<void> {
  const rand = rng(20261226);
  const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];

  // ── membership plans ────────────────────────────────────────────
  const offerIds: string[] = [];
  for (const offer of OFFERS) {
    const offerId = uuidv4();
    offerIds.push(offerId);
    await client.query(
      `INSERT INTO membership_offers (id, gym_id, title, duration_days, price, is_active)
       VALUES ($1, $2, $3, $4, $5, true)`,
      [offerId, gymId, offer.title, offer.duration_days, offer.price],
    );
  }

  // ── members + subscriptions + the payment behind each one ──────
  const activeMembers: { id: string; name: string }[] = [];

  for (let i = 0; i < MEMBER_COUNT; i++) {
    const female = rand() < 0.4;
    const fullName = female ? pick(FEMALE_NAMES) : pick(MALE_NAMES);
    const memberId = uuidv4();
    // Index-based so a reset can never collide with UNIQUE(gym_id, phone_number).
    const phone = `+2010${String(20000000 + i * 1379).slice(0, 8)}`;

    await client.query(
      `INSERT INTO members (id, gym_id, branch_id, full_name, phone_number, is_blacklisted)
       VALUES ($1, $2, $3, $4, $5, false)`,
      [memberId, gymId, branchId, fullName, phone],
    );

    const offerIndex = Math.floor(rand() * OFFERS.length);
    const offer = OFFERS[offerIndex];
    // 8 of the 64 are lapsed on purpose: a real gym always has a few.
    const lapsed = i % 8 === 0;
    const startedDaysAgo = lapsed
      ? offer.duration_days + 3 + Math.floor(rand() * 25)
      : Math.floor(rand() * Math.max(1, Math.floor(offer.duration_days * 0.7)));
    const start = daysAgo(startedDaysAgo);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + offer.duration_days);

    await client.query(
      `INSERT INTO member_subscriptions
         (id, gym_id, member_id, offer_id, price_paid, start_date, end_date, status, is_frozen)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false)`,
      [
        uuidv4(),
        gymId,
        memberId,
        offerIds[offerIndex],
        offer.price,
        iso(start),
        iso(end),
        lapsed ? 'expired' : 'active',
      ],
    );

    if (!lapsed) activeMembers.push({ id: memberId, name: fullName });

    // The money: one or two instalments on the day the plan started.
    const method = rand() < 0.55 ? 'cash' : rand() < 0.7 ? 'bank' : 'vodafone';
    if (rand() < 0.25 && offer.price > 900) {
      const half = Math.round(offer.price / 2);
      await client.query(
        `INSERT INTO financial_transactions
           (gym_id, type, amount, description, staff_user_id, member_id, payment_method, created_at)
         VALUES ($1, 'payment', $2, $3, $4, $5, $6, $7)`,
        [gymId, half, `دفعة أولى — اشتراك ${offer.title} — ${fullName}`, ownerId, memberId, method, start.toISOString()],
      );
      const second = new Date(start);
      second.setUTCDate(second.getUTCDate() + 14);
      await client.query(
        `INSERT INTO financial_transactions
           (gym_id, type, amount, description, staff_user_id, member_id, payment_method, created_at)
         VALUES ($1, 'payment', $2, $3, $4, $5, $6, $7)`,
        [gymId, offer.price - half, `دفعة ثانية — اشتراك ${offer.title} — ${fullName}`, ownerId, memberId, method, second.toISOString()],
      );
    } else {
      await client.query(
        `INSERT INTO financial_transactions
           (gym_id, type, amount, description, staff_user_id, member_id, payment_method, created_at)
         VALUES ($1, 'payment', $2, $3, $4, $5, $6, $7)`,
        [gymId, offer.price, `اشتراك ${offer.title} — ${fullName}`, ownerId, memberId, method, start.toISOString()],
      );
    }
  }

  // ── attendance for the last 30 days ────────────────────────────
  for (let d = 30; d >= 0; d--) {
    const day = daysAgo(d);
    // Friday (5) is the quiet day in an Egyptian gym.
    const isFriday = day.getUTCDay() === 5;
    const visits = isFriday ? 6 + Math.floor(rand() * 6) : 14 + Math.floor(rand() * 12);
    const used = new Set<string>();
    for (let v = 0; v < visits; v++) {
      const member = activeMembers[Math.floor(rand() * activeMembers.length)];
      if (!member || used.has(member.id)) continue;
      used.add(member.id);
      const checkIn = new Date(day);
      checkIn.setUTCHours(15 + Math.floor(rand() * 7), Math.floor(rand() * 60), 0, 0);
      await client.query(
        `INSERT INTO attendance_logs (id, gym_id, member_id, check_in_time, entry_method)
         VALUES ($1, $2, $3, $4, $5)`,
        [uuidv4(), gymId, member.id, checkIn.toISOString(), rand() < 0.72 ? 'qr_code' : 'manual_phone'],
      );
    }
  }

  // ── a month of running costs ───────────────────────────────────
  for (const expense of EXPENSES) {
    const at = daysAgo(expense.daysAgo);
    await client.query(
      `INSERT INTO financial_transactions
         (gym_id, type, amount, description, staff_user_id, payment_method, created_at)
       VALUES ($1, 'expense', $2, $3, $4, 'cash', $5)`,
      [gymId, expense.amount, expense.description, ownerId, at.toISOString()],
    );
  }
}

/** When this process last rebuilt the demo. In memory on purpose: a restarted
 *  instance (Render's free plan sleeps) rebuilds on boot, which is exactly the
 *  behaviour we want — the demo is fresh for whoever opens it next. */
let lastResetAt: number | null = null;

export async function demoResetIsDue(): Promise<boolean> {
  if (!lastResetAt) return true;
  return Date.now() - lastResetAt > DEMO_RESET_HOURS * 60 * 60 * 1000;
}

/**
 * Builds the demo gym if it is missing, and rebuilds its data.
 * Safe to call from a request: it is serialised by a Postgres advisory lock so
 * two visitors landing at once cannot seed twice.
 */
export async function ensureDemoGym(forceReset = false): Promise<{ gymId: string; ownerId: string; reset: boolean }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT pg_advisory_xact_lock(918273645)`);
    // Cross-tenant work: the demo gym is found by subdomain, and its id is
    // then set as the tenant for the rest of this transaction so the RLS
    // policies on the tenant tables see the right gym.
    await client.query(`SELECT set_config('app.gym_id', NULL, true)`);
    // Members' phones are encrypted by a trigger that reads this key; without
    // it the numbers land as NULL and every member shows a blank phone.
    const encKey = process.env.ENCRYPTION_KEY || '';
    if (encKey) {
      await client.query(`SELECT set_config('app.encryption_key', $1, true)`, [encKey]);
    }

    let gymId = await findDemoGymId(client);
    let branchId: string | null = null;
    let ownerId: string | null = null;

    if (!gymId) {
      const shell = await createDemoShell(client);
      gymId = shell.gymId;
      branchId = shell.branchId;
      ownerId = shell.ownerId;
    } else {
      const branch = await client.query(
        `SELECT id FROM branches WHERE gym_id = $1 ORDER BY created_at LIMIT 1`,
        [gymId],
      );
      branchId = branch.rows.length ? (branch.rows[0].id as string) : null;
      if (!branchId) {
        branchId = uuidv4();
        await client.query(
          `INSERT INTO branches (id, gym_id, name, code, is_active)
           VALUES ($1, $2, 'الفرع الرئيسي', $3, true)`,
          [branchId, gymId, `DEMO-${gymId.slice(0, 6).toUpperCase()}`],
        );
      }
      const owner = await client.query(
        `SELECT id FROM staff_users WHERE gym_id = $1 AND role = 'manager' ORDER BY created_at LIMIT 1`,
        [gymId],
      );
      if (owner.rows.length) {
        ownerId = owner.rows[0].id as string;
      } else {
        const hash = await bcrypt.hash(DEMO_OWNER_PASSWORD, 12);
        ownerId = uuidv4();
        await client.query(
          `INSERT INTO staff_users (id, gym_id, email, password_hash, full_name, role, is_active)
           VALUES ($1, $2, $3, $4, $5, 'manager', true)`,
          [ownerId, gymId, DEMO_OWNER_EMAIL, hash, DEMO_OWNER_NAME],
        );
      }
      // Keep the demo gym reachable even if someone deactivated it.
      await client.query(`UPDATE gyms SET is_active = true WHERE id = $1`, [gymId]);
    }

    await client.query(`SELECT set_config('app.gym_id', $1, true)`, [gymId]);
    await clearDemoData(client, gymId);
    await fillDemoData(client, gymId, branchId as string, ownerId as string);
    lastResetAt = Date.now();

    await client.query('COMMIT');
    logger.info('Demo gym ready', { gymId, reset: true });
    return { gymId, ownerId: ownerId as string, reset: true };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error('Demo gym build failed', { error: (error as Error).message });
    throw error;
  } finally {
    client.release();
  }
}

/** Startup / cron entry point: only rebuilds when the data is stale. */
export async function refreshDemoGymIfDue(): Promise<void> {
  if (!demoEnabled()) return;
  try {
    if (await demoResetIsDue()) {
      await ensureDemoGym(true);
      logger.info('Demo gym reset on schedule');
    }
  } catch (error) {
    logger.error('Scheduled demo reset failed', { error: (error as Error).message });
  }
}

/**
 * Staging bootstrap (SEED_DEMO=true): the demo gym plus the first platform
 * super admin when none exists yet. Safe to run on every boot.
 */
export async function seedDemo(): Promise<void> {
  await ensureDemoGym(true);

  const client = await getClient();
  try {
    const existing = await client.query('SELECT COUNT(*)::int AS count FROM platform_admins');
    if (Number(existing.rows[0]?.count ?? 0) > 0) {
      logger.info('Platform admin already exists — skipping bootstrap');
      return;
    }
    const email = process.env.DEMO_PLATFORM_EMAIL || 'admin@gymcore.com';
    const password = process.env.DEMO_PLATFORM_PASSWORD || 'Platform@2026';
    const hash = await bcrypt.hash(password, 12);
    await client.query(
      `INSERT INTO platform_admins (email, password_hash, full_name, role_type, is_active)
       VALUES ($1, $2, 'مدير المنصة', 'super_admin', true)`,
      [email, hash],
    );
    logger.info('Platform super admin created', { email });
  } finally {
    client.release();
  }
}

if (require.main === module) {
  ensureDemoGym(true)
    .then(() => process.exit(0))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
