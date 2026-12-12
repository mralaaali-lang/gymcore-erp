-- =====================================================================
-- 091: باقتين بس — «الانطلاق» و«الاحتراف» (بند المالك 2026-12-13)
--
-- المالك طلب باقتين بأسعار محددة بدل أربع باقات متداخلة:
--   الانطلاق: 450/شهر أو 4500/سنة — مستخدمين 2، حد 250 عضو، باقة واحدة الفرع
--   الاحتراف: 1200/شهر أو 12000/سنة — بلا حدود، فروع، أدوار، مخزن، رسائل، تقارير متقدمة
-- والسنة فيها شهرين مجانًا في الباقتين.
--
-- الخصائص هنا هي نفس المفاتيح اللي planGuard بيتحقق منها فعليًا
-- (class_booking / products / inventory / training / multi_branch / reports).
-- =====================================================================

BEGIN;

-- 1) الانطلاق
INSERT INTO billing_plans (name, name_ar, price_monthly, price_yearly, max_staff, max_members, max_gyms, features, is_active)
VALUES (
  'Starter', 'الانطلاق', 450.00, 4500.00, 2, 250, 1,
  '["dashboard","members","subscriptions","attendance","member_portal","class_booking","invoices","payments","reports"]'::jsonb,
  true
)
ON CONFLICT (name) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price_monthly = EXCLUDED.price_monthly,
  price_yearly = EXCLUDED.price_yearly,
  max_staff = EXCLUDED.max_staff,
  max_members = EXCLUDED.max_members,
  max_gyms = EXCLUDED.max_gyms,
  features = EXCLUDED.features,
  is_active = true;

-- 2) الاحتراف
INSERT INTO billing_plans (name, name_ar, price_monthly, price_yearly, max_staff, max_members, max_gyms, features, is_active)
VALUES (
  'Pro', 'الاحتراف', 1200.00, 12000.00, -1, -1, -1,
  '["dashboard","members","subscriptions","attendance","member_portal","class_booking","invoices","payments","reports","advanced_reports","export","multi_branch","roles_permissions","audit_log","training","products","inventory","whatsapp_marketing","priority_support"]'::jsonb,
  true
)
ON CONFLICT (name) DO UPDATE SET
  name_ar = EXCLUDED.name_ar,
  price_monthly = EXCLUDED.price_monthly,
  price_yearly = EXCLUDED.price_yearly,
  max_staff = EXCLUDED.max_staff,
  max_members = EXCLUDED.max_members,
  max_gyms = EXCLUDED.max_gyms,
  features = EXCLUDED.features,
  is_active = true;

-- 3) أي باقة تانية تتقفل: المنصة بتعرض باقتين بس في الإنشاء والتعاقد.
UPDATE billing_plans
   SET is_active = false
 WHERE name NOT IN ('Starter', 'Pro');

-- 4) الصالات الشغالة على باقات قديمة تتنقل لأقرب باقة من الاتنين،
--    عشان محدش يفضل معلّق على باقة مخفية أو بحدود مختلفة.
-- الباقات القديمة (Growth/Pro/Enterprise) كانت أعلى من الانطلاق، فبتنزل على
-- «الاحتراف» عشان مفيش صالة تخسر فروع أو حد أعضاء كانت دافعة عليه.
UPDATE gyms g
   SET plan_id = (SELECT id FROM billing_plans WHERE name = 'Pro')
 WHERE g.plan_id IN (SELECT id FROM billing_plans WHERE name NOT IN ('Starter','Pro'));

UPDATE gyms g
   SET plan_id = (SELECT id FROM billing_plans WHERE name = 'Pro')
 WHERE g.plan_id IS NULL;

COMMIT;
