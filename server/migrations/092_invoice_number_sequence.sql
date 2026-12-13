-- =====================================================================
-- 092: تسلسل مستقل لأرقام الفواتير
--
-- العطل: «إصدار فاتورة» من العقد كان بيرجع 500 برسالة
--   duplicate key value violates unique constraint billing_invoices_invoice_number_key
-- لأن الرقم كان بيتحسب بـ MAX(...) من جدول عليه RLS مفعّل بـFORCE، فالقراءة
-- مش شايفة كل الصفوف فبترجع نفس الرقم كل مرة. التسلسل بيحل الموضوع من
-- جذره: رقم فريد مضمون مهما كانت الصلاحيات أو الفواتير المحذوفة.
-- =====================================================================

BEGIN;

CREATE SEQUENCE IF NOT EXISTS billing_invoice_number_seq;

-- نبدأ التسلسل بعد أكبر رقم مستخدم فعلاً، عشان أول فاتورة جديدة ماتتصادمش.
-- الجزء الرقمي فقط: 'GC-202612-0007' → 7 (SUBSTRING بمجموعة التقاط مش
-- بترجّع البادئة، ودي كانت سبب فشل الترحيل الأول).
SELECT setval(
  'billing_invoice_number_seq',
  GREATEST(
    (SELECT COALESCE(MAX(regexp_replace(invoice_number, '^GC-[0-9]{6}-', '')::int), 0)
       FROM billing_invoices
      WHERE invoice_number ~ '^GC-[0-9]{6}-[0-9]+$'),
    1
  )
);

COMMIT;
