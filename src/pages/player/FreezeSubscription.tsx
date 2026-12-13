import { useState } from 'react';
import { Snowflake, Warning } from '@phosphor-icons/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useApp } from '../../context/GymBrandContext';
import { useToast } from '../../context/ToastContext';
import { getMySubscription, requestFreeze, getMyFreezeRequest } from '../../services/api';
import { formatDate } from '../../utils/date';
import { DashboardPage, Panel } from '../../components/dashboard';
import PageLoader from '../../components/shared/PageLoader';

/**
 * /player/freeze — «تجميد الاشتراك».
 *
 * السيرفر كان فيه /api/subscriptions/freeze من زمان ومكانش له شاشة، فالعضو
 * كان لازم يروح الاستقبال. هنا: بيشوف اشتراكه الحالي، بيكتب عدد الأيام،
 * والسيرفر بيرد بالعربي لو تعدّى حد الصالة أو الاشتراك مجمّد أو مش نشط.
 */
export default function FreezeSubscription() {
  const { language } = useApp();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const ar = language === 'ar';
  const [days, setDays] = useState('7');
  // تأكيد داخلي بدل window.confirm: النافذة الأصلية بتتقفل لوحدها على بعض
  // المتصفحات/الأجهزة، والتأكيد ده بيبان في الصفحة نفسها وبيتقفل بالضغط.
  const [confirming, setConfirming] = useState(false);

  const { data, isLoading } = useApiQuery(['player', 'subscription'], () => getMySubscription(), { staleTime: 60_000 });
  // التجميد بموافقة الصالة: بنقرأ آخر طلب عشان الشاشة تقول واقف فين.
  const { data: reqData } = useApiQuery(['player', 'freeze-request'], () => getMyFreezeRequest(), { staleTime: 15_000 });
  const myRequest = (reqData as { data?: { status: string; requested_days: number; decision_note?: string | null } | null })?.data ?? null;
  const sub = (data as { data?: { id: string; plan_name: string; status: string; end_date: string; is_frozen?: boolean; freeze_end_date?: string; freeze_days_max?: number } | null })?.data ?? null;

  const maxDays = sub?.freeze_days_max ?? 30;

  const freeze = useMutation({
    mutationFn: () => requestFreeze({ subscription_id: sub!.id, freeze_days: Number(days) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['player'] });
      setConfirming(false);
      showToast(ar ? 'طلب التجميد اتبعت للصالة — التجميد مابيبدأش غير بعد الموافقة' : 'Request sent — the gym must approve it', 'success');
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      const arabic = typeof msg === 'string' && /[\u0600-\u06FF]/.test(msg);
      showToast(arabic ? (msg as string) : (ar ? 'تعذّر تجميد الاشتراك — كلّم الاستقبال.' : 'Could not freeze the subscription.'), 'error');
    },
  });

  const daysNum = Number(days);
  const canSubmit = Boolean(sub) && !sub?.is_frozen && daysNum > 0 && daysNum <= maxDays && !freeze.isPending;

  return (
    <DashboardPage
      title={ar ? 'تجميد الاشتراك' : 'Freeze subscription'}
      subtitle={ar ? 'اطلب تجميد من الصالة — بيبدأ بعد موافقتها' : 'Request a freeze — it starts once the gym approves'}
    >
      <Panel title={ar ? 'اشتراكك الحالي' : 'Your subscription'} icon={Snowflake} accent="cyan">
        {isLoading ? (
          <PageLoader variant="skeleton" rows={3} />
        ) : !sub ? (
          <p className="text-sm text-gray-500 text-center py-6">{ar ? 'مفيش اشتراك نشط على حسابك — كلّم الاستقبال.' : 'No active subscription on your account.'}</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">{ar ? 'الخطة' : 'Plan'}</p>
                <p className="text-sm font-bold text-gray-900">{sub.plan_name}</p>
              </div>
              <div className="rounded-2xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">{ar ? 'بتنتهي' : 'Ends'}</p>
                <p className="text-sm font-bold text-gray-900" dir="ltr">{formatDate(sub.end_date)}</p>
              </div>
              <div className="rounded-2xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">{ar ? 'الحالة' : 'Status'}</p>
                <p className={`text-sm font-bold ${sub.is_frozen || sub.status === 'frozen' ? 'text-cyan-700' : 'text-emerald-700'}`}>
                  {sub.is_frozen || sub.status === 'frozen'
                    ? (ar ? `مجمّد${sub.freeze_end_date ? ` لحد ${formatDate(sub.freeze_end_date)}` : ''}` : 'Frozen')
                    : (ar ? 'نشط' : 'Active')}
                </p>
              </div>
            </div>

            {myRequest && myRequest.status === 'pending' && (
              <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
                {ar
                  ? `فيه طلب تجميد ${myRequest.requested_days} يوم مستني موافقة الصالة. التجميد مابيبدأش غير لما الصالة توافق.`
                  : `A ${myRequest.requested_days}-day freeze request is waiting for gym approval.`}
              </p>
            )}
            {myRequest && myRequest.status === 'rejected' && (
              <p className="text-sm text-rose-900 bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3">
                {ar
                  ? `الصالة رفضت طلب التجميد${myRequest.decision_note ? `: ${myRequest.decision_note}` : '.'}`
                  : 'The gym declined your freeze request.'}
              </p>
            )}
            {sub.is_frozen || sub.status === 'frozen' ? (
              <p className="text-sm text-cyan-800 bg-cyan-50 border border-cyan-200 rounded-2xl px-4 py-3">
                {ar ? 'الاشتراك مجمّد حاليًا. التجميد بيتفك تلقائيًا في التاريخ اللي فوق، أو من الاستقبال.' : 'Your subscription is frozen. It resumes automatically on the date above.'}
              </p>
            ) : (
              <div className="space-y-3">
                <label className="block text-sm font-semibold text-gray-700">
                  {ar ? `عدد أيام التجميد (الحد الأقصى ${maxDays} يوم)` : `Freeze days (max ${maxDays})`}
                </label>
                <input
                  type="number" min={1} max={maxDays} value={days}
                  onChange={(e) => setDays(e.target.value)}
                  className="w-full max-w-[180px] min-h-[48px] rounded-xl border border-gray-200 px-3 text-base"
                  dir="ltr"
                />
                {daysNum > maxDays && (
                  <p className="flex items-center gap-1.5 text-sm text-red-600">
                    <Warning size={15} />{ar ? `الحد الأقصى ${maxDays} يوم — قلّل العدد.` : `Max is ${maxDays} days.`}
                  </p>
                )}
                <p className="text-xs text-gray-500">
                  {ar
                    ? 'الطلب بيروح للصالة للموافقة. لو وافقت، أيام التجميد بتتضاف على تاريخ الانتهاء حسب إعداد الصالة.'
                    : 'The request goes to the gym. If approved, the days are added per the gym setting.'}
                </p>
                {myRequest?.status === 'pending' ? (
                  <p className="text-sm font-semibold text-amber-800">
                    {ar ? 'طلبك مستني الموافقة — مش محتاج تعمل حاجة تانية.' : 'Waiting for approval.'}
                  </p>
                ) : confirming ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-cyan-200 bg-cyan-50 px-4 py-3">
                    <span className="text-sm font-semibold text-cyan-900">
                      {ar ? `تبعت طلب تجميد ${daysNum} يوم للصالة؟` : `Send a ${daysNum}-day freeze request?`}
                    </span>
                    <button
                      type="button"
                      onClick={() => { freeze.mutate(); setConfirming(false); }}
                      disabled={freeze.isPending}
                      className="inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-bold px-4 py-2.5 rounded-xl disabled:opacity-50 min-h-[44px]"
                    >
                      <Snowflake size={15} />{freeze.isPending ? (ar ? 'جارٍ الإرسال…' : 'Sending…') : (ar ? 'ابعت الطلب' : 'Send request')}
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} className="text-sm font-semibold text-gray-600 px-3 py-2.5 min-h-[44px]">
                      {ar ? 'إلغاء' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirming(true)}
                    disabled={!canSubmit}
                    className="inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-bold px-6 py-3 rounded-2xl disabled:opacity-50 min-h-[48px]"
                  >
                    <Snowflake size={16} />{ar ? 'اطلب تجميد الاشتراك' : 'Request freeze'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Panel>
    </DashboardPage>
  );
}
