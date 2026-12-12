import { useMemo } from 'react';
import Chart from '../../../components/charts/Chart';
import { CurrencyDollar, Receipt, Warning } from '@phosphor-icons/react';
import PageLoader from '../../../components/shared/PageLoader';
import type { RevenueTrendResponse } from '../../../services/api';

interface Props {
  data: RevenueTrendResponse | undefined;
  isLoading: boolean;
  period: number;
  onPeriodChange: (p: number) => void;
  onRefresh: () => void;
  /** ترتيب الوسائط زي أبوه في PlatformReports: (إنجليزي، عربي) */
  t: (en: string, ar: string) => string;
  formatCurrency: (n: number) => string;
}

export default function RevenueReport({ data, isLoading, period, onPeriodChange, t, formatCurrency }: Props) {
  const revenue = data;
  const summary = revenue?.summary;

  const comparisonData = useMemo(() => {
    if (!revenue?.current_period) return [];
    const map = new Map(revenue.previous_period?.map((r: any) => [r.month, r.revenue]) || []);
    return revenue.current_period.map((r: any) => ({
      month: r.month,
      current: r.revenue,
      previous: map.get(r.month) || 0,
    }));
  }, [revenue]);

  if (isLoading) {
    return (
      <PageLoader variant="skeleton" />
    );
  }

  if (!revenue) {
    return <p className="text-center text-gray-500/50 py-10">{t('No data available', 'لا توجد بيانات')}</p>;
  }

  return (
    <div className="space-y-5">
      {/* Period selector + KPIs */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500/70">{t('Period:', 'الفترة:')}</span>
          {[3, 6, 12, 24].map(p => (
            <button
              key={p}
              onClick={() => onPeriodChange(p)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                period === p
                  ? 'bg-primary text-white'
                  : 'bg-gray-50 text-gray-500/70 hover:bg-gray-200'
              }`}
            >
              {p} {t('mo', 'شهر')}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-3xl border shadow-sm border-gray-100 p-3">
          <div className="flex items-center gap-2 mb-1">
            <CurrencyDollar size={14} className="text-green-600" />
            <span className="text-[10px] text-gray-500/60">{t('Current Revenue', 'الإيرادات الحالية')}</span>
          </div>
          <p className="text-lg font-bold text-gray-900">{formatCurrency(summary?.current_revenue || 0)}</p>
          {summary && summary.change_percentage !== 0 && (
            <p className={`text-[10px] mt-0.5 ${summary.change_percentage >= 0 ? 'text-green-600' : 'text-red-600'}`}>
              {summary.change_percentage >= 0 ? '↑' : '↓'} {Math.abs(summary.change_percentage).toFixed(1)}% {t('vs previous', 'مقارنة بالفترة السابقة')}
            </p>
          )}
        </div>
        <div className="bg-white rounded-3xl border shadow-sm border-gray-100 p-3">
          <div className="flex items-center gap-2 mb-1">
            <CurrencyDollar size={14} className="text-blue-600" />
            <span className="text-[10px] text-gray-500/60">{t('Previous Revenue', 'الفترة السابقة')}</span>
          </div>
          <p className="text-lg font-bold text-gray-500/70">{formatCurrency(summary?.previous_revenue || 0)}</p>
        </div>
        <div className="bg-white rounded-3xl border shadow-sm border-gray-100 p-3">
          <div className="flex items-center gap-2 mb-1">
            <Receipt size={14} className="text-amber-600" />
            <span className="text-[10px] text-gray-500/60">{t('Pending', 'المدفوعات المعلقة')}</span>
          </div>
          <p className="text-lg font-bold text-gray-500">{formatCurrency(summary?.total_pending || 0)}</p>
        </div>
        <div className="bg-white rounded-3xl border shadow-sm border-gray-100 p-3">
          <div className="flex items-center gap-2 mb-1">
            <Warning size={14} className="text-red-600" />
            <span className="text-[10px] text-gray-500/60">{t('Overdue', 'المتأخرات')}</span>
          </div>
          <p className="text-lg font-bold text-red-600">{formatCurrency(summary?.total_overdue || 0)}</p>
        </div>
      </div>

      {/* Revenue Comparison Chart */}
      <div>
        <h3 className="text-sm font-bold text-gray-900 mb-3">{t('Revenue Comparison', 'مقارنة الإيرادات')}</h3>
        <div className="h-72">
          <Chart
            type="bar"
            height={288}
            categories={comparisonData.map(d => d.month)}
            series={[
              { name: t('Current', 'الحالي'), data: comparisonData.map(d => d.current) },
              { name: t('Previous', 'السابق'), data: comparisonData.map(d => d.previous) },
            ]}
            palette={['brass', 'neutral']}
            barRadius={3}
            showLegend
          />
        </div>
      </div>

      {/* Monthly Trend Line */}
      <div>
        <h3 className="text-sm font-bold text-gray-900 mb-3">{t('Monthly Revenue Trend', 'اتجاه الإيرادات الشهرية')}</h3>
        <div className="h-64">
          <Chart
            type="line"
            height={256}
            categories={revenue.current_period.map((r: any) => r.month)}
            series={[
              { name: t('Revenue', 'الإيرادات'), data: revenue.current_period.map((r: any) => r.revenue) },
              { name: t('Pending', 'معلق'), data: revenue.current_period.map((r: any) => r.pending) },
            ]}
            palette={['positive', 'warning']}
            showLegend
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-gray-50">
              <th className="p-2 text-right text-gray-500">{t('Month', 'الشهر')}</th>
              <th className="p-2 text-right text-gray-500">{t('Invoices', 'الفواتير')}</th>
              <th className="p-2 text-right text-gray-500">{t('Revenue', 'الإيرادات')}</th>
              <th className="p-2 text-right text-gray-500">{t('Pending', 'معلق')}</th>
              <th className="p-2 text-right text-gray-500">{t('Overdue', 'متأخر')}</th>
            </tr>
          </thead>
          <tbody>
            {revenue.current_period?.map((r: any, i: number) => (
              <tr key={i} className="border-t border-gray-100">
                <td className="p-2 font-medium text-gray-900">{r.month}</td>
                <td className="p-2 text-gray-500/70">{r.invoice_count}</td>
                <td className="p-2 font-bold text-green-700">{formatCurrency(r.revenue)}</td>
                <td className="p-2 text-amber-600">{formatCurrency(r.pending)}</td>
                <td className="p-2 text-red-600">{formatCurrency(r.overdue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
