-- ====================================================================
-- 089 — إلغاء دفعة (void) بدون حذف الصف
--
-- الدفعة الغلط ما كانتش ليها أي طريقة تتشال: مفيش حذف، والاسترداد بيسجل
-- حركة عكسية بس الإيراد بيفضل زايد. الإلغاء هنا بيعليم الصف نفسه:
-- مين ألغاه، إمتى، وليه — والصف يفضل في السجل للأبد، وبيخرج من حساب
-- الإيراد ومن الخزنة (الاستعلامات بتفلتر voided_at IS NULL).
-- ====================================================================

BEGIN;

ALTER TABLE financial_transactions
  ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS voided_by UUID REFERENCES staff_users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS void_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_fin_tx_voided
  ON financial_transactions (gym_id, voided_at);

COMMENT ON COLUMN financial_transactions.voided_at IS
  'وقت إلغاء الدفعة. NULL = سارية. الملغاة تفضل في السجل وتخرج من الإيراد والخزنة.';

COMMIT;
