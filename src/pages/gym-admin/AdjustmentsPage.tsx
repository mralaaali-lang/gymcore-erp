import { useState } from 'react';
import { askConfirm } from '../../components/shared/askConfirm';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Plus, Trash as Trash2, Bank as Banknote } from '@phosphor-icons/react';
import { useApp } from '../../context/GymBrandContext';
import { useToast } from '../../context/ToastContext';
import { useApiQuery } from '../../hooks/useApiQuery';
import { formatMoney } from '../../utils/currency';
import { fmtNum } from '../../utils/date';
import {
  listAdjustments, createAdjustment, deleteAdjustment, repayAdvance,
  listStaff, type AdjustmentRow, type StaffData,
} from '../../services/api';
import { StatCard, Panel, EmptyState } from '../../components/dashboard';
import { StaffAvatar } from './HrMainPage';
import DataTable, { type TableColumn } from '../../components/ui/DataTable';
import Modal from '../../components/shared/Modal';
import { SkeletonTable } from '../../components/shared/Skeleton';

// ====================================================================
// المكافآت والخصومات (/admin/hr/adjustments) — 3 أنواع على الراتب:
// مكافأة (+) وخصم (−) وسلفة (دين يُسترد بالتقسيط عبر المسير + سداد يدوي).
// تُقفل مع مسير الشهر: تُحتسب في صافي المسير المعتمد لذلك الشهر.
// الإضافة أيضًا من صف الموظف (⋯ ← حركة راتب) لا من هنا فقط.
// ====================================================================

const KIND_AR = { bonus: 'مكافأة', deduction: 'خصم', advance: 'سلفة' } as const;
const inputCls =
  'w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none';

