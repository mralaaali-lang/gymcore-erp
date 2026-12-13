import { useMutation, useQueryClient } from '@tanstack/react-query';
import { askConfirm } from '../../components/shared/askConfirm';
import { CalendarCheck, X } from '@phosphor-icons/react';
import { useApiQuery } from '../../hooks/useApiQuery';
import { useApp } from '../../context/GymBrandContext';
import { useToast } from '../../context/ToastContext';
import { getMyBookings, cancelClassBooking } from '../../services/api';
import { formatDate } from '../../utils/date';
import { DashboardPage, Panel, EmptyState } from '../../components/dashboard';
import PageLoader from '../../components/shared/PageLoader';

/**
 * /player/bookings — «حجوزاتي».
 *
 * العضو كان بيشوف الحصة القادمة في لوحته وبس، ومكانش عنده مكان يلغي منه حجز.
 * القائمة دي من /api/classes/my-bookings (نفس اللي بيقرأه الداشبورد) والإلغاء
 * من /api/classes/cancel/:id، وبعد الإلغاء بنحدّث الكاش فورًا.
 */
interface BookingRow {
  id: string;
  status: string;
  booked_at: string;
  title: string;
  start_time: string;
  end_time: string;
  coach_name: string;
}

const STATUS_AR: Record<string, string> = {
  booked: 'محجوز',
  confirmed: 'مؤكد',
  cancelled: 'ملغي',
  attended: 'حضر',
  no_show: 'لم يحضر',
};

export default function MyBookings() {
  const { language } = useApp();
  const { showToast } = useToast();
  const qc = useQueryClient();
  const ar = language === 'ar';

  const { data, isLoading, isError } = useApiQuery(['player', 'my-bookings'], () => getMyBookings(), { staleTime: 30_000 });
  const rows = ((data as { data?: BookingRow[] })?.data ?? []) as BookingRow[];

  const cancel = useMutation({
    mutationFn: (id: string) => cancelClassBooking(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['player'] });
      showToast(ar ? 'تم إلغاء الحجز' : 'Booking cancelled', 'success');
    },
    onError: () => showToast(ar ? 'تعذّر إلغاء الحجز — جرّب تاني أو كلّم الاستقبال.' : 'Could not cancel the booking.', 'error'),
  });

  const time = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  return (
    <DashboardPage
      title={ar ? 'حجوزاتي' : 'My bookings'}
      subtitle={ar ? 'حصصك القادمة — تقدر تلغي الحجز من هنا' : 'Your upcoming classes — cancel from here'}
    >
      <Panel
        title={ar ? `الحصص القادمة (${rows.length})` : `Upcoming (${rows.length})`}
        icon={CalendarCheck}
        accent="sky"
      >
        {isLoading ? (
          <PageLoader variant="skeleton" rows={4} />
        ) : isError ? (
          <p className="text-sm text-red-500 text-center py-6">{ar ? 'تعذّر تحميل الحجوزات — جرّب تحديث الصفحة.' : 'Could not load bookings.'}</p>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            accent="sky"
            title={ar ? 'مفيش حجوزات قادمة' : 'No upcoming bookings'}
            description={ar ? 'لما تحجز حصة من الاستقبال أو التطبيق هتظهر هنا.' : 'Classes you book will show up here.'}
          />
        ) : (
          <div className="space-y-2.5">
            {rows.map((b) => (
              <div key={b.id} className="flex items-center gap-3 p-3 rounded-2xl border border-gray-100 hover:border-sky-200 transition-colors">
                <div className="w-14 shrink-0 text-center">
                  <p className="text-xs font-bold text-gray-500">{formatDate(b.start_time)}</p>
                  <p className="text-sm font-extrabold text-gray-900" dir="ltr">{time(b.start_time)}</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{b.title}</p>
                  <p className="text-xs text-gray-400 truncate">
                    {ar ? 'المدرب' : 'Coach'}: {b.coach_name} · {time(b.start_time)}–{time(b.end_time)}
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 shrink-0">
                  {ar ? (STATUS_AR[b.status] ?? b.status) : b.status}
                </span>
                <button
                  type="button"
                  onClick={async () => { if (await askConfirm({ title: ar ? 'إلغاء الحجز' : 'Cancel booking', message: ar ? 'إلغاء الحجز؟' : 'Cancel this booking?', danger: true, rtl: !!ar })) cancel.mutate(b.id); }}
                  disabled={cancel.isPending}
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5 hover:bg-red-100 disabled:opacity-50 min-h-[32px]"
                >
                  <X size={13} />{ar ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </DashboardPage>
  );
}
