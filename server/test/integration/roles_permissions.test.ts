import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { Client } from 'pg';

const JWT_SECRET = process.env.JWT_SECRET as string;

// Imported after setup.ts has set the env (jest setupFiles runs first).
// eslint-disable-next-line @typescript-eslint/no-var-requires
const app = require('../../src/app').default;

let db: Client;
let gymId: string;
let offerId: string;

interface Actor {
  id: string;
  role: string;
  name: string;
  token: string;
}

const actors: Record<string, Actor> = {};
let otherMemberId: string;
let ownMemberId: string;

function tokenFor(actor: { id: string; role: string; name: string }): string {
  return jwt.sign(
    { staff_user_id: actor.id, gym_id: gymId, role: actor.role, staff_name: actor.name },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function as(role: string) {
  return { get: (p: string) => request(app).get(p).set('Authorization', `Bearer ${actors[role].token}`),
           post: (p: string) => request(app).post(p).set('Authorization', `Bearer ${actors[role].token}`),
           put: (p: string) => request(app).put(p).set('Authorization', `Bearer ${actors[role].token}`) };
}

async function insertStaff(role: string, name: string, email: string): Promise<Actor> {
  const hash = await bcrypt.hash('Passw0rd!123', 4);
  const r = await db.query(
    `INSERT INTO staff_users (gym_id, email, password_hash, full_name, role)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [gymId, email, hash, name, role]
  );
  const actor = { id: r.rows[0].id as string, role, name };
  return { ...actor, token: tokenFor(actor) };
}

beforeAll(async () => {
  const target = new URL(process.env.DATABASE_URL || '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || !target.pathname.endsWith('_test')) {
    throw new Error('Use a disposable localhost database with a name ending in _test.');
  }
  db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();

  const gym = await db.query(
    `INSERT INTO gyms (name, subdomain, plan_tier) VALUES ($1,$2,'basic') RETURNING id`,
    ['صالة الاختبار', `test-${Date.now()}`]
  );
  gymId = gym.rows[0].id;
  // Unlimited plan so the plan guard never shadows a permission decision:
  // these tests are about roles, not about subscription limits.
  await db.query(
    `UPDATE gyms SET plan_id = (SELECT id FROM billing_plans WHERE name = 'Pro' LIMIT 1),
            subscription_status = 'active' WHERE id = $1`,
    [gymId]
  );

  const offer = await db.query(
    `INSERT INTO membership_offers (gym_id, title, duration_days, price, sport)
     VALUES ($1,'شهر',30,200,'gym') RETURNING id`,
    [gymId]
  );
  offerId = offer.rows[0].id;

  actors.manager = await insertStaff('manager', 'مدير الصالة', `mgr-${Date.now()}@test.local`);
  actors.receptionist = await insertStaff('receptionist', 'موظف الاستقبال', `rec-${Date.now()}@test.local`);
  actors.coach = await insertStaff('coach', 'المدرب أحمد', `coach-${Date.now()}@test.local`);
  actors.accountant = await insertStaff('accountant', 'المحاسب', `acc-${Date.now()}@test.local`);

  // Two members; only one is assigned to the coach.
  const m1 = await db.query(
    `INSERT INTO members (gym_id, full_name, phone_number, phone_hash) VALUES ($1,'عضو المدرب','+201000000001', phone_hash('+201000000001')) RETURNING id`,
    [gymId]
  );
  ownMemberId = m1.rows[0].id;
  const m2 = await db.query(
    `INSERT INTO members (gym_id, full_name, phone_number, phone_hash) VALUES ($1,'عضو تاني','+201000000002', phone_hash('+201000000002')) RETURNING id`,
    [gymId]
  );
  otherMemberId = m2.rows[0].id;

  await db.query(
    `INSERT INTO member_subscriptions (gym_id, member_id, offer_id, price_paid, start_date, end_date, status, coach_id, sport)
     VALUES ($1,$2,$3,200,CURRENT_DATE,CURRENT_DATE + 30,'active',$4,'gym')`,
    [gymId, ownMemberId, offerId, actors.coach.id]
  );
  await db.query(
    `INSERT INTO member_subscriptions (gym_id, member_id, offer_id, price_paid, start_date, end_date, status, sport)
     VALUES ($1,$2,$3,200,CURRENT_DATE,CURRENT_DATE + 30,'active','gym')`,
    [gymId, otherMemberId, offerId]
  );
  await db.query(
    `INSERT INTO attendance_logs (gym_id, member_id, check_in_time, entry_method, verified_by_staff_id)
     VALUES ($1,$2,NOW(),'manual_phone',$3), ($1,$4,NOW(),'manual_phone',$3)`,
    [gymId, ownMemberId, actors.receptionist.id, otherMemberId]
  );

  const member = { id: ownMemberId, name: 'عضو المدرب', role: 'member' };
  actors.member = { ...member, token: jwt.sign({ member_id: ownMemberId, gym_id: gymId, role: 'member' }, JWT_SECRET, { expiresIn: '1h' }) };
}, 60000);

afterAll(async () => {
  await db?.end();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const pool = require('../../src/config/database').default;
  await pool.end().catch(() => undefined);
});

describe('receptionist — allowed: attendance, new subscription, collecting money', () => {
  it('lists members', async () => {
    const res = await as('receptionist').get('/api/members');
    expect(res.status).toBe(200);
  });

  it('sees today\'s attendance', async () => {
    const res = await as('receptionist').get('/api/attendance/today');
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(2);
  });

  it('records an actual manual check-in', async () => {
    const row = await db.query(`INSERT INTO members (gym_id, full_name, phone_number)
      VALUES ($1, 'Test check-in', '5550100099') RETURNING id`, [gymId]);
    const id = row.rows[0].id;
    await db.query(`INSERT INTO member_subscriptions (gym_id, member_id, offer_id, price_paid, start_date, end_date, status)
      VALUES ($1,$2,$3,200,CURRENT_DATE,CURRENT_DATE + 30,'active')`, [gymId, id, offerId]);
    expect((await as('receptionist').post('/api/attendance/manual').send({ member_id: id })).status).toBe(200);
    expect((await db.query(`SELECT id FROM attendance_logs WHERE gym_id=$1 AND member_id=$2`, [gymId,id])).rowCount).toBe(1);
  });

  it('collects a payment', async () => {
    const res = await as('receptionist').post('/api/finance/payments').send({ member_id: otherMemberId, amount: 25, payment_method: 'cash' });
    expect(res.status).toBe(201);
  });

  it('reads the payments list', async () => {
    const res = await as('receptionist').get('/api/finance/payments');
    expect(res.status).toBe(200);
  });

  it('creates a subscription', async () => {
    const res = await as('receptionist')
      .post('/api/subscriptions')
      .send({ member_id: otherMemberId, offer_id: offerId, payment_method: 'cash', amount_paid: 200, start_date: '2099-01-01' });
    expect(res.status).toBe(201);
  });
});

describe('receptionist — refused by the API: profits, plan prices, deletions', () => {
  it('cannot read the financial report', async () => {
    const res = await as('receptionist').get('/api/reports/financial');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PERMISSION_DENIED');
  });

  it('cannot read the finance summary / cashbox figures', async () => {
    expect((await as('receptionist').get('/api/finance/summary')).status).toBe(403);
    expect((await as('receptionist').get('/api/finance/cashbook')).status).toBe(403);
  });

  it('cannot change plan prices', async () => {
    const res = await as('receptionist')
      .put(`/api/membership-offers/${offerId}`)
      .send({ price: 1 });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PERMISSION_DENIED');
  });

  it('cannot delete or blacklist a member', async () => {
    const res = await as('receptionist').put(`/api/members/${otherMemberId}/blacklist`).send({ reason: 'x' });
    expect(res.status).toBe(403);
  });

  it('cannot list staff or edit them', async () => {
    expect((await as('receptionist').get('/api/staff')).status).toBe(403);
    const res = await as('receptionist').put(`/api/staff/${actors.coach.id}`).send({ role: 'manager' });
    expect(res.status).toBe(403);
  });

  it('cannot edit role permissions', async () => {
    expect((await as('receptionist').get('/api/roles')).status).toBe(403);
  });
});

describe('coach — own members and their attendance only', () => {
  it('lists members, scoped to their own', async () => {
    const res = await as('coach').get('/api/members');
    expect(res.status).toBe(200);
    const ids = res.body.data.map((m: { id: string }) => m.id);
    expect(ids).toContain(ownMemberId);
    expect(ids).not.toContain(otherMemberId);
  });

  it('gets their own member but not someone else\'s', async () => {
    expect((await as('coach').get(`/api/members/${ownMemberId}`)).status).toBe(200);
    expect((await as('coach').get(`/api/members/${otherMemberId}`)).status).toBe(404);
  });

  it('sees only their own members\' attendance', async () => {
    const res = await as('coach').get('/api/attendance/today');
    expect(res.status).toBe(200);
    const names = res.body.data.map((r: { full_name: string }) => r.full_name);
    expect(names).toContain('عضو المدرب');
    expect(names).not.toContain('عضو تاني');
  });

  it('cannot check members in', async () => {
    const res = await as('coach').post('/api/attendance/manual').send({ member_id: ownMemberId });
    expect(res.status).toBe(403);
  });

  it('cannot create members, touch money or read profit reports', async () => {
    expect((await as('coach').post('/api/members').send({ full_name: 'x' })).status).toBe(403);
    expect((await as('coach').get('/api/finance/payments')).status).toBe(403);
    expect((await as('coach').get('/api/reports/financial')).status).toBe(403);
  });

  it('cannot edit plan prices or staff', async () => {
    expect((await as('coach').put(`/api/membership-offers/${offerId}`).send({ price: 5 })).status).toBe(403);
    expect((await as('coach').get('/api/staff')).status).toBe(403);
  });
});

describe('accountant — reports and money, no attendance and no selling', () => {
  it('reads the financial report and the payments list', async () => {
    expect((await as('accountant').get('/api/reports/financial')).status).toBe(200);
    expect((await as('accountant').get('/api/finance/payments')).status).toBe(200);
    expect((await as('accountant').get('/api/finance/summary')).status).toBe(200);
    expect((await as('accountant').get('/api/finance/expenses')).status).toBe(200);
  });

  it('cannot record attendance', async () => {
    const res = await as('accountant').post('/api/attendance/manual').send({ member_id: otherMemberId });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PERMISSION_DENIED');
  });

  it('cannot see the attendance screen data', async () => {
    expect((await as('accountant').get('/api/attendance/today')).status).toBe(403);
    expect((await as('accountant').get('/api/reports/attendance')).status).toBe(403);
    expect((await as('accountant').get('/api/reports/members')).status).toBe(403);
  });

  it('cannot sell anything', async () => {
    expect((await as('accountant').post('/api/finance/sales').send({})).status).toBe(403);
    expect((await as('accountant').post('/api/finance/payments').send({})).status).toBe(403);
  });

  it('cannot create members or change plan prices', async () => {
    expect((await as('accountant').post('/api/members').send({ full_name: 'x' })).status).toBe(403);
    expect((await as('accountant').put(`/api/membership-offers/${offerId}`).send({ price: 5 })).status).toBe(403);
  });
});

describe('manager — everything', () => {
  it('reads every area', async () => {
    for (const path of ['/api/members', '/api/attendance/today', '/api/reports/financial',
                        '/api/finance/summary', '/api/staff', '/api/roles', '/api/audit/logs', '/api/settings']) {
      const res = await as('manager').get(path);
      expect(res.status).toBe(200);
      expect(res.body?.code).not.toBe('PERMISSION_DENIED');
    }
  });
});

describe('no user can widen their own authority', () => {
  it('a manager cannot change their own role', async () => {
    const res = await as('manager').put(`/api/staff/${actors.manager.id}`).send({ role: 'receptionist' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('SELF_ESCALATION_BLOCKED');
  });

  it('the matrix is fixed and exposes no permission write endpoint', async () => {
    const res = await as('manager').put('/api/roles/manager/permissions').send({ permissions: [] });
    expect(res.status).toBe(404);
  });
});

describe('member portal', () => {
  it('returns the member profile and visits for the active member only', async () => {
    const profile = await as('member').get('/api/members/me');
    expect(profile.status).toBe(200);
    expect(profile.body.data.id).toBe(ownMemberId);
    const visits = await as('member').get('/api/attendance/my-visits');
    expect(visits.status).toBe(200);
    expect(visits.body.data).toHaveLength(1);
  });
  it('denies staff and finance resources at the API', async () => {
    for (const path of ['/api/members', '/api/staff', '/api/finance/summary']) {
      const res = await as('member').get(path);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PERMISSION_DENIED');
    }
  });
});

describe('activity log — who did what, and when', () => {
  it('records a denied attempt with the actor\'s name, role and time', async () => {
    const res = await as('coach').get('/api/reports/financial');
    expect(res.status).toBe(403);

    const row = await db.query(
      `SELECT actor_name, actor_role, result, permission, created_at, action_description
         FROM activity_logs
        WHERE gym_id = $1 AND result = 'denied' AND actor_name = $2
        ORDER BY created_at DESC LIMIT 1`,
      [gymId, 'المدرب أحمد']
    );
    expect(row.rows.length).toBe(1);
    expect(row.rows[0].actor_role).toBe('coach');
    expect(row.rows[0].permission).toContain('reports.financial');
    expect(new Date(row.rows[0].created_at).getTime()).toBeGreaterThan(0);
  });

  it('fills the actor name for legacy log rows that only pass a staff id', async () => {
    await db.query(
      `INSERT INTO activity_logs (gym_id, staff_user_id, action_description) VALUES ($1,$2,'اختبار السجل')`,
      [gymId, actors.receptionist.id]
    );
    const row = await db.query(
      `SELECT actor_name, actor_role FROM activity_logs WHERE gym_id = $1 AND action_description = 'اختبار السجل'`,
      [gymId]
    );
    expect(row.rows[0].actor_name).toBe('موظف الاستقبال');
    expect(row.rows[0].actor_role).toBe('receptionist');
  });

  it('records the manager who created an accountant and when', async () => {
    const res = await as('manager').post('/api/staff').send({
      full_name: 'Test accountant', email: `new-${Date.now()}@example.test`, password: 'Local-test-only123!', role: 'accountant',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.role).toBe('accountant');
    const row = await db.query(`SELECT actor_name, created_at FROM activity_logs WHERE gym_id = $1
      AND permission = 'staff.manage' AND result = 'allowed' ORDER BY created_at DESC LIMIT 1`, [gymId]);
    expect(row.rows[0].actor_name).toBe('مدير الصالة');
    expect(row.rows[0].created_at).toBeInstanceOf(Date);
  });

  it('/auth/me hands the UI the same permission list the API enforces', async () => {
    const res = await as('accountant').get('/auth/me');
    expect(res.status).toBe(200);
    expect(res.body.user.permissions).toContain('reports.financial');
    expect(res.body.user.permissions).not.toContain('attendance.checkin');
  });
});
