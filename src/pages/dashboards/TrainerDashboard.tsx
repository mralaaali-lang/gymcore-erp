import { Link } from 'react-router-dom';
import { useApiQuery } from '../../hooks/useApiQuery';
import { getTodayAttendance, listMembers } from '../../services/api';
import { useApp } from '../../context/GymBrandContext';
import MetricCard from '../../components/ui/MetricCard';
import { DashboardPage } from '../../components/dashboard';

export default function TrainerDashboard() {
  const { tenantId, language } = useApp();
  const ar = language === 'ar';
  const members = useApiQuery(['coach-home', tenantId, 'members'], () => listMembers({ limit: 1 }));
  // مالهاش () => الحاجة كانت بتتمرر كـqueryFn مباشرة، فـreact-query بتبعت
  // سياق الاستعلام كأول وسيط = date، فيطلع ?date=[object Object] والسيرفر
  // يرد 400 — وده سبب «تعذّر تحميل بعض البيانات» في كل صالة جديدة.
  const visits = useApiQuery(['coach-home', tenantId, 'visits'], () => getTodayAttendance());
  return <DashboardPage title={ar ? 'لوحة المدرب' : 'Coach dashboard'} subtitle={ar ? 'أعضاؤك وحضورهم' : 'Your assigned members and their attendance'}>
    {(members.isError || visits.isError) && <p role="alert">{ar ? 'تعذّر تحميل بعض البيانات.' : 'Some data could not be loaded.'}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <Link to="/trainer/clients"><MetricCard label={ar ? 'أعضاؤك' : 'Assigned members'} value={members.data ? String(members.data.total) : '–'} icon="group" color="primary" /></Link>
      <Link to="/trainer/attendance"><MetricCard label={ar ? 'حضور اليوم' : 'Today’s visits'} value={visits.data ? String(visits.data.records.length) : '–'} icon="calendar_today" color="secondary" /></Link>
    </div>
  </DashboardPage>;
}
