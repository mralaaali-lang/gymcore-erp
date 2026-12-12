import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Receipt, Trash } from '@phosphor-icons/react';
import Modal from './Modal';
import { useToast } from '../../context/ToastContext';
import { createManualInvoice, type BillingInvoice } from '../../services/api';

/**
 * إنشاء فاتورة يدوية على صالة (بدون عقد) — نموذج واحد تستخدمه صفحة
 * محرك الفواتير وصفحة تفاصيل الصالة.
 *
 * المبالغ المعروضة هنا معاينة فقط: السيرفر يعيد الحساب ويحفظ الأرقام
 * الرسمية (قبل الضريبة/الضريبة/الخصم/الإجمالي). ولو الصفحة عرفت الصالة
 * مسبقًا تمرّرها في presetGymId فيختفي اختيار الصالة.
 */

export interface ManualInvoiceGym {
  id: string;
  name: string;
  currency?: string;
}

interface InvoiceRow {
  description: string;
  quantity: string;
  unit_price: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  rtl: boolean;
  gyms: ManualInvoiceGym[];
  presetGymId?: string;
  onCreated?: (invoice: BillingInvoice) => void;
}

const FIELD_CLASS =
  'w-full rounded-shell border border-input bg-card px-3 py-2.5 text-sm text-foreground outline-none transition-shadow placeholder:text-ink-faint focus:ring-2 focus:ring-ring disabled:bg-surface-container-low disabled:text-muted-foreground';
const LABEL_CLASS = 'mb-1.5 block text-xs font-semibold text-muted-foreground';
const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 rounded-shell bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50';
const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-shell border border-hairline bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-surface-container-low disabled:opacity-50';

/** تاريخ محلي بصيغة YYYY-MM-DD (لا toISOString: بيرجّع يوم UTC). */
function isoDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function defaultDates() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const due = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  return { start: isoDay(start), end: isoDay(end), due: isoDay(due) };
}

