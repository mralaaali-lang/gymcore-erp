import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useApp } from '../../context/GymBrandContext';
import { getPlatformSettings, updatePlatformSettings } from '../../services/api';
import PageHeader from '../../components/shared/PageHeader';
import PageLoader from '../../components/shared/PageLoader';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';

/**
 * مفاتيح إعدادات المنصة بتيجي من الـAPI بأسماء زي `setup.default_currency`،
 * والصفحة كانت بتطبعها كما هي كلِّيبل — فالمستخدم بيشوف اسم متغيّر مش اسم
 * إعداد. الخريطة دي تسمية عربية/إنجليزية لكل مفتاح معروف، وأي مفتاح جديد
 * بيتحوّل لاسم مقروء بدل ما يظهر بنقطته.
 */
const SETTING_LABELS: Record<string, { ar: string; en: string }> = {
  'setup.platform_name': { ar: 'اسم المنصة', en: 'Platform name' },
  'setup.default_currency': { ar: 'العملة الافتراضية', en: 'Default currency' },
  'setup.default_timezone': { ar: 'المنطقة الزمنية', en: 'Default timezone' },
  'setup.vat_percentage': { ar: 'نسبة ضريبة القيمة المضافة %', en: 'VAT percentage %' },
  'setup.support_email': { ar: 'بريد الدعم', en: 'Support email' },
  'setup.support_phone': { ar: 'هاتف الدعم', en: 'Support phone' },
  'setup.platform_logo': { ar: 'شعار المنصة (رابط)', en: 'Platform logo (URL)' },
  'setup.onboarding_required': { ar: 'إلزام معالج الإعداد', en: 'Require onboarding wizard' },
  'setup.trial_days': { ar: 'أيام التجربة المجانية', en: 'Trial days' },
  'setup.invoice_due_days': { ar: 'أيام استحقاق الفاتورة', en: 'Invoice due days' },
};

