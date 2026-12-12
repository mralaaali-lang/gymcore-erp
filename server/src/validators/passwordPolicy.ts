/**
 * passwordPolicy.ts — المصدر الوحيد لشروط كلمة المرور.
 *
 * الواجهة بتعرض الشروط دي نفسها اللي السيرفر بيرفض بيها (بتقراها من
 * /api/auth/password-policy)، فاللي المستخدم شايفه هو اللي بيتحقق فعلاً —
 * مستحيل القايمة تنفصل عن الفاليديشن.
 */
export interface PasswordRule {
  id: 'min_length' | 'max_length' | 'uppercase' | 'lowercase' | 'number';
  label_ar: string;
  label_en: string;
  test: (value: string) => boolean;
}

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const PASSWORD_RULES: PasswordRule[] = [
  { id: 'min_length', label_ar: `8 حروف على الأقل`, label_en: 'At least 8 characters', test: (v) => v.length >= PASSWORD_MIN },
  { id: 'max_length', label_ar: `128 حرف كحد أقصى`, label_en: 'At most 128 characters', test: (v) => v.length <= PASSWORD_MAX },
  { id: 'uppercase', label_ar: 'حرف كبير واحد على الأقل (A-Z)', label_en: 'One uppercase letter (A-Z)', test: (v) => /[A-Z]/.test(v) },
  { id: 'lowercase', label_ar: 'حرف صغير واحد على الأقل (a-z)', label_en: 'One lowercase letter (a-z)', test: (v) => /[a-z]/.test(v) },
  { id: 'number', label_ar: 'رقم واحد على الأقل (0-9)', label_en: 'One number (0-9)', test: (v) => /[0-9]/.test(v) },
];

/** الشروط الناقصة في قيمة معيّنة — فاضية يعني كلمة المرور مقبولة. */
export function unmetPasswordRules(value: string): PasswordRule[] {
  return PASSWORD_RULES.filter((r) => !r.test(value || ''));
}

/** للعرض في الواجهة: بدون دوال الاختبار (JSON مايشيلش functions). */
export function passwordPolicyPayload() {
  return {
    min_length: PASSWORD_MIN,
    max_length: PASSWORD_MAX,
    rules: PASSWORD_RULES.map(({ id, label_ar, label_en }) => ({ id, label_ar, label_en })),
  };
}
