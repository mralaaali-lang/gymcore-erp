-- ====================================================================
-- 084 — Backfill subscription payments into the finance ledger
--
-- صفحة «الباقات» كانت بتحسب الإيراد من member_subscriptions.price_paid،
-- وصفحات «المدفوعات» و«التقارير» و«الخزنة» من financial_transactions. أي
-- اشتراك اتزرع (seed) من غير صف في الدفتر كان بيخلّي رقمين متضاربين لنفس
-- الفلوس (18,350 في الباقات و0 في المدفوعات).
--
-- القاعدة: الاشتراك اللي بيتعمل من الشاشة بيكتب صف دفع في الدفتر (شوف
-- subscriptions.ts)، فالبيانات المزروعة هي الشاذة. الميجريشن دي بتسدّ الفجوة
-- مرة واحدة، بنفس أسلوب 060 (idempotent بـNOT EXISTS).
-- ====================================================================

BEGIN;

INSERT INTO financial_transactions
  (gym_id, type, amount, description, staff_user_id, member_id, payment_method, created_at)
SELECT
  s.gym_id,
  'payment',
  s.price_paid,
  'رسوم اشتراك (ترحيل بيانات)',
  COALESCE(
    (SELECT su.id FROM staff_users su
      WHERE su.gym_id = s.gym_id AND su.role = 'manager' AND su.deleted_at IS NULL
      ORDER BY su.created_at LIMIT 1),
    (SELECT su.id FROM staff_users su
      WHERE su.gym_id = s.gym_id AND su.deleted_at IS NULL
      ORDER BY su.created_at LIMIT 1)
  ),
  s.member_id,
  'cash',
  s.start_date::timestamptz
FROM member_subscriptions s
WHERE s.price_paid > 0
  AND s.deleted_at IS NULL
  AND EXISTS (SELECT 1 FROM staff_users su WHERE su.gym_id = s.gym_id AND su.deleted_at IS NULL)
  AND NOT EXISTS (
    SELECT 1 FROM financial_transactions ft
    WHERE ft.gym_id = s.gym_id
      AND ft.type = 'payment'
      AND ft.member_id = s.member_id
      AND ft.amount = s.price_paid
      AND ft.created_at::date BETWEEN s.start_date - 7 AND s.start_date + 7
  );

COMMIT;
