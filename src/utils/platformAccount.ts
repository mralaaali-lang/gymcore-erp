/**
 * بريد حساب الصالة على دومين المنصة.
 *
 * البريد الافتراضي كان بيتكتب بالإيد على شكل owner@gym1.com — دومين مخترع
 * مش بتاعنا، فالحساب بيطلع بريد مش موجود ومش بيتوصل بيه حاجة. البريد بقى
 * بيتولّد من اسم الصالة على دومين المنصة، والأدمن يقدر يعدّله.
 */
// دومين بريد حسابات الصالات. الافتراضي gymcore.com، وبيتغيّر من متغير
// البيئة PLATFORM_EMAIL_DOMAIN (نسخة السيرفر) أو VITE_PLATFORM_EMAIL_DOMAIN
// (نسخة الواجهة) من غير ما نلمس كود.
const viteEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
export const PLATFORM_ACCOUNT_DOMAIN =
  (viteEnv?.VITE_PLATFORM_EMAIL_DOMAIN || '').trim() || 'gymcore.com';

export function slugifyGymName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40);
}

/** `صالة النخبة` → `elite-gym@gymcore.app` (أو فراغ لو الاسم لسه مش صالح). */
export function suggestedOwnerEmail(gymName: string, dbaName?: string): string {
  const slug = slugifyGymName(gymName) || slugifyGymName(dbaName || '');
  return slug.length >= 3 ? `${slug}@${PLATFORM_ACCOUNT_DOMAIN}` : '';
}
