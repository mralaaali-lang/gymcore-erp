-- 093 — عقد صالة محذوفة مايفضلش «ساري»
--
-- deleteGym بيعمل أرشفة للصالة (gyms.deleted_at) وبيوقف موظفيها، لكنه كان
-- بيسيب عقد المنصة status='active': العقد بيفضل محسوب في MRR وفي تجديدات الـ7
-- أيام وهو لصالة مش موجودة في الكونسول أصلاً (اتشاف 3 عقود كده لصالتين
-- محذوفتين). الكود بقى يقفل العقد وقت الحذف، والهجرة دي بتنضّف اللي موجود.

UPDATE platform_contracts c
   SET status = 'cancelled',
       auto_renew = false,
       cancelled_at = COALESCE(c.cancelled_at, now()),
       updated_at = now()
  FROM gyms g
 WHERE g.id = c.gym_id
   AND g.deleted_at IS NOT NULL
   AND c.status = 'active';

UPDATE platform_contract_addons pca
   SET status = 'cancelled',
       cancelled_at = COALESCE(pca.cancelled_at, now()),
       updated_at = now()
  FROM platform_contracts c
 WHERE c.id = pca.contract_id
   AND c.status <> 'active'
   AND pca.status = 'active';
