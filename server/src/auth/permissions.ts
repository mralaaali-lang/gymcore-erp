export type StaffRole = 'manager' | 'receptionist' | 'coach' | 'accountant';
export type PortalRole = 'member';
export type GymRole = StaffRole | PortalRole;

export interface PermissionDef {
  code: string;
  module: string;
  action: string;
  label_ar: string;
  label_en: string;
  /** How the permission is limited in practice (data scope), if at all. */
  scope_ar?: string;
  scope_en?: string;
  sort_order: number;
}

export interface RoleDef {
  code: GymRole;
  label_ar: string;
  label_en: string;
  description_ar: string;
  description_en: string;
  /** Staff roles appear in the staff form; `member` is the member portal. */
  is_staff: boolean;
  sort_order: number;
}

export const PERMISSIONS: PermissionDef[] = [
  { code: 'members.stats', module: 'members', action: 'stats', label_ar: 'إحصائيات الأعضاء', label_en: 'Member statistics', sort_order: 16 },
  { code: 'members.detail', module: 'members', action: 'detail', label_ar: 'الملف الشامل للعضو', label_en: 'Full member profile', sort_order: 17 },
  { code: 'reports.attendance', module: 'reports', action: 'attendance', label_ar: 'تقارير تتضمن الحضور', label_en: 'Reports that include attendance', sort_order: 63 },
  { code: 'training.admin', module: 'training', action: 'admin', label_ar: 'إدارة باقات وجلسات التدريب الخاص', label_en: 'Manage PT packages and sessions', sort_order: 84 },
  // ── الأعضاء ────────────────────────────────────────────────────────────
  { code: 'members.view', module: 'members', action: 'view', label_ar: 'عرض الأعضاء', label_en: 'View members', sort_order: 10 },
  { code: 'members.create', module: 'members', action: 'create', label_ar: 'إضافة عضو جديد', label_en: 'Create members', sort_order: 11 },
  { code: 'members.edit', module: 'members', action: 'edit', label_ar: 'تعديل بيانات الأعضاء', label_en: 'Edit members', sort_order: 12 },
  { code: 'members.blacklist', module: 'members', action: 'blacklist', label_ar: 'حظر / فك حظر عضو', label_en: 'Blacklist members', sort_order: 14 },
  { code: 'members.codes', module: 'members', action: 'codes', label_ar: 'إدارة أكواد دخول الأعضاء', label_en: 'Manage member login codes', sort_order: 15 },

  // ── الحضور ────────────────────────────────────────────────────────────
  { code: 'attendance.checkin', module: 'attendance', action: 'checkin', label_ar: 'تسجيل حضور وانصراف', label_en: 'Check members in and out', sort_order: 20 },
  { code: 'attendance.view', module: 'attendance', action: 'view', label_ar: 'عرض سجل الحضور', label_en: 'View attendance', scope_ar: 'المدرب يرى حضور أعضائه فقط', scope_en: 'Coach sees own members only', sort_order: 21 },
  { code: 'attendance.quick_session', module: 'attendance', action: 'quick_session', label_ar: 'جلسة سريعة (دخول يومي)', label_en: 'Quick / drop-in sessions', sort_order: 22 },

  // ── الاشتراكات ────────────────────────────────────────────────────────
  { code: 'subscriptions.view', module: 'subscriptions', action: 'view', label_ar: 'عرض الاشتراكات', label_en: 'View subscriptions', sort_order: 30 },
  { code: 'subscriptions.create', module: 'subscriptions', action: 'create', label_ar: 'اشتراك جديد / تجديد', label_en: 'Create or renew subscriptions', sort_order: 31 },
  { code: 'subscriptions.cancel', module: 'subscriptions', action: 'cancel', label_ar: 'إلغاء / تعديل اشتراك', label_en: 'Cancel or edit subscriptions', sort_order: 32 },

  // ── المدفوعات ─────────────────────────────────────────────────────────
  { code: 'payments.collect', module: 'payments', action: 'collect', label_ar: 'تحصيل دفعة', label_en: 'Collect payments', sort_order: 40 },
  { code: 'payments.view', module: 'payments', action: 'view', label_ar: 'عرض المدفوعات', label_en: 'View payments', sort_order: 41 },
  { code: 'payments.refund', module: 'payments', action: 'refund', label_ar: 'استرداد مبلغ', label_en: 'Refund payments', sort_order: 42 },
  { code: 'payments.void', module: 'payments', action: 'void', label_ar: 'إلغاء دفعة مسجلة بالغلط', label_en: 'Void a recorded payment', sort_order: 43 },

  // ── المصروفات والمالية ────────────────────────────────────────────────
  { code: 'expenses.view', module: 'expenses', action: 'view', label_ar: 'عرض المصروفات', label_en: 'View expenses', sort_order: 50 },
  { code: 'expenses.manage', module: 'expenses', action: 'manage', label_ar: 'إضافة وتعديل المصروفات', label_en: 'Manage expenses', sort_order: 51 },
  { code: 'finance.view', module: 'finance', action: 'view', label_ar: 'عرض الخزينة والحركات المالية', label_en: 'View cashbox and money movements', sort_order: 52 },
  { code: 'finance.cashbox', module: 'finance', action: 'cashbox', label_ar: 'فتح وتقفيل الخزينة', label_en: 'Open and close the cashbox', sort_order: 53 },
  { code: 'finance.suppliers', module: 'finance', action: 'suppliers', label_ar: 'الموردون والمشتريات', label_en: 'Suppliers and purchases', sort_order: 54 },
  { code: 'finance.debts', module: 'finance', action: 'debts', label_ar: 'ديون الأعضاء وسدادها', label_en: 'Member debts and settlements', sort_order: 55 },

  // ── التقارير ──────────────────────────────────────────────────────────
  { code: 'reports.view', module: 'reports', action: 'view', label_ar: 'عرض التقارير التشغيلية', label_en: 'View operational reports', sort_order: 60 },
  { code: 'reports.financial', module: 'reports', action: 'financial', label_ar: 'التقارير المالية والأرباح', label_en: 'Financial reports and profit', sort_order: 61 },
  { code: 'reports.sales', module: 'reports', action: 'sales', label_ar: 'تقارير مبيعات الموظفين', label_en: 'Staff sales reports', sort_order: 62 },

  // ── الباقات والمنتجات ─────────────────────────────────────────────────
  { code: 'plans.view', module: 'plans', action: 'view', label_ar: 'عرض الباقات والأسعار', label_en: 'View plans and prices', sort_order: 70 },
  { code: 'plans.manage', module: 'plans', action: 'manage', label_ar: 'تعديل الباقات والأسعار', label_en: 'Edit plans and prices', sort_order: 71 },
  { code: 'products.view', module: 'products', action: 'view', label_ar: 'عرض المنتجات', label_en: 'View products', sort_order: 72 },
  { code: 'products.sell', module: 'products', action: 'sell', label_ar: 'بيع منتج / تنفيذ عملية بيع', label_en: 'Sell products', sort_order: 73 },
  { code: 'products.manage', module: 'products', action: 'manage', label_ar: 'إدارة المنتجات والمخزون', label_en: 'Manage products and stock', sort_order: 74 },

  // ── الحصص والتدريب ────────────────────────────────────────────────────
  { code: 'classes.view', module: 'classes', action: 'view', label_ar: 'عرض جدول الحصص', label_en: 'View class schedule', sort_order: 80 },
  { code: 'classes.manage', module: 'classes', action: 'manage', label_ar: 'إدارة جدول الحصص', label_en: 'Manage class schedule', sort_order: 81 },
  { code: 'training.view', module: 'training', action: 'view', label_ar: 'عرض التدريب الخاص والتقدم', label_en: 'View PT and progress logs', sort_order: 82 },
  { code: 'training.manage', module: 'training', action: 'manage', label_ar: 'إدارة التدريب الخاص والتقدم', label_en: 'Manage PT and progress logs', sort_order: 83 },

  // ── الموظفون والأدوار ─────────────────────────────────────────────────
  { code: 'staff.view', module: 'staff', action: 'view', label_ar: 'عرض الموظفين ورواتبهم', label_en: 'View staff records', sort_order: 90 },
  { code: 'staff.directory', module: 'staff', action: 'directory', label_ar: 'دليل المدربين (أسماء فقط)', label_en: 'Trainer directory (names only)', sort_order: 91 },
  { code: 'staff.manage', module: 'staff', action: 'manage', label_ar: 'إضافة وتعديل وحذف الموظفين', label_en: 'Manage staff', sort_order: 92 },
  { code: 'hr.view', module: 'hr', action: 'view', label_ar: 'عرض شئون الموظفين', label_en: 'View HR', sort_order: 93 },
  { code: 'hr.manage', module: 'hr', action: 'manage', label_ar: 'إدارة شئون الموظفين والرواتب', label_en: 'Manage HR and payroll', sort_order: 94 },
  { code: 'roles.view', module: 'roles', action: 'view', label_ar: 'عرض الأدوار والصلاحيات', label_en: 'View roles and permissions', sort_order: 95 },
  { code: 'audit.view', module: 'audit', action: 'view', label_ar: 'عرض سجل الحركات', label_en: 'View audit log', sort_order: 97 },

  // ── التشغيل ───────────────────────────────────────────────────────────
  { code: 'settings.view', module: 'settings', action: 'view', label_ar: 'عرض إعدادات الصالة', label_en: 'View gym settings', sort_order: 100 },
  { code: 'settings.manage', module: 'settings', action: 'manage', label_ar: 'تعديل إعدادات الصالة', label_en: 'Manage gym settings', sort_order: 101 },
  { code: 'crm.view', module: 'crm', action: 'view', label_ar: 'عرض العملاء المحتملين', label_en: 'View leads', sort_order: 102 },
  { code: 'crm.manage', module: 'crm', action: 'manage', label_ar: 'إدارة العملاء المحتملين', label_en: 'Manage leads', sort_order: 103 },
  { code: 'notifications.view', module: 'notifications', action: 'view', label_ar: 'عرض الإشعارات', label_en: 'View notifications', sort_order: 104 },
  { code: 'notifications.send', module: 'notifications', action: 'send', label_ar: 'إرسال رسائل واتساب/إشعارات', label_en: 'Send notifications', sort_order: 105 },
  { code: 'marketing.manage', module: 'marketing', action: 'manage', label_ar: 'إدارة الحملات التسويقية', label_en: 'Manage marketing campaigns', sort_order: 106 },
  { code: 'loyalty.manage', module: 'loyalty', action: 'manage', label_ar: 'إدارة نقاط الولاء والمكافآت', label_en: 'Manage loyalty points and rewards', sort_order: 107 },

  // ── الحساب الشخصي ─────────────────────────────────────────────────────
  { code: 'shift.self', module: 'shift', action: 'self', label_ar: 'تسجيل حضوري وانصرافي', label_en: 'Clock my own shift', sort_order: 110 },
  { code: 'session.self', module: 'session', action: 'self', label_ar: 'إدارة جلساتي وأجهزتي', label_en: 'Manage my own sessions', sort_order: 111 },
  { code: 'portal.access', module: 'portal', action: 'access', label_ar: 'بوابة العضو', label_en: 'Member portal', sort_order: 112 },

  // ── عمليات خطيرة ──────────────────────────────────────────────────────
  { code: 'system.reset', module: 'system', action: 'reset', label_ar: 'تصفير بيانات الصالة', label_en: 'Reset gym data', sort_order: 121 },
];