export default function AdjustmentsPage() {
  const { language, gymProfile } = useApp();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const rtl = language === 'ar';
  const money = (v: unknown) => formatMoney(Number(v || 0), gymProfile?.currency);
  const [params] = useSearchParams();
  const preStaff = params.get('staff') || '';

  const monthNow = new Date().toISOString().slice(0, 7);
  const [draftMonth, setDraftMonth] = useState(monthNow);
  const [draftKind, setDraftKind] = useState('');
  const [draftQ, setDraftQ] = useState('');
  const [applied, setApplied] = useState({ month: monthNow, kind: '', q: '' });

  const [showForm, setShowForm] = useState(preStaff !== '');
  const [fStaff, setFStaff] = useState(preStaff);
  const [fKind, setFKind] = useState('bonus');
  const [fAmount, setFAmount] = useState('');
  const [fInst, setFInst] = useState('');
  const [fReason, setFReason] = useState('');
  const [repayId, setRepayId] = useState<string | null>(null);
  const [repayAmt, setRepayAmt] = useState('');

  const { data, isLoading } = useApiQuery(
    ['hr', 'adjustments', applied.month, applied.kind, applied.q],
    () => listAdjustments({ month: applied.month, kind: applied.kind || undefined, q: applied.q || undefined }),
    { staleTime: 30_000 },
  );
  const rows = data?.data ?? [];
  const stats = data?.stats;

  const { data: staffRes } = useApiQuery(['staff'], listStaff, { staleTime: 60_000 });
  const staff = ((staffRes?.data ?? []) as StaffData[]).filter((s) => s.is_active);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['hr', 'adjustments'] });
    queryClient.invalidateQueries({ queryKey: ['hr', 'payroll'] });
  };

  const create = useMutation({
    mutationFn: () => createAdjustment({
      staff_user_id: fStaff, kind: fKind, amount: Number(fAmount),
      installment: fKind === 'advance' && fInst.trim() !== '' ? Number(fInst) : null,
      month: applied.month, reason: fReason.trim() || undefined,
    }),
    onSuccess: () => {
      invalidate(); setShowForm(false);
      setFStaff(''); setFKind('bonus'); setFAmount(''); setFInst(''); setFReason('');
      showToast(rtl ? 'تمت الإضافة' : 'Added', 'success');
    },
    onError: (e) => showToast((e as { response?: { data?: { error?: string } } })?.response?.data?.error || (rtl ? 'فشل' : 'Failed'), 'error'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteAdjustment(id),
    onSuccess: () => { invalidate(); showToast(rtl ? 'تم الحذف' : 'Deleted', 'success'); },
    onError: () => showToast(rtl ? 'فشل الحذف' : 'Delete failed', 'error'),
  });

  const repay = useMutation({
    mutationFn: () => repayAdvance(repayId!, Number(repayAmt)),
    onSuccess: () => {
      invalidate(); setRepayId(null); setRepayAmt('');
      showToast(rtl ? 'تم تسجيل السداد' : 'Repayment recorded', 'success');
    },
    onError: () => showToast(rtl ? 'فشل' : 'Failed', 'error'),
  });

  // موجة 4 / دفعة أ — بلا `sortable`: `/api/hr/adjustments` ما بيقبلش sort/order
  // (شهر + نوع + بحث بس)، فرأس مضغوط كان هيرتّب الصفوف المحمّولة ويسيب باقي
  // السجل في محله — نفس قاعدة جدول المدفوعات.
  const columns: TableColumn<AdjustmentRow>[] = [
    {
      id: 'staff_name',
      label: rtl ? 'الموظف' : 'Staff',
      value: (r) => r.staff_name,
      cell: (r) => (
        <div className="flex items-center gap-2">
          <StaffAvatar name={r.staff_name || '?'} size="w-8 h-8 text-xs" />
          <span className="font-medium whitespace-nowrap">{r.staff_name || '—'}</span>
        </div>
      ),
    },
    {
      id: 'kind',
      label: rtl ? 'النوع' : 'Kind',
      value: (r) => r.kind,
      cell: (r) => (
        <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
          r.kind === 'bonus' ? 'bg-emerald-50 text-emerald-700' : r.kind === 'deduction' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'
        }`}>
          {KIND_AR[r.kind]}
        </span>
      ),
    },
    {
      id: 'amount',
      label: rtl ? 'المبلغ' : 'Amount',
      numeric: true,
      value: (r) => (r.kind === 'deduction' ? -Number(r.amount) : Number(r.amount)),
      cell: (r) => (
        <span className={`tabular-nums font-bold whitespace-nowrap ${r.kind === 'deduction' ? 'text-red-600' : 'text-emerald-600'}`}>
          {r.kind === 'deduction' ? '-' : '+'}{money(r.amount)}
        </span>
      ),
    },
    {
      id: 'repaid',
      label: rtl ? 'مسدد/متبقي' : 'Paid/Rest',
      numeric: true,
      value: (r) => (r.kind === 'advance' ? Number(r.outstanding) : null),
      cell: (r) =>
        r.kind === 'advance' ? (
          <span className="flex items-center justify-end gap-2 text-xs tabular-nums text-gray-500">
            {money(r.repaid)} / {money(r.outstanding)}
            {r.outstanding > 0 && (
              <button
                type="button"
                onClick={() => { setRepayId(r.id); setRepayAmt(''); }}
                className="inline-flex items-center min-h-[44px] px-2 rounded-shell text-emerald-600 font-bold hover:underline"
              >
                {rtl ? 'سداد' : 'Repay'}
              </button>
            )}
          </span>
        ) : (
          <span>—</span>
        ),
    },
    {
      id: 'reason',
      label: rtl ? 'السبب' : 'Reason',
      value: (r) => r.reason,
      cell: (r) => (
        <span className="block max-w-[220px] truncate text-table-head" title={r.reason || undefined}>
          {r.reason || '—'}
        </span>
      ),
    },
    {
      id: 'actions',
      header: rtl ? 'حذف' : 'Delete',
      cell: (r) => (
        <button
          type="button"
          onClick={async () => { if (await askConfirm({ title: rtl ? 'حذف الحركة' : 'Delete', message: rtl ? 'حذف الحركة؟' : 'Delete?', danger: true, rtl })) remove.mutate(r.id); }}
          aria-label={rtl ? 'حذف الحركة' : 'Delete entry'}
          className="min-h-[44px] w-11 inline-flex items-center justify-center rounded-xl text-red-500 hover:bg-red-50"
        >
          <Trash2 size={15} />
        </button>
      ),
    },
  ];

  return (
    <div dir={rtl ? 'rtl' : 'ltr'} className="bg-gray-50 min-h-screen -m-6 p-6">
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h1 className="text-xl font-extrabold text-gray-900">{rtl ? 'المكافآت والخصومات' : 'Bonuses & deductions'}</h1>
          <div className="flex gap-2">
            <button type="button" onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-white bg-orange-500 hover:bg-orange-600 rounded-2xl px-4 py-2.5 min-h-[44px]">
              <Plus size={16} />{rtl ? 'إضافة' : 'Add'}
            </button>
            <button type="button" onClick={() => navigate('/admin/hr')}
              className="inline-flex items-center gap-1.5 bg-white border border-gray-200 text-gray-700 text-sm font-bold px-4 py-2.5 rounded-2xl hover:bg-gray-50 min-h-[44px]">
              <ArrowRight size={16} className={rtl ? '' : 'rotate-180'} />
              {rtl ? 'رجوع' : 'Back'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-5">
          <StatCard icon={Banknote} label={rtl ? 'المكافآت' : 'Bonuses'} value={money(stats?.bonus ?? 0)} accent="emerald" />
          <StatCard icon={Banknote} label={rtl ? 'الخصومات' : 'Deductions'} value={money(stats?.deductions ?? 0)} accent="rose" />
          <StatCard icon={Banknote} label={rtl ? 'السلف' : 'Advances'} value={money(stats?.advances ?? 0)} accent="amber" />
        </div>

        <Panel title={rtl ? 'الفلاتر' : 'Filters'}>
          <div className="flex flex-wrap items-end gap-3">
            <input type="month" value={draftMonth} onChange={(e) => setDraftMonth(e.target.value)}
              className="h-11 px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none" />
            <select value={draftKind} onChange={(e) => setDraftKind(e.target.value)} className="h-11 px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none">
              <option value="">{rtl ? 'النوع: الكل' : 'All kinds'}</option>
              <option value="bonus">{rtl ? 'مكافأة' : 'Bonus'}</option>
              <option value="deduction">{rtl ? 'خصم' : 'Deduction'}</option>
              <option value="advance">{rtl ? 'سلفة' : 'Advance'}</option>
            </select>
            <input value={draftQ} onChange={(e) => setDraftQ(e.target.value)} className="h-11 px-3 rounded-xl border border-gray-200 bg-white text-sm outline-none min-w-[180px]"
              placeholder={rtl ? 'بحث (اسم/رقم)…' : 'Search…'} />
            <button type="button" onClick={() => setApplied({ month: draftMonth, kind: draftKind, q: draftQ })}
              className="h-11 px-6 rounded-xl bg-gray-900 text-white text-sm font-bold min-h-[44px]">
              {rtl ? 'تصفية' : 'Filter'}
            </button>
          </div>
        </Panel>

        <Panel title={`${rtl ? 'السجلات' : 'Records'} (${fmtNum(rows.length)})`}>
          {isLoading ? (
            /* موجة 4 / دفعة أ — خلايا السجل سطران (سبب فوق الملاحظة، ومبلغ فوق
               القسط)، وقياسها الحي 69px على 1440 و73px على 390 — نفس سبب الديون:
               الفانطازة بتتثبّت من القياس مش من الـ45px أحادية السطر. */
            <SkeletonTable bare rows={6} cols={columns.length} rowHeight={69} />
          ) : rows.length === 0 ? (
            <EmptyState icon={Banknote} accent="gray" title={rtl ? 'لا توجد سجلات' : 'No records'} />
          ) : (
            <DataTable
              columns={columns}
              data={rows}
              bare
              minWidth="880px"
              caption={rtl ? 'سجل المكافآت والخصومات والسلف' : 'Bonus, deduction and advance ledger'}
            />
          )}
        </Panel>
      </div>

      {/* إضافة */}
      {showForm && (
        <Modal
          open
          onClose={() => setShowForm(false)}
          size="md"
          dir={rtl ? 'rtl' : 'ltr'}
          disableDismiss={create.isPending}
          title={rtl ? 'حركة جديدة' : 'New entry'}
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                disabled={create.isPending}
                className="min-h-[48px] px-5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition disabled:opacity-50"
              >
                {rtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => create.mutate()}
                disabled={!fStaff || !fAmount || Number(fAmount) <= 0 || create.isPending}
                className="min-h-[48px] px-5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition disabled:opacity-50"
              >
                {create.isPending ? (rtl ? 'جارٍ الإضافة…' : 'Adding…') : (rtl ? 'إضافة' : 'Add')}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <select value={fStaff} onChange={(e) => setFStaff(e.target.value)} className={inputCls}>
              <option value="">{rtl ? 'الموظف *' : 'Staff *'}</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
            <select value={fKind} onChange={(e) => setFKind(e.target.value)} className={inputCls}>
              <option value="bonus">{rtl ? 'مكافأة (+)' : 'Bonus (+)'}</option>
              <option value="deduction">{rtl ? 'خصم (−)' : 'Deduction (−)'}</option>
              <option value="advance">{rtl ? 'سلفة (تُسدد بالتقسيط)' : 'Advance (installments)'}</option>
            </select>
            <input type="number" min={0} value={fAmount} onChange={(e) => setFAmount(e.target.value)} className={inputCls} placeholder={rtl ? 'المبلغ *' : 'Amount *'} />
            {fKind === 'advance' && (
              <input type="number" min={0} value={fInst} onChange={(e) => setFInst(e.target.value)} className={inputCls}
                placeholder={rtl ? 'القسط الشهري (فارغ = الكل)' : 'Monthly installment (empty = all)'} />
            )}
            <input value={fReason} onChange={(e) => setFReason(e.target.value)} className={inputCls} placeholder={rtl ? 'السبب' : 'Reason'} />
          </div>
        </Modal>
      )}

      {/* سداد سلفة */}
      {repayId && (
        <Modal
          open
          onClose={() => setRepayId(null)}
          size="sm"
          dir={rtl ? 'rtl' : 'ltr'}
          disableDismiss={repay.isPending}
          title={rtl ? 'تسجيل سداد' : 'Record repayment'}
          footer={
            <>
              <button
                type="button"
                onClick={() => setRepayId(null)}
                disabled={repay.isPending}
                className="min-h-[48px] px-5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold transition disabled:opacity-50"
              >
                {rtl ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => repay.mutate()}
                disabled={!repayAmt || Number(repayAmt) <= 0 || repay.isPending}
                className="min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition disabled:opacity-50"
              >
                {repay.isPending ? (rtl ? 'جارٍ التأكيد…' : 'Saving…') : (rtl ? 'تأكيد' : 'Confirm')}
              </button>
            </>
          }
        >
          <input type="number" min={0} autoFocus value={repayAmt} onChange={(e) => setRepayAmt(e.target.value)} className={inputCls} placeholder="0" />
        </Modal>
      )}
    </div>
  );
}
