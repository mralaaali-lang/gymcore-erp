import { useQuery } from '@tanstack/react-query';
import { getAuditLogs, getRolesMatrix } from '../../../services/api';
import { useApp } from '../../../context/GymBrandContext';
import { activityTextAr } from '../../../utils/activityText';

export function PermissionsMatrix() {
  const { language, tenantId } = useApp();
  const ar = language === 'ar';
  const { data, isLoading, isError } = useQuery({ queryKey: ['role-matrix', tenantId], queryFn: getRolesMatrix });
  if (isLoading) return <p role="status">{ar ? 'جاري تحميل الصلاحيات…' : 'Loading permissions…'}</p>;
  if (isError || !data) return <p role="alert">{ar ? 'تعذّر تحميل الصلاحيات.' : 'Could not load permissions.'}</p>;
  const { roles, permissions } = data.data;
  return (
    <section className="space-y-4" aria-labelledby="role-matrix-title">
      <div>
        <h2 id="role-matrix-title" className="text-xl font-bold text-gray-900">{ar ? 'الأدوار والصلاحيات' : 'Roles and permissions'}</h2>
        <p className="text-sm text-gray-600 mt-1">{ar ? 'صلاحيات كل دور ثابتة. لتغيير صلاحيات موظف، غيّر دوره من تبويب الموظفين.' : 'Each role has fixed permissions. To change staff access, assign a different role from the Staff tab.'}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        {roles.map((r) => <article key={r.code} className="rounded-xl border border-gray-200 bg-white p-4">
          <h3 className="font-bold text-emerald-800">{ar ? r.label_ar : r.label_en}</h3>
          <p className="mt-1 text-sm text-gray-600">{ar ? r.description_ar : r.description_en}</p>
        </article>)}
      </div>
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="min-w-[660px] w-full text-sm">
          <caption className="sr-only">{ar ? 'جدول الصلاحيات حسب الدور' : 'Permission matrix by role'}</caption>
          <thead className="bg-emerald-50"><tr>
            <th scope="col" className="px-4 py-3 text-start">{ar ? 'الصلاحية' : 'Permission'}</th>
            {roles.map((r) => <th scope="col" key={r.code} className="px-2 py-3">{ar ? r.label_ar : r.label_en}</th>)}
          </tr></thead>
          <tbody>{[...permissions].sort((a, b) => a.sort_order - b.sort_order).map((p) => <tr key={p.code} className="border-t border-gray-100">
            <th scope="row" className="px-4 py-2.5 text-start font-medium text-gray-800">
              {ar ? p.label_ar : p.label_en}
              {(ar ? p.scope_ar : p.scope_en) && <span className="block text-xs text-gray-500">{ar ? p.scope_ar : p.scope_en}</span>}
            </th>
            {roles.map((r) => { const yes = r.permissions.includes(p.code); return <td className="px-2 py-2 text-center" key={r.code}>
              <span className={yes ? 'font-bold text-emerald-800' : 'text-gray-500'} aria-hidden="true">{yes ? '✓' : '–'}</span>
              <span className="sr-only">{yes ? (ar ? 'مسموح' : 'Allowed') : (ar ? 'غير مسموح' : 'Not allowed')}</span>
            </td>; })}
          </tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

export function ActivityLog() {
  const { language, tenantId } = useApp();
  const ar = language === 'ar';
  const { data, isLoading, isError } = useQuery({ queryKey: ['gym-audit', tenantId], queryFn: getAuditLogs });
  if (isLoading) return <p role="status">{ar ? 'جاري تحميل السجل…' : 'Loading activity…'}</p>;
  if (isError || !data) return <p role="alert">{ar ? 'تعذّر تحميل السجل.' : 'Could not load activity.'}</p>;
  if (!data.data.length) return <p>{ar ? 'لا توجد حركات مسجلة.' : 'No activity recorded.'}</p>;
  return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
    <table className="min-w-[620px] w-full text-sm">
      <caption className="sr-only">{ar ? 'آخر 100 حركة' : 'Last 100 activity entries'}</caption>
      <thead className="bg-emerald-50"><tr>{(ar ? ['الوقت', 'المستخدم', 'الإجراء', 'النتيجة'] : ['Time', 'User', 'Action', 'Result']).map((label) => <th key={label} scope="col" className="px-4 py-3 text-start">{label}</th>)}</tr></thead>
      <tbody>{data.data.map((entry) => <tr key={entry.id} className="border-t border-gray-100">
        <td className="p-4 whitespace-nowrap">{new Date(entry.created_at).toLocaleString(ar ? 'ar-EG' : 'en-GB')}</td>
        <td className="p-4">{entry.actor_name || (ar ? 'الاسم غير مسجل' : 'Name not recorded')}</td>
        <td className="p-4">{ar ? activityTextAr(entry.action_description) : entry.action_description}{entry.route && <small className="block text-gray-500" dir="ltr">{entry.http_method} {entry.route}</small>}</td>
        <td className={`p-4 ${entry.result === 'denied' ? 'text-red-700' : 'text-emerald-800'}`}>{entry.result === 'denied' ? (ar ? 'مرفوض' : 'Denied') : (ar ? 'مسجّل' : 'Recorded')}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}