export const ALL_PERMISSIONS: string[] = PERMISSIONS.map((p) => p.code);
const PERMISSION_SET = new Set(ALL_PERMISSIONS);

export function isKnownPermission(code: string): boolean {
  return PERMISSION_SET.has(code);
}

export const ROLES: RoleDef[] = [
  {
    code: 'manager',
    label_ar: 'صاحب / مدير الصالة',
    label_en: 'Owner / manager',
    description_ar: 'كل حاجة — الحساب المسؤول عن الصالة ولا يمكن تقييده.',
    description_en: 'Everything — the account that owns the gym, cannot be restricted.',
    is_staff: true,
    sort_order: 1,
  },
  {
    code: 'receptionist',
    label_ar: 'موظف استقبال',
    label_en: 'Receptionist',
    description_ar: 'الحضور والاشتراكات والتحصيل — بدون أرباح ولا تعديل أسعار الباقات ولا حذف.',
    description_en: 'Attendance, new subscriptions and collecting money — no profit figures, no plan prices, no deletions.',
    is_staff: true,
    sort_order: 2,
  },
  {
    code: 'coach',
    label_ar: 'مدرب',
    label_en: 'Coach',
    description_ar: 'أعضاؤه وحضورهم فقط.',
    description_en: 'Only their assigned members and their attendance.',
    is_staff: true,
    sort_order: 3,
  },
  {
    code: 'accountant',
    label_ar: 'محاسب',
    label_en: 'Accountant',
    description_ar: 'التقارير والماليات — بدون تسجيل حضور ولا بيع.',
    description_en: 'Reports and money — no attendance and no selling.',
    is_staff: true,
    sort_order: 4,
  },
  {
    code: 'member',
    label_ar: 'عضو',
    label_en: 'Member',
    description_ar: 'بوابة الأعضاء: ملفه واشتراكه وحضوره وحجزه للحصص.',
    description_en: 'Member portal: own profile, subscription, visits and class bookings.',
    is_staff: false,
    sort_order: 5,
  },
];

