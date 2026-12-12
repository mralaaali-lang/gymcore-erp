import { useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';

/**
 * PasswordField — حقل كلمة مرور بعين إظهار/إخفاء.
 *
 * كل حقل كلمة مرور في التطبيق بقى يستخدمه، عشان المستخدم يقدر يتأكد من
 * اللي كتبه (خصوصًا كلمة المرور المؤقتة اللي بيسلّمها لمدير الصالة) بدل
 * ما يكتبها على العمياني. بيقبل كل خصائص input عادية، فالاستبدال مباشر.
 */
export default function PasswordField({
  className = '',
  wrapperClassName = '',
  style,
  disabled,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { wrapperClassName?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={wrapperClassName ? `relative ${wrapperClassName}` : 'relative'}>
      <input
        {...rest}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={className}
        // مساحة للعين جوه الحقل من غير ما نكسر أي padding جاي من الكولر.
        style={{ paddingInlineEnd: 40, ...style }}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        disabled={disabled}
        aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        title={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
        className="absolute inset-y-0 end-1.5 my-auto flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:text-gray-700 disabled:opacity-50"
        tabIndex={-1}
      >
        {visible ? <EyeSlash size={18} weight="bold" /> : <Eye size={18} weight="bold" />}
      </button>
    </div>
  );
}
