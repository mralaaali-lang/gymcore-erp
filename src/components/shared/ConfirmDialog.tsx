import Modal from './Modal';
import Button from '../ui/Button';

/**
 * ConfirmDialog — نافذة تأكيد من تصميم النظام بدل `window.confirm`.
 *
 * نافذة المتصفح الأصلية شكلها بيقطع الإحساس بجودة التطبيق، وبتتقفل لوحدها
 * في بعض المتصفحات، ومش بتدعم RTL ولا صياغة عربية واضحة.
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
  rtl = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  rtl?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <Modal
      open
      onClose={onCancel}
      dir={rtl ? 'rtl' : 'ltr'}
      title={title}
      disableDismiss={busy}
      footer={
        <>
          <Button variant="outline" className="min-h-[48px]" onClick={onCancel} disabled={busy}>
            {cancelLabel ?? (rtl ? 'إلغاء' : 'Cancel')}
          </Button>
          <Button
            className={`min-h-[48px] ${danger ? 'bg-red-600 hover:bg-red-700 text-white' : ''}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? (rtl ? 'جارٍ…' : 'Working…') : (confirmLabel ?? (rtl ? 'تأكيد' : 'Confirm'))}
          </Button>
        </>
      }
    >
      <p className="text-sm text-gray-700 leading-relaxed">{message}</p>
    </Modal>
  );
}
