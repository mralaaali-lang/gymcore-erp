/**
 * messages.ar.ts — رسائل تحقق عربية لمخرجات zod.
 *
 * المشكلة: أي خطأ تحقق كان بيوصل للمستخدم بالإنجليزي ومسبوق باسم الحقل
 * («owner_password: Password must contain...») في واجهة عربية بالكامل.
 * الحل هنا مركزي: كل رسالة إنجليزية معروفة ليها ترجمة، وأي رسالة مش
 * معروفة بيتولّد لها نص عربي حسب نوع الخطأ (code) بدل ما تتسرّب إنجليزي.
 * اسم الحقل يفضل في `field` عشان الواجهة تعلّم الحقل الغلط، لكنه مايتعرضش
 * جوه نص الرسالة.
 */

/** ترجمة الرسائل الإنجليزية المكتوبة صراحةً في الـschemas. */
const EXACT: Record<string, string> = {
  'Invalid email': 'بريد إلكتروني غير صحيح',
  'Invalid email format': 'صيغة البريد الإلكتروني غير صحيحة',
  'Invalid phone number format': 'رقم الموبايل غير صحيح',
  'Email or phone number is required': 'اكتب البريد الإلكتروني أو رقم الموبايل',
  'Password is required': 'كلمة المرور مطلوبة',
  'Password must be at least 8 characters': 'كلمة المرور لازم 8 حروف على الأقل',
  'Password must contain at least one uppercase letter': 'كلمة المرور لازم تحتوي على حرف كبير واحد على الأقل',
  'Password must contain at least one lowercase letter': 'كلمة المرور لازم تحتوي على حرف صغير واحد على الأقل',
  'Password must contain at least one number': 'كلمة المرور لازم تحتوي على رقم واحد على الأقل',
  'Must contain at least one uppercase letter': 'لازم يحتوي على حرف كبير واحد على الأقل',
  'Must contain at least one lowercase letter': 'لازم يحتوي على حرف صغير واحد على الأقل',
  'Must contain at least one number': 'لازم يحتوي على رقم واحد على الأقل',
  'PIN must be numeric': 'كود الدخول لازم يكون أرقام بس',
  'PIN must be 4-8 digits': 'كود الدخول لازم يكون من 4 لـ8 أرقام',
  'Invalid PIN': 'كود الدخول غير صحيح',
  'Login code must be numeric': 'كود الدخول لازم يكون أرقام بس',
  'Subdomain must be lowercase letters, numbers, and dashes only': 'النطاق الفرعي لازم حروف إنجليزية صغيرة وأرقام وشرطات بس',
  'Date must be YYYY-MM-DD': 'التاريخ لازم يكون بصيغة YYYY-MM-DD',
  'Date must be a real calendar date (YYYY-MM-DD)': 'التاريخ غير موجود في التقويم — راجعه',
  'Month must be YYYY-MM': 'الشهر لازم يكون بصيغة YYYY-MM',
  'Time must be HH:MM': 'الوقت لازم يكون بصيغة HH:MM',
  'Color must be #rrggbb': 'اللون لازم يكون بصيغة #rrggbb',
  'Text contains corrupted characters — retype it': 'النص فيه حروف تالفة — اكتبه تاني',
  'Either member_phone or member_id is required': 'لازم رقم موبايل العضو أو معرّفه',
  'No fields provided to update.': 'مفيش أي بيانات للتعديل',
  'Push token is required': 'رمز الإشعارات مطلوب',
  'Reset token is required': 'رمز الاستعادة مطلوب',
  'Invalid member ID': 'معرّف العضو غير صحيح',
  'Invalid staff ID': 'معرّف الموظف غير صحيح',
  'Phone number is required for coach and receptionist accounts': 'رقم الموبايل مطلوب لحساب المدرب أو الاستقبال — الدخول من بوابة فريق العمل برقم الموبايل وكود الدخول',
  'Invalid plan ID': 'معرّف الخطة غير صحيح',
  'Invalid class ID format': 'معرّف الحصة غير صحيح',
  'Invalid coach ID': 'معرّف المدرب غير صحيح',
  'Invalid account ID': 'معرّف الحساب غير صحيح',
  'Invalid campaign ID': 'معرّف الحملة غير صحيح',
  'Invalid coupon ID': 'معرّف الكوبون غير صحيح',
  'Invalid gym ID': 'معرّف الصالة غير صحيح',
  'Invalid tenant ID': 'معرّف الصالة غير صحيح',
  'Amount cannot be negative': 'المبلغ ماينفعش يكون سالب',
  'Description must be at least 10 characters': 'الوصف لازم 10 حروف على الأقل',
  'Resolution must be at least 10 characters': 'الحل لازم 10 حروف على الأقل',
  'Message cannot be empty': 'الرسالة ماينفعش تكون فاضية',
  'Points must be positive': 'النقاط لازم تكون أكبر من صفر',
  'Required': 'الحقل مطلوب',
  'Invalid input': 'قيمة غير صحيحة',
};

