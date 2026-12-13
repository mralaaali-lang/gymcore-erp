import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from '@phosphor-icons/react';
import Modal from '../shared/Modal';
import { useApp } from '../../context/GymBrandContext';

/**
 * «غير متاح في باقتك» — نافذة واحدة لكل الشاشات.
 *
 * السيرفر بيرجع 403 مع `code` (FEATURE_NOT_IN_PLAN / *_LIMIT_REACHED) و
 * `upgrade_plan`. قبل كده كل شاشة كانت بتتصرف لوحدها: توست بيطير أو قائمة
 * فاضية من غير تفسير. الـinterceptor في services/api بيبعت حدث عام، والنافذة
 * دي بتسمعه وتعرض الرسالة العربية + زرار ترقية.
 */
interface PlanLimitDetail {
  error?: string;
  code?: string;
  upgrade_plan?: string;
}

export default function PlanLimitDialog() {
  const navigate = useNavigate();
  const { language } = useApp();
  const ar = language === 'ar';
  const [detail, setDetail] = useState<PlanLimitDetail | null>(null);

  useEffect(() => {
    const onLimit = (e: Event) => {
      const d = (e as CustomEvent<PlanLimitDetail>).detail;
      if (d?.error) setDetail(d);
    };
    window.addEventListener('gymcore:plan-limit', onLimit as EventListener);
    return () => window.removeEventListener('gymcore:plan-limit', onLimit as EventListener);
  }, []);

  if (!detail) return null;

  return (
    <Modal
      open
      onClose={() => setDetail(null)}
      size="md"
      title={ar ? 'غير متاح في باقتك' : 'Not in your plan'}
      description={detail.upgrade_plan
        ? (ar ? `الخاصية دي متاحة في باقة «${detail.upgrade_plan}».` : `Available on the ${detail.upgrade_plan} plan.`)
        : undefined}
      footer={
        <>
          <button type="button" onClick={() => setDetail(null)} className="rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600">
            {ar ? 'إغلاق' : 'Close'}
          </button>
          <button
            type="button"
            onClick={() => { setDetail(null); navigate('/admin/plans'); }}
            className="rounded-xl px-4 py-2.5 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700"
          >
            {ar ? 'ترقية الباقة' : 'Upgrade plan'}
          </button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <span className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
          <Lock size={18} />
        </span>
        <p className="text-sm text-gray-700 leading-relaxed">{detail.error}</p>
      </div>
    </Modal>
  );
}
