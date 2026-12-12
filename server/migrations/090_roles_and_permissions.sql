-- GymCore staff role constraint and additive actor fields for the existing activity log.
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS chk_staff_role;
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;

-- ميجريشن 002 كانت بتسمح بدور 'owner'، وميجريشن 008 بيقول إنه كان مستخدم
-- فعليًا. لو صف واحد بالدور ده موجود، إضافة القيد الجديد هتفشل والـmigration
-- هيوقف الإقلاع كله. فبنوحّد الأدوار القديمة على المجموعة الثابتة قبل القيد:
-- 'owner' هو صاحب الصالة = صلاحيات كاملة، وأقرب دور ليها هو 'manager'.
UPDATE staff_users SET role = 'manager'
 WHERE LOWER(role) IN ('owner', 'admin', 'staff', 'super_admin', 'super-admin');
UPDATE staff_users SET role = 'coach'
 WHERE LOWER(role) IN ('trainer', 'instructor');

ALTER TABLE staff_users ADD CONSTRAINT chk_staff_role
  CHECK (role IN ('manager', 'receptionist', 'coach', 'accountant'));

ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS actor_name TEXT;
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS actor_role VARCHAR(32);
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS permission VARCHAR(64);
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS result VARCHAR(16) NOT NULL DEFAULT 'allowed' CHECK (result IN ('allowed', 'denied'));
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS http_method VARCHAR(8);
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS route TEXT;
ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS details JSONB;

CREATE INDEX IF NOT EXISTS idx_activity_logs_actor
    ON activity_logs (gym_id, created_at DESC);

-- Fill actor_name / actor_role for the legacy inserts that only pass
-- staff_user_id, so every row in the log names the person who did it.
CREATE OR REPLACE FUNCTION fill_activity_actor()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.actor_name IS NULL AND NEW.staff_user_id IS NOT NULL THEN
        SELECT su.full_name, su.role
          INTO NEW.actor_name, NEW.actor_role
          FROM staff_users su
         WHERE su.id = NEW.staff_user_id AND su.gym_id = NEW.gym_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_activity_actor ON activity_logs;
CREATE TRIGGER trg_activity_actor
    BEFORE INSERT ON activity_logs
    FOR EACH ROW EXECUTE FUNCTION fill_activity_actor();