/** اسم الحقل العربي — بيتعرض في مقدمة الرسالة بدل المفتاح الإنجليزي. */
const FIELD_LABELS: Record<string, string> = {
  gym_name: 'اسم الصالة',
  dba_name: 'الاسم التجاري',
  subdomain: 'النطاق الفرعي',
  owner_full_name: 'اسم المدير',
  owner_email: 'بريد المدير الإلكتروني',
  owner_password: 'كلمة مرور المدير',
  password: 'كلمة المرور',
  current_password: 'كلمة المرور الحالية',
  new_password: 'كلمة المرور الجديدة',
  gym_email: 'البريد الإلكتروني للصالة',
  contact_email: 'بريد التواصل',
  email: 'البريد الإلكتروني',
  phone: 'رقم الموبايل',
  phone_number: 'رقم الموبايل',
  member_phone: 'رقم موبايل العضو',
  member_id: 'العضو',
  staff_id: 'الموظف',
  plan_id: 'الخطة',
  class_id: 'الحصة',
  coach_id: 'المدرب',
  full_name: 'الاسم',
  name: 'الاسم',
  reason: 'السبب',
  amount: 'المبلغ',
  currency: 'العملة',
  code: 'الكود',
  pin: 'كود الدخول',
  limit: 'الحد الأقصى',
  date: 'التاريخ',
  start_date: 'تاريخ البداية',
  end_date: 'تاريخ النهاية',
  due_date: 'تاريخ الاستحقاق',
  billing_cycle: 'دورة الفوترة',
  subscription_expires_at: 'تاريخ انتهاء الاشتراك',
  address_city: 'المدينة',
  address_country: 'الدولة',
  timezone: 'المنطقة الزمنية',
  language: 'اللغة',
  currency_code: 'العملة',
  title: 'العنوان',
  description: 'الوصف',
  message: 'الرسالة',
  quantity: 'الكمية',
  price: 'السعر',
  discount: 'الخصم',
  points: 'النقاط',
  duration: 'المدة',
  notes: 'الملاحظات',
};

export function fieldLabel(field?: string): string {
  if (!field) return '';
  const key = field.split('.').pop() || field;
  return FIELD_LABELS[key] || key;
}

/** نص عربي لخطأ zod حسب نوعه، لما الرسالة الأصلية مش في القاموس. */
function byCode(code: string | undefined, issue: { minimum?: number; maximum?: number; type?: string }): string {
  switch (code) {
    case 'invalid_string':
      return issue.type === 'email' ? 'بريد إلكتروني غير صحيح' : 'الصيغة غير صحيحة';
    case 'too_small':
      return typeof issue.minimum === 'number' && issue.minimum > 1
        ? `لازم ${issue.minimum} على الأقل`
        : 'الحقل مطلوب';
    case 'too_big':
      return typeof issue.maximum === 'number' ? `لازم ${issue.maximum} كحد أقصى` : 'القيمة أكبر من المسموح';
    case 'invalid_type':
      return 'قيمة غير صحيحة';
    case 'invalid_enum_value':
      return 'اختيار غير مسموح';
    case 'invalid_date':
      return 'تاريخ غير صحيح';
    case 'custom':
    case 'invalid_union':
      return 'قيمة غير صحيحة';
    default:
      return 'قيمة غير صحيحة';
  }
}

/**
 * يحوّل رسالة zod لرسالة عربية. الترتيب: قاموس الرسائل الصريحة، ثم نص
 * حسب نوع الخطأ. النتيجة مابتسبقش الحقل — الحقل في `field`.
 */
export function arabicIssueMessage(issue: {
  message?: string;
  code?: string;
  minimum?: number;
  maximum?: number;
  type?: string;
}): string {
  const msg = (issue.message || '').trim();
  if (msg && EXACT[msg]) return EXACT[msg];
  // رسائل zod الافتراضية بالإنجليزي (Required / Invalid email / String must contain…)
  if (/^Required$/i.test(msg)) return 'الحقل مطلوب';
  if (/^Invalid email$/i.test(msg)) return 'بريد إلكتروني غير صحيح';
  if (/^String must contain at least (\d+) character/i.test(msg)) {
    const n = Number(msg.match(/(\d+)/)?.[1] || 0);
    return n > 1 ? `لازم ${n} حروف على الأقل` : 'الحقل مطلوب';
  }
  if (/^String must contain at most (\d+) character/i.test(msg)) {
    const n = Number(msg.match(/(\d+)/)?.[1] || 0);
    return `لازم ${n} حرف كحد أقصى`;
  }
  if (/^Number must be greater than or equal to/i.test(msg)) return 'القيمة أصغر من المسموح';
  if (/^Number must be less than or equal to/i.test(msg)) return 'القيمة أكبر من المسموح';
  if (/^Expected .*, received/i.test(msg)) return 'قيمة غير صحيحة';
  // رسالة إنجليزية مخصصة مش معروفة: نترجمها بنوع الخطأ بدل ما تتسرّب إنجليزي.
  if (msg && /[A-Za-z]/.test(msg) && !/[\u0600-\u06FF]/.test(msg)) return byCode(issue.code, issue);
  return msg || byCode(issue.code, issue);
}
