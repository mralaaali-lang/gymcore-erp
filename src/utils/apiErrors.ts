/**
 * apiErrors.ts — رسالة خطأ واحدة صالحة للعرض من رد فاشل.
 *
 * المشكلة اللي كانت: كل صفحة كانت بتبني نصها بنفسها وبتلزق اسم الحقل
 * الإنجليزي قبل الرسالة («owner_password: Password must contain…») في
 * واجهة عربية. السيرفر بقى يرجّع `label` عربي ورسالة عربية، وهنا مكان
 * واحد بيجمعهم: اسم الحقل العربي + الرسالة، من غير أي مفتاح إنجليزي.
 */
export interface ApiIssue {
  field?: string;
  label?: string;
  message?: string;
}

export interface ApiErrorBody {
  error?: string;
  message?: string;
  details?: ApiIssue[];
}

function pick(err: unknown): ApiErrorBody | undefined {
  return (err as { response?: { data?: ApiErrorBody } })?.response?.data;
}

/** نص واحد للعرض: «كلمة مرور المدير: لازم حرف كبير واحد على الأقل · …» */
export function formatApiError(err: unknown, fallback: string, separator = ' · '): string {
  const data = pick(err);
  const issues = Array.isArray(data?.details) ? data!.details! : [];
  const parts = issues
    .map((d) => {
      const label = (d?.label || '').trim();
      const message = (d?.message || '').trim();
      if (!message) return '';
      return label ? `${label}: ${message}` : message;
    })
    .filter(Boolean);
  if (parts.length) return parts.join(separator);
  const direct = (data?.error || data?.message || '').trim();
  return direct || fallback;
}

/** قائمة الرسائل منفصلة — لعرض كل خطأ في سطر تحت الحقل بتاعه. */
export function apiErrorIssues(err: unknown): ApiIssue[] {
  const data = pick(err);
  return Array.isArray(data?.details) ? data!.details! : [];
}
