import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Snowflake, Check, X } from '@phosphor-icons/react';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useApp } from '../../context/GymBrandContext';
import { useToast } from '../../context/ToastContext';
import { listFreezeRequests, approveFreezeRequest, rejectFreezeRequest } from '../../services/api';
import { formatDate } from '../../utils/date';
import { DashboardPage, Panel, EmptyState } from '../../components/dashboard';
import PageLoader from '../../components/shared/PageLoader';

/**
 * /admin/freeze-requests — طلبات تجميد الاشتراكات.
 *
 * قرار علاء (13 ديسمبر): العضو مايجمّدش لوحده؛ بيعمل طلب والصالة توافق أو
 * ترفض. الموافقة بتنفّذ التجميد فعلًا (وتمدد تاريخ الانتهاء حسب إعداد
 * الصالة)، والرفض بيسيب الاشتراك زي ما هو — والاتنين متسجلين في التدقيق.
 */
export default function FreezeRequestsPage() {
  const { language } = useApp();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const ar = language === 'ar';

  const { data, isLoading, isError } = useApiQuery(['freeze-requests'], () => listFreezeRequests('pending'), { staleTime: 15_000 });
  const rows = ((data as { data?: { id: string; requested_days: number; member_name: string; member_phone?: string | null; member_note?: string | null; created_at: string; subscription_end?: string }[] })?.data ?? []);

  const done = (msg: string) => {
    qc.invalidateQueries({ queryKey: ['freeze-requests'] });
    qc.invalidateQueries({ queryKey: ['subscriptions'] });
    showToast(msg, 'success');
  };

  const approve = useMutation({
    mutationFn: (p: { id: string; code?: string }) => approveFreezeRequest(p.id, p.code),
    onSuccess: () => done(ar ? 'تمت الموافقة وتجميد الاشتراك' : 'Approved — subscription frozen'),
    onError: (e: unknown) => {
      const msg = (e as { response?: { data?: { error?: string } } })?.response?.data?.error;
      showToast(msg || (ar ? 'تعذّرت الموافقة' : 'Could not approve'), 'error');
    },
  });

  const reject = useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => rejectFreezeRequest(id, note),
    onSuccess: () => done(ar ? 'تم رفض الطلب' : 'Request rejected'),
    onError: () => showToast(ar ? 'تعذّر الرفض' : 'Could not reject', 'error'),
  });

  return (
    <DashboardPage
      title={ar ? 'طلبات التجميد' : 'Freeze requests'}
      subtitle={ar ? 'موافقة الصالة مطلوبة قبل تنفيذ أي تجميد' : 'The gym approves before any freeze applies'}
    >
      <Panel title={ar ? `مستنية الموافقة (${rows.length})` : `Pending (${rows.length})`} icon={Snowflake} accent="cyan">
        {isLoading ? (
          <PageLoader variant="skeleton" rows={3} />
        ) : isError ? (
          <p className="text-sm text-red-500 text-center py-6">{ar ? 'تعذّر تحميل الطلبات' : 'Could not load requests'}</p>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Snowflake}
            accent="cyan"
            title={ar ? 'مفيش طلبات تجميد' : 'No freeze requests'}
            description={ar ? 'طلبات الأعضاء هتظهر هنا للموافقة أو الرفض.' : 'Member requests appear here.'}
          />
        ) : (
          <div className="space-y-2.5">
            {rows.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3 p-3 rounded-2xl border border-cyan-100 bg-cyan-50/30">
                <div className="flex-1 min-w-[180px]">
                  <p className="text-sm font-bold text-gray-900">{r.member_name}</p>
                  <p className="text-xs text-gray-500" dir="ltr">{r.member_phone || '—'}</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {ar ? 'طلب' : 'Asked'} {r.requested_days} {ar ? 'يوم' : 'days'} · {formatDate(r.created_at)}
                    {r.subscription_end ? ` · ${ar ? 'ينتهي' : 'ends'} ${formatDate(r.subscription_end)}` : ''}
                  </p>
                  {r.member_note && <p className="text-xs text-gray-600 mt-1">{r.member_note}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={approve.isPending || reject.isPending}
                    onClick={() => {
                      // A freeze extends the contract for free, so anyone but the
                      // owner needs the approval code when one is configured.
                      const code = window.prompt(
                        ar ? 'كود موافقة المالك (سيبه فاضي لو مش مفعّل)' : 'Owner approval code (leave empty if not set)',
                        '',
                      ) ?? '';
                      approve.mutate({ id: r.id, code: code.trim() || undefined });
                    }}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl disabled:opacity-50 min-h-[40px]"
                  >
                    <Check size={14} />{ar ? 'موافقة وتجميد' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    disabled={approve.isPending || reject.isPending}
                    onClick={() => {
                      const note = window.prompt(ar ? 'سبب الرفض (اختياري)' : 'Reason (optional)') ?? undefined;
                      reject.mutate({ id: r.id, note });
                    }}
                    className="inline-flex items-center gap-1.5 bg-white border border-rose-200 text-rose-700 text-xs font-bold px-3 py-2 rounded-xl hover:bg-rose-50 disabled:opacity-50 min-h-[40px]"
                  >
                    <X size={14} />{ar ? 'رفض' : 'Reject'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </DashboardPage>
  );
}
