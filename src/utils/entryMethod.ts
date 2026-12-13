/**
 * entryMethod.ts — الترجمة العربية لطريقة تسجيل الحضور.
 *
 * قاعدة الشاشات: أي قيمة داخلية (enum) بتوصل للعميل لازم تتعرض عربي.
 * كان `manual_phone` بيظهر حرفيًا للعضو في بوابة الأعضاء وللإدارة في
 * كارت العميل، وده كود داخلي مش كلام آدمي.
 *
 * القيم اللي السيرفر بيكتبها دلوقتي: qr_code | manual_phone
 * (اتحاد attendance.ts)، وبنقبل كمان القيم القديمة/المحتملة عشان
 * الصفوف القديمة في الجدول تتعرض صح من غير ما ترجع خام.
 */
const LABELS: Record<string, { ar: string; en: string }> = {
  qr_code: { ar: 'باركود', en: 'QR' },
  qr: { ar: 'باركود', en: 'QR' },
  manual_phone: { ar: 'تسجيل يدوي', en: 'Manual' },
  manual: { ar: 'تسجيل يدوي', en: 'Manual' },
  biometric: { ar: 'بصمة', en: 'Biometric' },
  nfc: { ar: 'بطاقة NFC', en: 'NFC card' },
  card: { ar: 'بطاقة', en: 'Card' },
  app: { ar: 'التطبيق', en: 'App' },
  self: { ar: 'تسجيل ذاتي', en: 'Self' },
  class: { ar: 'حصة', en: 'Class' },
  pt: { ar: 'تدريب شخصي', en: 'PT' },
  regular: { ar: 'عادي', en: 'Regular' },
};

/** نص عربي (أو إنجليزي) لطريقة الحضور — وأي قيمة غير معروفة تفضل زي ما هي. */
export function entryMethodLabel(method: string | null | undefined, rtl = true): string {
  if (!method) return rtl ? '—' : '—';
  const hit = LABELS[String(method).toLowerCase()];
  return hit ? (rtl ? hit.ar : hit.en) : String(method);
}
