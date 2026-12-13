import DateField from '../../components/ui/DateField';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Users, Receipt, FileText, Plus, DownloadSimple } from '@phosphor-icons/react';
import { useApp } from '../../context/GymBrandContext';
import { useApiQuery } from '../../hooks/useApiQuery';
import {
  getPlatformGym, listContracts, listInvoices, setPlatformGymActive, downloadInvoicesCsv,
} from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Panel, StatCard } from '../../components/dashboard';
import Spinner from '../../components/ui/Spinner';
import { formatDate } from '../../utils/date';
import ManualInvoiceModal from '../../components/shared/ManualInvoiceModal';

/**
 * صفحة تفاصيل الصالة — مكان واحد لمن يفتح صالة من دليل الصالات ويسأل:
 * مين الأعضاء، إيه فواتيرها، إيه تاريخ عقودها، وبوصل استهلاكها إيه.
 * قبل كده كل دي كانت متفرقة على شاشات المنصة أو غير متاحة أصلًا.
 */
const TABS = ['overview', 'invoices', 'contracts'] as const;

/** حالات الفواتير بالعربي — الحالة الخام من القاعدة ما تظهرش للمستخدم. */
const INVOICE_STATUS_AR: Record<string, string> = {
  pending: 'معلّقة',
  paid: 'مسددة',
  partial: 'مدفوعة جزئيًا',
  overdue: 'متأخرة',
  cancelled: 'ملغاة',
  refunded: 'مرتجعة',
};
type Tab = (typeof TABS)[number];

