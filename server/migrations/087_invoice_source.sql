-- ====================================================================
-- 087 — مصدر الفاتورة + منشئها من لوحة المنصة
--
-- الفواتير كانت كلها من عقود (issueInvoiceForContract). بعد ما بقى فيه
-- إنشاء يدوي، لازم الصف يقول مصدره: عقد ولا يدوي ولا النظام (cron/backfill).
-- الافتراضي 'contract' يحافظ على تصنيف الصفوف القديمة صح.
--
-- created_by_platform_admin: من أنشأ الفاتورة اليدوية. NULL = النظام أو
-- فاتورة عقد قديمة (العمود created_by القديم مرتبط بـstaff_users ومش بيغطي
-- مدراء المنصة).
-- ====================================================================

BEGIN;

ALTER TABLE billing_invoices
  ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'contract';

ALTER TABLE billing_invoices
  ADD COLUMN IF NOT EXISTS created_by_platform_admin UUID
    REFERENCES platform_admins(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_billing_invoices_source ON billing_invoices(source);

COMMIT;
