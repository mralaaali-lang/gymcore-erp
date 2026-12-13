import { Check, Circle } from '@phosphor-icons/react';
import { usePasswordPolicy, ruleMet } from '../../hooks/usePasswordPolicy';

/**
 * PasswordRules — قايمة الشروط الحيّة تحت حقل كلمة المرور.
 * كل شرط بيتعلّم علامة وهو بيكتب، والقايمة نفسها جاية من السيرفر.
 */
export default function PasswordRules({ value, rtl = true }: { value: string; rtl?: boolean }) {
  const policy = usePasswordPolicy();
  // بحد أقصى وارتفاع قابل للتمرير: الصندوق كان بيطلع بره الكارت في معالج إنشاء الصالة.
  return (
    <ul className="mt-2 space-y-1.5 rounded-xl bg-gray-50/80 border border-gray-100 p-3 max-h-40 overflow-y-auto">
      {policy.rules.map((rule) => {
        const met = ruleMet(rule.id, value);
        return (
          <li key={rule.id} className={`flex items-center gap-2 text-xs leading-relaxed ${met ? 'text-emerald-600' : 'text-gray-500'}`}>
            {met
              ? <Check size={14} weight="bold" className="shrink-0" />
              : <Circle size={14} weight="bold" className="shrink-0 text-gray-300" />}
            <span>{rtl ? rule.label_ar : rule.label_en}</span>
          </li>
        );
      })}
    </ul>
  );
}