export default function TenantDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { language } = useApp();
  const rtl = language === 'ar';
  const [tab, setTab] = useState<Tab>('overview');
  const [suspending, setSuspending] = useState(false);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [exportingInvoices, setExportingInvoices] = useState(false);
  const [reason, setReason] = useState('');
  const [until, setUntil] = useState('');
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data: gymRes, isLoading } = useApiQuery(
    ['platform', 'gym', id],
    () => getPlatformGym(id),
    { enabled: !!id, staleTime: 30_000 }
  );
  const { data: invoicesRes } = useApiQuery(
    ['platform', 'gym', id, 'invoices'],
    () => listInvoices({ gym_id: id, limit: 50 }),
    { enabled: !!id, staleTime: 30_000 }
  );
  const { data: contractsRes } = useApiQuery(
    ['platform', 'gym', id, 'contracts'],
    () => listContracts({ gym_id: id }),
    { enabled: !!id, staleTime: 30_000 }
  );

  const gym = gymRes?.data;
  const invoices = invoicesRes?.data ?? [];
  const contracts = contractsRes?.data ?? [];

  const t = (ar: string, en: string) => (rtl ? ar : en);

  const toggleActive = useMutation({
    mutationFn: (payload: { is_active: boolean; reason?: string; until?: string }) =>
      setPlatformGymActive(id, payload.is_active, { reason: payload.reason, until: payload.until }),
    onSuccess: (_res, payload) => {
      queryClient.invalidateQueries({ queryKey: ['platform', 'gym', id] });
      queryClient.invalidateQueries({ queryKey: ['platform', 'gyms'] });
      setSuspending(false);
      setReason('');
      setUntil('');
      showToast(
        payload.is_active ? t('الصالة اتفعّلت.', 'Gym reactivated.') : t('الصالة اتعلّقت.', 'Gym suspended.'),
        'success'
      );
    },
    onError: (error: unknown) => {
      const message =
        (error as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        t('مش قادر أكمّل العملية.', 'Could not complete the action.');
      showToast(message, 'error');
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!gym) {
    return (
      <Panel className="p-6">
        <p className="text-sm text-on-surface-variant">{t('الصالة مش موجودة.', 'Gym not found.')}</p>
        <button
          type="button"
          onClick={() => navigate('/super-admin/tenants')}
          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
        >
          <ArrowRight size={16} className={rtl ? '' : 'rotate-180'} />
          {t('رجوع لدليل الصالات', 'Back to tenants')}
        </button>
      </Panel>
    );
  }

  const invoicesTotal = invoices.reduce((sum, inv) => sum + Number(inv.total_amount ?? 0), 0);
  const openInvoices = invoices.filter((inv) => inv.status !== 'paid' && inv.status !== 'cancelled').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/super-admin/tenants')}
            aria-label={t('رجوع', 'Back')}
            className="w-9 h-9 rounded-xl border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-on-surface"
          >
            <ArrowRight size={16} className={rtl ? '' : 'rotate-180'} />
          </button>
          <div>
            <h2 className="text-lg font-bold text-on-surface">{gym.name}</h2>
            <p className="text-xs text-on-surface-variant" dir="ltr">{gym.subdomain}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              gym.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
            }`}
          >
            {gym.is_active ? t('نشطة', 'Active') : t('موقوفة', 'Suspended')}
          </span>
          <button
            type="button"
            onClick={() => {
              if (gym.is_active) setSuspending(true);
              else toggleActive.mutate({ is_active: true });
            }}
            disabled={toggleActive.isPending}
            className={`px-4 py-2 rounded-xl text-sm font-bold transition-colors disabled:opacity-50 ${
              gym.is_active
                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {gym.is_active ? t('تعليق الصالة', 'Suspend gym') : t('تفعيل الصالة', 'Reactivate gym')}
          </button>
        </div>
      </div>

      {!gym.is_active && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800">
          <p className="font-bold">{t('الصالة موقوفة', 'Gym suspended')}</p>
          {gym.suspension_reason && <p className="mt-1">{t('السبب', 'Reason')}: {gym.suspension_reason}</p>}
          {gym.suspended_until && (
            <p className="mt-1">{t('حتى', 'Until')}: {formatDate(gym.suspended_until)}</p>
          )}
        </div>
      )}

      {suspending && (
        <div className="rounded-2xl border border-outline-variant bg-surface-container-low p-4 space-y-3">
          <p className="text-sm font-bold text-on-surface">{t('سبب تعليق الصالة', 'Why is this gym being suspended?')}</p>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('مثال: عدم سداد فاتورة أكتوبر', 'e.g. unpaid October invoice')}
            className="w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-sm"
          />
          <label className="block text-xs text-on-surface-variant">
            {t('التعليق ينتهي في (اختياري)', 'Suspension ends on (optional)')}
            <DateField
              value={until}
              onChange={(e) => setUntil(e.target.value)}
              className="mt-1 w-full h-10 px-3 rounded-lg border border-outline-variant bg-surface text-sm"
            />
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!reason.trim() || toggleActive.isPending}
              onClick={() => toggleActive.mutate({ is_active: false, reason: reason.trim(), until: until || undefined })}
              className="px-4 py-2 rounded-xl text-sm font-bold bg-rose-600 text-white disabled:opacity-50"
            >
              {t('تأكيد التعليق', 'Confirm suspension')}
            </button>
            <button
              type="button"
              onClick={() => { setSuspending(false); setReason(''); setUntil(''); }}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-on-surface-variant"
            >
              {t('إلغاء', 'Cancel')}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Users} label={t('الأعضاء النشطون', 'Active members')} value={gym.active_members_count ?? 0} accent="emerald" />
        <StatCard icon={Users} label={t('الموظفون النشطون', 'Active staff')} value={gym.active_staff_count ?? 0} accent="sky" />
        <StatCard icon={Receipt} label={t('فواتير غير مسددة', 'Open invoices')} value={openInvoices} accent={openInvoices > 0 ? 'amber' : 'emerald'} />
        <StatCard icon={FileText} label={t('عقود', 'Contracts')} value={contracts.length} accent="violet" />
      </div>

      <div className="flex gap-2 border-b border-outline-variant">
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === key ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {key === 'overview' ? t('نظرة عامة', 'Overview') : key === 'invoices' ? t('الفواتير', 'Invoices') : t('العقود', 'Contracts')}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Panel className="p-5 space-y-4">
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            {[
              [t('الباقة', 'Plan'), gym.plan_name || gym.plan_tier || '—'],
              [t('تاريخ الإنشاء', 'Created'), gym.created_at ? formatDate(gym.created_at) : '—'],
              [t('انتهاء الاشتراك', 'Subscription ends'), gym.subscription_expires_at ? formatDate(gym.subscription_expires_at) : '—'],
              [t('المدير', 'Owner'), gym.owner_full_name || '—'],
              [t('بريد المدير', 'Owner email'), gym.owner_email || '—'],
              [t('الهاتف', 'Phone'), gym.phone || '—'],
              [t('العملة', 'Currency'), gym.currency || '—'],
              [t('المنطقة الزمنية', 'Timezone'), gym.timezone || '—'],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between gap-3 border-b border-outline-variant/60 pb-2">
                <dt className="text-on-surface-variant">{label}</dt>
                <dd className="font-semibold text-on-surface text-end" dir="auto">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-on-surface-variant">
            {t('إجمالي فواتير الصالة', 'Invoices total')}: {invoicesTotal.toFixed(2)} {gym.currency || ''}
          </p>
        </Panel>
      )}

      {tab === 'invoices' && (
        <Panel className="p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/60 p-3">
            <span className="text-xs font-semibold text-on-surface-variant">
              {t(`${invoices.length} فاتورة`, `${invoices.length} invoice(s)`)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setInvoiceModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white"
              >
                <Plus size={14} />
                {t('فاتورة جديدة', 'New invoice')}
              </button>
              <button
                type="button"
                disabled={exportingInvoices || invoices.length === 0}
                onClick={async () => {
                  setExportingInvoices(true);
                  try {
                    await downloadInvoicesCsv({ gym_id: id });
                    showToast(t('تم تنزيل ملف الفواتير', 'Invoice file downloaded'), 'success');
                  } catch {
                    showToast(t('فشل التصدير', 'Export failed'), 'error');
                  } finally {
                    setExportingInvoices(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant px-3 py-2 text-xs font-semibold text-on-surface-variant disabled:opacity-50"
              >
                <DownloadSimple size={14} />
                {exportingInvoices ? t('جاري التصدير...', 'Exporting...') : t('تصدير CSV', 'Export CSV')}
              </button>
            </div>
          </div>
          {invoices.length === 0 ? (
            <p className="p-6 text-sm text-on-surface-variant">{t('مفيش فواتير للصالة دي.', 'No invoices for this gym.')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="text-start p-3">{t('الفاتورة', 'Invoice')}</th>
                    <th className="text-start p-3">{t('الفترة', 'Period')}</th>
                    <th className="text-start p-3">{t('قبل الضريبة', 'Subtotal')}</th>
                    <th className="text-start p-3">{t('الضريبة', 'VAT')}</th>
                    <th className="text-start p-3">{t('الإجمالي', 'Total')}</th>
                    <th className="text-start p-3">{t('الحالة', 'Status')}</th>
                    <th className="text-start p-3">{t('الاستحقاق', 'Due')}</th>
                    <th className="text-start p-3">{t('تاريخ الدفع', 'Paid at')}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="border-t border-outline-variant/60">
                      <td className="p-3">
                        <div className="font-mono text-xs font-semibold" dir="ltr">{inv.invoice_number}</div>
                        <div className="text-[11px] text-on-surface-variant">
                          {inv.source === 'manual' ? t('يدوية', 'Manual') : inv.plan_name || '—'}
                        </div>
                      </td>
                      <td className="p-3" dir="ltr">
                        {formatDate(inv.billing_period_start)} → {formatDate(inv.billing_period_end)}
                      </td>
                      <td className="p-3 font-mono" dir="ltr">{Number(inv.base_amount ?? 0).toFixed(2)}</td>
                      <td className="p-3 font-mono text-on-surface-variant" dir="ltr">{Number(inv.tax_amount ?? 0).toFixed(2)}</td>
                      <td className="p-3 font-mono font-semibold" dir="ltr">
                        {Number(inv.total_amount ?? 0).toFixed(2)} {inv.currency}
                      </td>
                      <td className="p-3">{INVOICE_STATUS_AR[inv.status] ?? inv.status}</td>
                      <td className="p-3" dir="ltr">{inv.due_date ? formatDate(inv.due_date) : '—'}</td>
                      <td className="p-3" dir="ltr">{inv.paid_at ? formatDate(inv.paid_at) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === 'contracts' && (
        <Panel className="p-0 overflow-hidden">
          {contracts.length === 0 ? (
            <p className="p-6 text-sm text-on-surface-variant">{t('مفيش عقود مسجّلة للصالة دي.', 'No contracts recorded for this gym.')}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th className="text-start p-3">{t('يبدأ', 'Starts')}</th>
                  <th className="text-start p-3">{t('التجديد', 'Renews')}</th>
                  <th className="text-start p-3">{t('السعر', 'Price')}</th>
                  <th className="text-start p-3">{t('الحالة', 'Status')}</th>
                </tr>
              </thead>
              <tbody>
                {contracts.map((c) => (
                  <tr key={c.id} className="border-t border-outline-variant/60">
                    <td className="p-3">{formatDate(c.start_date)}</td>
                    <td className="p-3">{c.renewal_date ? formatDate(c.renewal_date) : '—'}</td>
                    <td className="p-3">{Number(c.price ?? 0).toFixed(2)} {c.currency}</td>
                    <td className="p-3">{c.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      )}

      <ManualInvoiceModal
        open={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        rtl={rtl}
        gyms={[{ id, name: gym?.name ?? '', currency: gym?.currency }]}
        presetGymId={id}
      />
    </div>
  );
}
