import { createRoot } from 'react-dom/client';
import ConfirmDialog from './ConfirmDialog';

/**
 * askConfirm — نسخة Promise من نافذة التأكيد بتاعت النظام.
 *
 * بتستبدل `window.confirm` (نافذة المتصفح) من غير ما كل شاشة تحتاج حالة React
 * ونافذة خاصة بها: بتترسم في حاوية مؤقتة على body وبترجّع true/false.
 *
 *   if (await askConfirm({ title: 'حذف', message: 'حذف المسودة؟', danger: true, rtl })) remove.mutate(id);
 */
export function askConfirm(opts: {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  rtl?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const close = (result: boolean) => {
      root.unmount();
      host.remove();
      resolve(result);
    };
    root.render(
      <ConfirmDialog
        open
        rtl={opts.rtl ?? true}
        danger={opts.danger}
        title={opts.title}
        message={opts.message}
        confirmLabel={opts.confirmLabel}
        cancelLabel={opts.cancelLabel}
        onConfirm={() => close(true)}
        onCancel={() => close(false)}
      />,
    );
  });
}