const num = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function ManualInvoiceModal({ open, onClose, rtl, gyms, presetGymId, onCreated }: Props) {
  const t = (en: string, ar: string) => (rtl ? ar : en);
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [gymId, setGymId] = useState(presetGymId ?? '');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [planName, setPlanName] = useState('');
  const [taxRate, setTaxRate] = useState('14');
  const [discount, setDiscount] = useState('0');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<InvoiceRow[]>([{ description: '', quantity: '1', unit_price: '' }]);
  const [formError, setFormError] = useState<string | null>(null);

  // كل فتح = فاتورة جديدة من الصفر، بتاريخ الفترة الحالية كاقتراح.
  useEffect(() => {
    if (!open) return;
    const dates = defaultDates();
    setGymId(presetGymId ?? '');
    setPeriodStart(dates.start);
    setPeriodEnd(dates.end);
    setDueDate(dates.due);
    setPlanName('');
    setTaxRate('14');
    setDiscount('0');
    setNotes('');
    setRows([{ description: '', quantity: '1', unit_price: '' }]);
    setFormError(null);
  }, [open, presetGymId]);

  const selectedGym = gyms.find((gym) => gym.id === gymId);
  const currencySymbol = selectedGym?.currency || 'EGP';
  const money = (value: number) =>
    `${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencySymbol}`;

  const subtotal = rows.reduce((sum, row) => sum + num(row.quantity) * num(row.unit_price), 0);
  const taxAmount = (subtotal * num(taxRate)) / 100;
  const discountAmount = num(discount);
  const total = subtotal - discountAmount + taxAmount;

  const createMutation = useMutation({
    mutationFn: () =>
      createManualInvoice({
        gym_id: gymId,
        billing_period_start: periodStart,
        billing_period_end: periodEnd,
        due_date: dueDate || undefined,
        plan_name: planName.trim() || undefined,
        currency: selectedGym?.currency || undefined,
        tax_rate: num(taxRate),
        discount_amount: discountAmount,
        notes: notes.trim() || undefined,
        items: rows.map((row) => ({
          description: row.description.trim(),
          quantity: num(row.quantity),
          unit_price: num(row.unit_price),
        })),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['billing-invoices'] });
      queryClient.invalidateQueries({ queryKey: ['platform', 'gym'] });
      showToast(
        t(`Invoice ${res.data.invoice_number} created`, `تم إنشاء الفاتورة ${res.data.invoice_number}`),
        'success'
      );
      onCreated?.(res.data);
      onClose();
    },
    onError: (error) => {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      showToast(message || t('Failed to create the invoice', 'فشل إنشاء الفاتورة'), 'error');
    },
  });

  const submit = () => {
    if (!gymId) {
      setFormError(t('Choose the gym first.', 'اختار الصالة الأول.'));
      return;
    }
    if (!periodStart || !periodEnd) {
      setFormError(t('The billing period needs both dates.', 'الفترة محتاجة تاريخ بداية وتاريخ نهاية.'));
      return;
    }
    if (periodEnd < periodStart) {
      setFormError(t('The period end is before its start.', 'نهاية الفترة قبل بدايتها.'));
      return;
    }
    const filled = rows.filter((row) => row.description.trim() !== '');
    if (filled.length === 0) {
      setFormError(t('Add at least one line with a description.', 'ضيف بند واحد على الأقل بوصف.'));
      return;
    }
    if (rows.some((row) => row.description.trim() !== '' && num(row.unit_price) < 0)) {
      setFormError(t('A line price cannot be negative.', 'سعر البند مايكونش سالب.'));
      return;
    }
    if (subtotal <= 0) {
      setFormError(t('The invoice subtotal must be more than zero.', 'إجمالي البنود لازم يكون أكبر من صفر.'));
      return;
    }
    if (total < 0) {
      setFormError(t('The discount is larger than the subtotal.', 'الخصم أكبر من إجمالي البنود.'));
      return;
    }
    setFormError(null);
    createMutation.mutate();
  };

  const updateRow = (index: number, patch: Partial<InvoiceRow>) => {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  return (
    <Modal
      open={open}
      onClose={() => { if (!createMutation.isPending) onClose(); }}
      size="xl"
      className="max-w-3xl"
      disableDismiss={createMutation.isPending}
      title={
        <span className="flex items-center gap-2">
          <Receipt size={20} className="text-primary" />
          <span>{t('New invoice', 'فاتورة جديدة')}</span>
        </span>
      }
      description={t(
        'A manual invoice on a gym with no contract. Totals are calculated on the server and cannot be typed in.',
        'فاتورة يدوية على صالة من غير عقد. الإجماليات تُحسب في السيرفر ومش بتتكتب يدوي.',
      )}
      footer={
        <>
          <button type="button" onClick={onClose} className={BTN_SECONDARY} disabled={createMutation.isPending}>
            {t('Cancel', 'إلغاء')}
          </button>
          <button type="button" onClick={submit} className={BTN_PRIMARY} disabled={createMutation.isPending}>
            {createMutation.isPending
              ? t('Saving...', 'جاري الحفظ...')
              : t('Create invoice', 'إنشاء الفاتورة')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {!presetGymId && (
          <div>
            <label className={LABEL_CLASS} htmlFor="manual-invoice-gym">{t('Gym', 'الصالة')}</label>
            <select
              id="manual-invoice-gym"
              value={gymId}
              onChange={(event) => setGymId(event.target.value)}
              className={FIELD_CLASS}
            >
              <option value="">{t('Choose a gym...', 'اختار صالة...')}</option>
              {gyms.map((gym) => (
                <option key={gym.id} value={gym.id}>{gym.name}</option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className={LABEL_CLASS} htmlFor="manual-invoice-from">{t('Period from', 'الفترة من')}</label>
            <input
              id="manual-invoice-from"
              type="date"
              value={periodStart}
              onChange={(event) => setPeriodStart(event.target.value)}
              className={FIELD_CLASS}
              dir="ltr"
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="manual-invoice-to">{t('Period to', 'الفترة إلى')}</label>
            <input
              id="manual-invoice-to"
              type="date"
              value={periodEnd}
              onChange={(event) => setPeriodEnd(event.target.value)}
              className={FIELD_CLASS}
              dir="ltr"
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="manual-invoice-due">{t('Due date', 'تاريخ الاستحقاق')}</label>
            <input
              id="manual-invoice-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              className={FIELD_CLASS}
              dir="ltr"
            />
          </div>
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="manual-invoice-plan">{t('Plan label (optional)', 'اسم الباقة (اختياري)')}</label>
          <input
            id="manual-invoice-plan"
            type="text"
            value={planName}
            onChange={(event) => setPlanName(event.target.value)}
            placeholder={t('e.g. Premium — December', 'مثال: متقدمة — ديسمبر')}
            className={FIELD_CLASS}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className={LABEL_CLASS + ' mb-0'}>{t('Lines', 'البنود')}</span>
            <button
              type="button"
              onClick={() => setRows((current) => [...current, { description: '', quantity: '1', unit_price: '' }])}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <Plus size={14} />
              {t('Add line', 'إضافة بند')}
            </button>
          </div>
          <div className="space-y-2">
            {rows.map((row, index) => (
              <div key={index} className="grid grid-cols-[1fr_5rem_7rem_2.25rem] items-center gap-2">
                <input
                  type="text"
                  value={row.description}
                  onChange={(event) => updateRow(index, { description: event.target.value })}
                  placeholder={t('Description', 'الوصف')}
                  className={FIELD_CLASS}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.quantity}
                  onChange={(event) => updateRow(index, { quantity: event.target.value })}
                  placeholder={t('Qty', 'الكمية')}
                  className={FIELD_CLASS}
                  dir="ltr"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.unit_price}
                  onChange={(event) => updateRow(index, { unit_price: event.target.value })}
                  placeholder={t('Unit price', 'سعر الوحدة')}
                  className={FIELD_CLASS}
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setRows((current) => (current.length === 1 ? current : current.filter((_, i) => i !== index)))}
                  disabled={rows.length === 1}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-shell border border-hairline text-muted-foreground transition-colors hover:bg-surface-container-low disabled:opacity-40"
                  aria-label={t('Remove line', 'حذف البند')}
                >
                  <Trash size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={LABEL_CLASS} htmlFor="manual-invoice-tax">{t('Tax rate %', 'نسبة الضريبة %')}</label>
            <input
              id="manual-invoice-tax"
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={taxRate}
              onChange={(event) => setTaxRate(event.target.value)}
              className={FIELD_CLASS}
              dir="ltr"
            />
          </div>
          <div>
            <label className={LABEL_CLASS} htmlFor="manual-invoice-discount">{t('Discount amount', 'قيمة الخصم')}</label>
            <input
              id="manual-invoice-discount"
              type="number"
              min="0"
              step="0.01"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
              className={FIELD_CLASS}
              dir="ltr"
            />
          </div>
        </div>

        <div>
          <label className={LABEL_CLASS} htmlFor="manual-invoice-notes">{t('Notes (optional)', 'ملاحظات (اختياري)')}</label>
          <textarea
            id="manual-invoice-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={2}
            className={FIELD_CLASS}
            placeholder={t('Why this invoice was issued', 'سبب إصدار الفاتورة')}
          />
        </div>

        <dl className="space-y-1.5 rounded-shell border border-hairline bg-surface-container-low p-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t('Subtotal', 'قبل الضريبة')}</dt>
            <dd className="font-mono font-semibold text-foreground" dir="ltr">{money(subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t(`Tax (${num(taxRate)}%)`, `الضريبة (${num(taxRate)}%)`)}</dt>
            <dd className="font-mono font-semibold text-foreground" dir="ltr">{money(taxAmount)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">{t('Discount', 'الخصم')}</dt>
            <dd className="font-mono font-semibold text-foreground" dir="ltr">-{money(discountAmount)}</dd>
          </div>
          <div className="flex justify-between border-t border-hairline pt-1.5">
            <dt className="font-bold text-foreground">{t('Total', 'الإجمالي')}</dt>
            <dd className="font-mono font-bold text-foreground" dir="ltr">{money(total)}</dd>
          </div>
        </dl>

        {formError && (
          <p className="rounded-shell border border-destructive/40 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
            {formError}
          </p>
        )}
      </div>
    </Modal>
  );
}
