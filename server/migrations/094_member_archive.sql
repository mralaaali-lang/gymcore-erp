-- 094 — أرشفة عضو (soft delete) بسبب
--
-- كان مفيش أي طريقة لشيل عضو من المنصة: لا route للحذف ولا زرار، فالعضو الغلط
-- (أو عضو تجربة) بيفضل في القوائم للأبد. members.deleted_at موجود من زمان
-- وكل الاستعلامات بتستبعده، فالناقص كان السبب + مسار الاستخدام.
ALTER TABLE members ADD COLUMN IF NOT EXISTS deleted_reason text;
CREATE INDEX IF NOT EXISTS idx_members_archived ON members (gym_id, deleted_at) WHERE deleted_at IS NOT NULL;
