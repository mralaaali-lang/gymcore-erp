/**
 * ترجمة نصوص سجل الحركات القديمة.
 *
 * الحركات الجديدة من الأدوار والصلاحيات بتتكتب عربي من السيرفر ('تنفيذ إجراء'،
 * 'محاولة وصول مرفوضة'، 'إنشاء حساب موظف'...). لكن الحركات القديمة اللي
 * بيكتبها كود لوحة المنصة إنجليزي مختلط ('Gym suspended: ...')، وبتظهر
 * إنجليزي في واجهة عربية. هنا بنترجم الأنماط المعروفة ونعرض النص الأصلي
 * زي ما هو لو النمط مش معروف — ما نلفّقش ترجمة لنص مش فاهمينه.
 */

const ROLE_AR: Record<string, string> = {
  owner: 'مالك',
  manager: 'مدير',
  receptionist: 'استقبال',
  coach: 'مدرب',
  trainer: 'مدرب',
  accountant: 'محاسب',
  member: 'عضو',
  staff: 'موظف',
  platform_admin: 'مشرف منصة',
};

function roleAr(role: string): string {
  return ROLE_AR[role.trim().toLowerCase()] ?? role.trim();
}

export function activityTextAr(description: string): string {
  const text = (description ?? '').trim();
  if (!text) return text;

  const impersonated = /^Super Admin impersonated gym:\s*(.+?)\s*\(([^)]+)\)$/i.exec(text);
  if (impersonated) {
    return `دخول مشرف المنصة كمدير الصالة: ${impersonated[1]} (${impersonated[2]})`;
  }

  const suspended = /^Gym suspended:\s*(.*?)(?:\s+until\s+(\d{4}-\d{2}-\d{2}))?$/i.exec(text);
  if (suspended) {
    const reason = suspended[1]?.trim();
    return suspended[2]
      ? `تعليق الصالة: ${reason} — حتى ${suspended[2]}`
      : `تعليق الصالة: ${reason}`;
  }

  if (/^Gym reactivated$/i.test(text)) return 'إعادة تفعيل الصالة';

  const created = /^Gym created:\s*(.*?)\s*—\s*owner:\s*(.+)$/i.exec(text);
  if (created) return `إنشاء صالة: ${created[1]} — المالك: ${created[2]}`;

  const subscription = /^Subscription updated:\s*(.+)$/i.exec(text);
  if (subscription) return `تحديث اشتراك: ${subscription[1]}`;

  const login = /^Staff login:\s*(.*?)\s*\(([^)]+)\)$/i.exec(text);
  if (login) return `تسجيل دخول موظف: ${login[1]} (${roleAr(login[2])})`;

  const staffCreated = /^Staff created:\s*(.*?)\s*\(([^)]+)\)$/i.exec(text);
  if (staffCreated) return `إنشاء حساب موظف: ${staffCreated[1]} (${roleAr(staffCreated[2])})`;

  return text;
}
