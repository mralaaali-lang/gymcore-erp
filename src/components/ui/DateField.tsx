import { useEffect, useState } from 'react';
import type { ChangeEvent, InputHTMLAttributes } from 'react';

/**
 * DateField — خانة تاريخ بتتقرا **يوم/شهر/سنة**.
 *
 * `<input type="date">` بيعرض التاريخ بصيغة المتصفح (mm/dd/yyyy في الإنجليزي)،
 * ومينفعش تتغير. الحقل ده بيعرض ويكتب dd/mm/yyyy، وبيبلّغ الأب بقيمة ISO
 * (`YYYY-MM-DD`) زي ما كل الشاشات بتتعامل معاها — فالسيرفر مش بيتغير.
 */
function isoToDisplay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

function displayToIso(text: string): string | null {
  const digits = (text || '').replace(/[^\d]/g, '');
  if (digits.length !== 8) return null;
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4);
  const d = Number(day);
  const mo = Number(month);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${year}-${month}-${day}`;
}

export default function DateField({
  value,
  onChange,
  className = '',
  placeholder,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> & {
  value?: string | number | readonly string[];
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  const [text, setText] = useState(() => isoToDisplay(String(value ?? '')));

  useEffect(() => {
    setText(isoToDisplay(String(value ?? '')));
  }, [value]);

  const emit = (raw: string) => {
    if (!onChange) return;
    const iso = displayToIso(raw);
    if (iso !== null) {
      onChange({ target: { value: iso } } as unknown as ChangeEvent<HTMLInputElement>);
    } else if (raw.trim() === '') {
      onChange({ target: { value: '' } } as unknown as ChangeEvent<HTMLInputElement>);
    }
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      dir="ltr"
      autoComplete="off"
      placeholder={placeholder ?? 'يوم/شهر/سنة'}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        emit(e.target.value);
      }}
      className={className}
    />
  );
}