export const STAFF_ROLES: StaffRole[] = ['manager', 'receptionist', 'coach', 'accountant'];
export const ROLE_CODES: GymRole[] = ROLES.map((r) => r.code);

export function isGymRole(role: string): role is GymRole {
  return ROLE_CODES.includes(role as GymRole);
}

export function isStaffRole(role: string): role is StaffRole {
  return STAFF_ROLES.includes(role as StaffRole);
}

/**
 * Default permission bundle per role. `manager` is expanded to the full
 * catalog at read time so a newly added permission never silently skips the
 * owner.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<GymRole, string[]> = {
  manager: ALL_PERMISSIONS.filter((code) => code !== 'portal.access'),
  receptionist: [
    'members.view',
    'members.create',
    'members.edit',
    'members.stats',
    'members.detail',
    'attendance.checkin',
    'attendance.view',
    'attendance.quick_session',
    'subscriptions.view',
    'subscriptions.create',
    'payments.collect',
    'payments.view',
    'notifications.view',
    'plans.view',
    'products.view',
    'classes.view',
    'staff.directory',
    'shift.self',
    'session.self',
  ],
  coach: [
    'members.view',
    'attendance.view',
    'notifications.view',
    'session.self',
  ],
  accountant: [
    'reports.view',
    'reports.financial',
    'reports.sales',
    'finance.view',
    'finance.debts',
    'payments.view',
    'payments.void',
    'expenses.view',
    'expenses.manage',
    'subscriptions.view',
    'notifications.view',
    'plans.view',
    'products.view',
    'session.self',
  ],
  member: ['portal.access'],
};

export function defaultPermissionsFor(role: string): string[] {
  return isGymRole(role) ? DEFAULT_ROLE_PERMISSIONS[role] : [];
}

export function roleLabel(role: string): { ar: string; en: string } {
  const def = ROLES.find((r) => r.code === role);
  return { ar: def?.label_ar ?? role, en: def?.label_en ?? role };
}
