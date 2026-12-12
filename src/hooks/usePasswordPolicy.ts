import { useQuery } from '@tanstack/react-query';
import api from '../services/api';

/**
 * usePasswordPolicy — شروط كلمة المرور زي ما السيرفر بيطبّقها بالظبط.
 * بتتقري من /auth/password-policy مرة واحدة، فالواجهة مابتخترعش شروط
 * ومابتنساش شروط السيرفر.
 */
export interface PasswordRuleView {
  id: string;
  label_ar: string;
  label_en: string;
}

export interface PasswordPolicy {
  min_length: number;
  max_length: number;
  rules: PasswordRuleView[];
}

const FALLBACK: PasswordPolicy = {
  min_length: 8,
  max_length: 128,
  rules: [
    { id: 'min_length', label_ar: '8 حروف على الأقل', label_en: 'At least 8 characters' },
    { id: 'max_length', label_ar: '128 حرف كحد أقصى', label_en: 'At most 128 characters' },
    { id: 'uppercase', label_ar: 'حرف كبير واحد على الأقل (A-Z)', label_en: 'One uppercase letter (A-Z)' },
    { id: 'lowercase', label_ar: 'حرف صغير واحد على الأقل (a-z)', label_en: 'One lowercase letter (a-z)' },
    { id: 'number', label_ar: 'رقم واحد على الأقل (0-9)', label_en: 'One number (0-9)' },
  ],
};

export function usePasswordPolicy(): PasswordPolicy {
  const { data } = useQuery({
    queryKey: ['auth', 'password-policy'],
    queryFn: async () => {
      const res = await api.get('/auth/password-policy');
      return (res.data?.data || FALLBACK) as PasswordPolicy;
    },
    staleTime: Infinity,
  });
  return data || FALLBACK;
}

/** هل الشرط متحقق؟ (الاختبار هنا مطابق لاختبار السيرفر بالحرف) */
export function ruleMet(id: string, value: string): boolean {
  const v = value || '';
  switch (id) {
    case 'min_length': return v.length >= 8;
    case 'max_length': return v.length <= 128;
    case 'uppercase': return /[A-Z]/.test(v);
    case 'lowercase': return /[a-z]/.test(v);
    case 'number': return /[0-9]/.test(v);
    default: return true;
  }
}

export function passwordIsValid(policy: PasswordPolicy, value: string): boolean {
  return policy.rules.every((r) => ruleMet(r.id, value));
}