/** تسمية المفتاح: خريطة معروفة، وإلا اسم مقروء من المفتاح نفسه. */
function settingLabel(key: string, isRtl: boolean): string {
  const known = SETTING_LABELS[key];
  if (known) return isRtl ? known.ar : known.en;
  const tail = key.includes('.') ? key.split('.').pop()! : key;
  const words = tail.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default function SystemSettings() {
  const { language, setLanguage } = useApp();
  const isRtl = language === 'ar';
  const queryClient = useQueryClient();
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['platform-settings'],
    queryFn: getPlatformSettings,
  });

  const toStr = (v: unknown): string =>
    typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');

  useEffect(() => {
    if (data?.data) {
      const incoming: Record<string, string> = {};
      // القيم المركّبة (زي branding) مش إعداد نصي — بتتدار من صفحتها، ولو
      // اتحوّلت لنص واتحفظت تاني هتكتب JSON مكان الكائن.
      for (const [k, v] of Object.entries(data.data)) {
        if (v !== null && typeof v === 'object') continue;
        incoming[k] = toStr(v);
      }
      setFormValues((prev) => {
        const merged = { ...incoming };
        for (const key of Object.keys(prev)) {
          if (incoming[key] === undefined) {
            merged[key] = prev[key];
          }
        }
        return merged;
      });
    }
  }, [data]);

  const updateMut = useMutation({
    mutationFn: (v: Record<string, string>) => updatePlatformSettings(v),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['platform-settings'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const handleSave = () => {
    updateMut.mutate(formValues);
  };

  const rawSettings = (data?.data || {}) as Record<string, unknown>;
  const settings: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawSettings)) {
    if (v !== null && typeof v === 'object') continue;
    settings[k] = toStr(v);
  }
  const structuredKeys = Object.keys(rawSettings).filter(
    (k) => rawSettings[k] !== null && typeof rawSettings[k] === 'object'
  );
  const keys = Object.keys(settings).length > 0 ? Object.keys(settings) : Object.keys(formValues);

  const isBoolean = (key: string, val: string) => val === 'true' || val === 'false' || key.toLowerCase().includes('enable') || key.toLowerCase().includes('active') || key.toLowerCase().includes('notify');

  if (isLoading) {
    return (
      <div className="p-6 bg-gray-50 min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <PageHeader title={isRtl ? 'الإعدادات' : 'Settings'} icon="settings" />
        <PageLoader variant="skeleton" message={isRtl ? 'جاري التحميل...' : 'Loading...'} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-gray-50 min-h-screen" dir={language === 'ar' ? 'rtl' : 'ltr'}>
        <PageHeader title="الإعدادات" icon="settings" />
        <Card>
          <div className="text-center py-12 text-red-500">{isRtl ? 'حدث خطأ أثناء تحميل الإعدادات' : 'Failed to load settings'}</div>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 bg-gray-50 min-h-screen space-y-6" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <PageHeader
        title={isRtl ? 'الإعدادات' : 'Settings'}
        subtitle={isRtl ? 'إعدادات النظام العامة' : 'Platform-wide system settings'}
        icon="settings"
      />

      <Card>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-emerald-50 flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-2xl text-emerald-600">language</span>
            </span>
            <div>
              <p className="text-sm font-semibold text-gray-900">{isRtl ? 'لغة المنصة' : 'Platform language'}</p>
              <p className="text-xs text-gray-500">العربية / English</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => setLanguage('ar')} className={`px-4 py-2 rounded-xl border text-sm font-medium transition-all ${language === 'ar' ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'}`}>العربية</button>
            <button onClick={() => setLanguage('en')} className={`px-4 py-2 rounded-xl border text-sm font-medium transition-all ${language === 'en' ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'}`}>English</button>
          </div>
        </div>
      </Card>

      {keys.length === 0 && (
        <Card>
          <div className="text-center py-12 text-gray-400">{isRtl ? 'لا توجد إعدادات متاحة' : 'No settings available'}</div>
        </Card>
      )}

      {keys.length > 0 && (
        <Card>
          <div className="space-y-6">
            {keys.map((key) => {
              const val = formValues[key] !== undefined ? formValues[key] : settings[key] || '';
              const bool = isBoolean(key, val);

              if (bool) {
                const checked = val === 'true' || val === '1';
                return (
                  <div key={key} className="flex items-center justify-between gap-3 py-2 max-w-md">
                    <span className="text-sm text-gray-900 font-medium">{settingLabel(key, isRtl)}</span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input type="checkbox" checked={checked} onChange={() => setFormValues({ ...formValues, [key]: checked ? 'false' : 'true' })} className="sr-only peer" />
                      <div className="w-11 h-6 bg-gray-100 rounded-full peer peer-checked:bg-emerald-500 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-0.5 after:start-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all" />
                    </label>
                  </div>
                );
              }

              return (
                <div key={key}>
                  <label className="block text-sm font-medium text-gray-900 mb-1">{settingLabel(key, isRtl)}</label>
                  <input type="text" value={val} onChange={(e) => setFormValues({ ...formValues, [key]: e.target.value })} className="w-full max-w-md px-4 py-2 bg-gray-50 border border-gray-100 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
              );
            })}
          </div>

          {structuredKeys.length > 0 && (
            <p className="mt-6 text-xs text-gray-400">
              {isRtl
                ? 'إعدادات العلامة التجارية (الشعار، الألوان، نص التذييل) بتتدار من صفحة «العلامة التجارية».'
                : 'Branding settings (logo, colours, footer text) are managed on the Branding page.'}
            </p>
          )}

          <div className="mt-8 flex items-center gap-4">
            <Button onClick={handleSave} variant="primary">
              <span className="material-symbols-outlined text-lg">save</span>
              <span>{isRtl ? 'حفظ الإعدادات' : 'Save settings'}</span>
            </Button>
            {saved && (
              <span className="text-sm text-green-600 flex items-center gap-1">
                <span className="material-symbols-outlined text-lg">check_circle</span>
                {isRtl ? 'تم الحفظ' : 'Saved'}
              </span>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
