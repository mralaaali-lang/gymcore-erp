-- 095 — طلب تجميد اشتراك بموافقة الصالة
--
-- قرار علاء (13 ديسمبر): العضو مايجمّدش اشتراكه لوحده. بيعمل طلب، والصالة
-- (المدير/الاستقبال) توافق أو ترفض، والتجميد مابيتنفّذش غير بعد الموافقة،
-- والطلب والقرار الاتنين متسجلين.
CREATE TABLE IF NOT EXISTS subscription_freeze_requests (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id          uuid NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  member_id       uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  subscription_id uuid NOT NULL REFERENCES member_subscriptions(id) ON DELETE CASCADE,
  requested_days  integer NOT NULL CHECK (requested_days > 0),
  status          varchar(20) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  member_note     text,
  decided_by      uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  decision_note   text,
  decided_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- طلب واحد معلّق لكل اشتراك: مفيش طلبين متزامنين على نفس الاشتراك.
CREATE UNIQUE INDEX IF NOT EXISTS uq_freeze_request_pending
  ON subscription_freeze_requests (subscription_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_freeze_requests_gym
  ON subscription_freeze_requests (gym_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_freeze_requests_member
  ON subscription_freeze_requests (member_id, created_at DESC);
