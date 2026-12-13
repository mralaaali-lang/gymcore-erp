import { useEffect, useMemo } from 'react';
import { formatDate } from '../../utils/date';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useApp } from '../../context/GymBrandContext';
import { useApiQuery } from '../../hooks/useApiQuery';
import { getSettings } from '../../services/api';
import type { NavItem, UserRole } from '../../types';
import {
  Layout as LayoutDashboard,
  Users,
  Package,
  ClipboardText as ClipboardCheck,
  ShoppingCart,
  Warehouse,
  Wallet,
  Clock,
  ChartBar as BarChart3,
  ChatText as MessageSquare,
  Gear as Settings,
  Database,
  Brain,
  Palette,
  Bell,
  Television as Tv,
  SignOut as LogOut,
  Sparkle as Sparkles,
  Receipt,
  MegaphoneSimple as Megaphone,
  GlobeSimple as Globe,
  Barbell as Dumbbell,
  Armchair,
  UserCircle as CircleUserRound,
  Question as HelpCircle,
  Code,
  CreditCard,
  Bank as Banknote,
  Percent,
  Target,
  CalendarDots as CalendarDays,
  UserGear as UserCog,
  DoorOpen,
  HandCoins,
  FileCsv as FileSpreadsheet,
  BellRinging as BellRing,
  type Icon as PhosphorIcon
} from '@phosphor-icons/react';

const iconMap: Record<string, PhosphorIcon> = {
  dashboard: LayoutDashboard,
  users: Users,
  package: Package,
  attendance: ClipboardCheck,
  products: ShoppingCart,
  inventory: Warehouse,
  finance: Wallet,
  shifts: Clock,
  reports: BarChart3,
  messages: MessageSquare,
  settings: Settings,
  database: Database,
  coach: Brain,
  branding: Palette,
  retention: Bell,
  notifications: Bell,
  leaderboard: Tv,
  invoices: Receipt,
  marketing: Megaphone,
  website: Globe,
  sales: ShoppingCart,
  gym: Dumbbell,
  reception: Armchair,
  account: CircleUserRound,
  help: HelpCircle,
  code: Code,
  subscriptions: CreditCard,
  expenses: Percent,
  cashbox: Banknote,
  crm: Target,
  team: UserCog,
  schedule: CalendarDays,
  analytics: BarChart3, // §34ح — sidebar entry for /admin/analytics
  // §35أ — new IA entries
  portal: DoorOpen,        // بوابة الأعضاء
  debts: HandCoins,        // ديون الأعضاء
  statements: FileSpreadsheet, // الشيتات
  alerts: BellRing,        // التنبيهات
  announcements: Megaphone, // الإعلانات
  coaches: Dumbbell,       // المدربون
};

const ROLE_BASE: Record<UserRole, string> = {
  'super-admin': '/super-admin',
  'gym-admin': '/admin',
  accountant: '/admin',
  'trainer': '/trainer',
  'reception': '/reception',
  'player': '/player',
};

interface SidebarProps {
  items: NavItem[];
}

interface NavGroup {
  title: string | null; // null → items rendered before any section header
  items: NavItem[];
}

/**
 * Group nav items by their `section` label, preserving both the order items
 * appear in and the order sections first appear. Items without a section land
 * in the leading ungrouped block (title = null).
 */
