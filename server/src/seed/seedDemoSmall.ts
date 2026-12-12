/**
 * Small demo seed: ONE gym + manager/owner + 20 members with subscriptions,
 * plus the first platform super admin (only when none exists).
 *
 * Used by the staging deployment through SEED_DEMO=true at startup, and
 * runnable by hand:
 *   DATABASE_URL=... npx ts-node src/seed/seedDemoSmall.ts
 *
 * Idempotent: refuses to duplicate the demo gym or the platform admin.
 */
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { getClient } from '../config/database';
import logger from '../config/logger';

const GYM_NAME = 'صالة النخبة';
const SUBDOMAIN = 'elite-gym';
const OWNER_EMAIL = 'owner@gym1.com';
const OWNER_PASSWORD = 'Owner@123';
const MANAGER_EMAIL = 'manager@gym1.com';
const MANAGER_PASSWORD = 'Manager@123';
const MEMBER_COUNT = 20;

const PLATFORM_EMAIL = process.env.DEMO_PLATFORM_EMAIL || 'admin@gymcore.com';
const PLATFORM_PASSWORD = process.env.DEMO_PLATFORM_PASSWORD || 'Platform@2026';
const PLATFORM_NAME = process.env.DEMO_PLATFORM_NAME || 'مدير المنصة';

const OFFERS = [
  { title: 'شهر واحد', duration_days: 30, price: 350 },
  { title: '3 أشهر', duration_days: 90, price: 900 },
  { title: '6 أشهر', duration_days: 180, price: 1600 },
];

const MEMBER_NAMES = [
  'أحمد محمد', 'محمود علي', 'مصطفى حسن', 'كريم إبراهيم', 'عمر خالد',
  'يوسف سامي', 'طارق فؤاد', 'حسام الدين', 'شريف عادل', 'بلال منير',
  'نور الهدى', 'سارة أحمد', 'مريم يوسف', 'هبة الله', 'دعاء سمير',
  'رنا محمود', 'آية عمرو', 'سلمى رضا', 'منة الله', 'إيمان فتحي',
];

async function seedDemoGym(client: Awaited<ReturnType<typeof getClient>>): Promise<string> {
  const existing = await client.query('SELECT id FROM gyms WHERE subdomain = $1', [SUBDOMAIN]);
  if (existing.rowCount && existing.rowCount > 0) {
    logger.info(`Demo gym "${SUBDOMAIN}" already exists — skipping gym seed`);
    return existing.rows[0].id as string;
  }

  const gymId = uuidv4();
  await client.query(
    `INSERT INTO gyms (id, name, subdomain, plan_tier, is_active)
     VALUES ($1, $2, $3, $4, true)`,
    [gymId, GYM_NAME, SUBDOMAIN, 'premium'],
  );

  const branchId = uuidv4();
  await client.query(
    `INSERT INTO branches (id, gym_id, name, code, is_active)
     VALUES ($1, $2, $3, $4, true)`,
    [branchId, gymId, 'الفرع الرئيسي', `MAIN-${gymId.slice(0, 8).toUpperCase()}`],
  );

  const ownerHash = await bcrypt.hash(OWNER_PASSWORD, 12);
  await client.query(
    `INSERT INTO staff_users (id, gym_id, email, password_hash, full_name, role)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [uuidv4(), gymId, OWNER_EMAIL, ownerHash, 'مالك الصالة', 'manager'],
  );

  const managerHash = await bcrypt.hash(MANAGER_PASSWORD, 12);
  await client.query(
    `INSERT INTO staff_users (id, gym_id, email, password_hash, full_name, role)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [uuidv4(), gymId, MANAGER_EMAIL, managerHash, 'مدير الصالة', 'manager'],
  );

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

  for (let i = 0; i < MEMBER_COUNT; i++) {
    const memberId = uuidv4();
    const fullName = MEMBER_NAMES[i % MEMBER_NAMES.length];
    const phone = `+2010${String(10000000 + i * 137).padStart(8, '0')}`;

    await client.query(
      `INSERT INTO members (id, gym_id, branch_id, full_name, phone_number, photo_url, is_blacklisted, blacklist_reason)
       VALUES ($1, $2, $3, $4, $5, $6, false, NULL)`,
      [
        memberId,
        gymId,
        branchId,
        fullName,
        phone,
        `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=random`,
      ],
    );

    const offerIndex = i % OFFERS.length;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - (i % 20));
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + OFFERS[offerIndex].duration_days);

    await client.query(
      `INSERT INTO member_subscriptions (id, gym_id, member_id, offer_id, price_paid, start_date, end_date, status, is_frozen)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', false)`,
      [
        uuidv4(),
        gymId,
        memberId,
        offerIds[offerIndex],
        OFFERS[offerIndex].price,
        startDate.toISOString().split('T')[0],
        endDate.toISOString().split('T')[0],
      ],
    );
  }

  logger.info('Demo gym seeded', { gym: GYM_NAME, subdomain: SUBDOMAIN, members: MEMBER_COUNT });
  return gymId;
}

async function seedPlatformAdmin(client: Awaited<ReturnType<typeof getClient>>): Promise<boolean> {
  const existing = await client.query('SELECT COUNT(*)::int AS count FROM platform_admins');
  if (Number(existing.rows[0]?.count ?? 0) > 0) {
    logger.info('Platform admin already exists — skipping bootstrap');
    return false;
  }
  const hash = await bcrypt.hash(PLATFORM_PASSWORD, 12);
  await client.query(
    `INSERT INTO platform_admins (email, password_hash, full_name, role_type, is_active)
     VALUES ($1, $2, $3, 'super_admin', true)`,
    [PLATFORM_EMAIL, hash, PLATFORM_NAME],
  );
  logger.info('Platform super admin created', { email: PLATFORM_EMAIL });
  return true;
}

export async function seedDemo(): Promise<void> {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    await seedDemoGym(client);
    await seedPlatformAdmin(client);
    await client.query('COMMIT');
    logger.info('Demo seed complete');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seedDemo()
    .then(() => process.exit(0))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