function groupNavItems(items: NavItem[]): NavGroup[] {
  const groups: NavGroup[] = [];
  const byTitle = new Map<string | null, NavGroup>();

  for (const item of items) {
    const title = item.section ?? null;
    let group = byTitle.get(title);
    if (!group) {
      group = { title, items: [] };
      byTitle.set(title, group);
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

const PLAN_LABEL: Record<string, string> = {
  basic: 'الانطلاق',
  professional: 'الاحتراف',
  premium: 'الاحتراف',
  enterprise: 'المؤسسات',
};

export default function Sidebar({ items }: SidebarProps) {
  const { isSidebarOpen, toggleSidebar, role, language, logout, gymProfile, can } = useApp();
  const { t } = useTranslation();
  const location = useLocation();
  const rtl = language === 'ar';

  // §35أ — mobile drawer lifecycle: the sidebar is permanent on desktop
  // (md:static) and an off-canvas drawer below md. It starts hidden on
  // phones regardless of the desktop default, and closes itself after any
  // navigation so a tapped link never leaves the drawer covering the page.
  useEffect(() => {
    if (window.innerWidth < 768 && isSidebarOpen) toggleSidebar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (window.innerWidth < 768 && isSidebarOpen) toggleSidebar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  // §33أ-تنظيف: the gym's own identity (name · today's date · plan) lives
  // here in the brand block — the dashboard no longer repeats it. Platform
  // sessions (no gym profile) keep the generic GymCore branding.
  const brandName = gymProfile?.name || 'GymCore';
  // لون البراند من الإعدادات (بيانات الصالة ← الشعار والهوية).
  // /api/settings على السيرفر manager-only (`requireRole('manager')`)، فأي
  // جلسة تانية بتجيب 401. في جلسة السوبر ادمن الـ 401 ده كان بيوقّع الفرع
  // بتاع api.ts (لا refresh token + الدور super-admin) → clearTokens +
  // إعادة توجيه قسوية لـ /login، يعني الدخول للمنصة بيرمي بره فورًا.
  // الطلب نفسه لسه بيطير في الصالات فقط، والبراند العام بيفضل fallback.
  const { data: brandSettings } = useApiQuery(['settings'], getSettings, {
    staleTime: 5 * 60_000,
    retry: false,
    enabled: role === 'gym-admin',
  });
  const brandColor = String(brandSettings?.data?.gym_brand_color || '#10b981');
  const brandNameEn = String(brandSettings?.data?.gym_name_en || '').trim();
  const displayBrand = !rtl && brandNameEn ? brandNameEn : brandName;
  // بوابة العضو: كود الباقة وتاريخ الإنشاء بيانات تشغيلية مالهاش معنى للعضو.
  const brandSub = role === 'player'
    ? t('sidebar.brandTagline')
    : gymProfile?.name
    ? [
        formatDate(new Date()),
        // اسم الباقة بالعربي بدل كودها: كان بيعرض «basic» في الشريط الجانبي
        // بينما باقي الشاشات بتقول «الانطلاق».
        gymProfile.plan_tier ? (PLAN_LABEL[gymProfile.plan_tier] ?? gymProfile.plan_tier) : null,
      ].filter(Boolean).join(' · ')
    : t('sidebar.brandTagline');

  // §36 — hide nav items whose module isn't in the gym's effective features
  // (plan modules ∪ live add-ons, via gym_effective_features in /auth/me).
  // When the features array is absent (platform session or older backend)
  // nothing is hidden — the server-side planGuard still 403s the writes.
  const feats = gymProfile?.features;
  const filteredItems = items.filter((item) =>
    item.roles.some((r) => r === role) &&
    (!item.permission || can(item.permission)) &&
    (!item.requiresFeatures ||
      !Array.isArray(feats) ||
      item.requiresFeatures.every((k) => feats.includes(k)))
  );

  const groups = useMemo(
    () => groupNavItems(filteredItems),
    [filteredItems]
  );

  // A route that is the parent of another route (/admin/cashbox vs
  // /admin/cashbox/shifts) must only light up on its own page — otherwise
  // NavLink's prefix matching highlights two items at once.
  const navPaths = filteredItems.map((i) => i.path.split('?')[0]);

  const renderItem = (item: NavItem) => {
    const IconComp = iconMap[item.icon] as PhosphorIcon | undefined;
    const hasChildRoute = navPaths.some((p) => p !== item.path.split('?')[0] && p.startsWith(item.path.split('?')[0] + '/'));

    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={hasChildRoute}
        title={item.label}
        className={({ isActive }) =>
          `group flex items-center gap-3 py-2.5 px-3 mx-2 rounded-xl transition-all duration-200 relative ${
            isActive
              ? 'text-nav-active-ink bg-nav-active font-bold'
              : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50 font-medium'
          }`
        }
      >
        {({ isActive }) => (
          <>
            {IconComp && (
              <IconComp
                size={18}
                strokeWidth={1.75}
                className={`shrink-0 transition-all duration-200 ${isActive ? 'text-nav-active-ink' : 'text-gray-400 group-hover:text-gray-600'}`}
              />
            )}
            <span className="text-[13px] leading-tight truncate">{item.label}</span>

            {item.premium && !item.badge && (
              <span className="ms-auto shrink-0 flex items-center justify-center w-[18px] h-[18px] rounded-md bg-amber-100 text-amber-600" title={item.label}><Sparkles size={11} weight="fill" /></span>
            )}
            {item.badge !== undefined && item.badge !== 0 && item.badge !== '0' && (
              typeof item.badge === 'number' ? (
                <span className="ms-auto shrink-0 flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold">
                  {item.badge}
                </span>
              ) : (
                <span className="ms-auto shrink-0 px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[9px] font-bold">
                  {item.badge}
                </span>
              )
            )}
          </>
        )}
      </NavLink>
    );
  };

  return (
    <>
      {/* Drawer backdrop — mobile only, tap to dismiss */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 md:hidden"
          onClick={toggleSidebar}
          aria-hidden="true"
        />
      )}
      {/* §35أ — Arabic RTL: drawer docks on the geometric RIGHT; English LTR:
          on the left. Desktop (md+) keeps the permanent in-flow column. */}
      <aside
        dir="rtl"
        className={`bg-white border-e border-gray-100 flex flex-col w-64 shrink-0 overflow-y-auto fixed inset-y-0 top-0 ${rtl ? 'right-0' : 'left-0'} z-50 md:static md:z-40 md:h-screen md:sticky md:start-0 md:translate-x-0 transition-transform duration-200 ${
          isSidebarOpen ? 'translate-x-0' : rtl ? 'translate-x-full' : '-translate-x-full'
        }`}
      >
      <div className="py-4 px-4 flex items-center gap-2.5 border-b border-gray-100 shrink-0">
        <NavLink to={role === 'accountant' ? '/admin/reports/financial' : `${ROLE_BASE[role]}/dashboard`} className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-lg shrink-0"
            style={{ background: `linear-gradient(135deg, ${brandColor}, ${brandColor}99)`, boxShadow: `0 8px 16px -4px ${brandColor}55` }}
          >
            {displayBrand.charAt(0)}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-gray-900 truncate">{displayBrand}</p>
            <p className="text-[10px] text-gray-400 truncate">{brandSub}</p>
          </div>
        </NavLink>
      </div>

      <nav className="flex-1 flex flex-col py-2">
        {groups.map((group) => (
          <div key={group.title ?? '__flat'} className="flex flex-col gap-0.5">
            {group.title && (
              <p className="px-4 pt-4 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 select-none">
                {group.title}
              </p>
            )}
            {group.items.map(renderItem)}
          </div>
        ))}
      </nav>

      <div className="p-2 border-t border-gray-100 mt-auto shrink-0">
        <button
          type="button"
          onClick={logout}
          title={t('sidebar.logout')}
          className="flex items-center gap-3 py-2.5 px-3 w-full rounded-xl text-[13px] font-medium text-gray-600 transition-all duration-200 hover:bg-red-50 hover:text-red-600 group"
        >
          <LogOut size={18} strokeWidth={1.75} className="text-gray-400 group-hover:text-red-500 transition-colors" />
          <span>{t('sidebar.logout')}</span>
        </button>
      </div>
      </aside>
    </>
  );
}
