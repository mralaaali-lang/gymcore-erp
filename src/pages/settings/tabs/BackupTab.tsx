import ConfirmDialog from '../../../components/shared/ConfirmDialog';
import { useState } from 'react';
import { formatDateTime } from '../../../utils/date';
import { useApp } from '../../../context/GymBrandContext';
import PageLoader from '../../../components/shared/PageLoader';
import Button from '../../../components/ui/Button';
import Toggle from '../../../components/ui/Toggle';
import StatusBadge from '../../../components/ui/StatusBadge';
import { useApiQuery } from '../../../hooks/useApiQuery';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getSettings, updateSettings } from '../../../services/api';
import api from '../../../services/api';
import Icon from '../../../components/ui/Icon';

interface BackupEntry {
  folder: string;
  timestamp: string;
  sizeBytes: number;
  totalRecords: number;
  summary: Record<string, number>;
}

/**
 * BackupTab — §27: merged tenant backup into the Settings hub.
 * §40-M5 — calls use the nginx-proxied '/api/v1/admin/backup/*' mount:
 * bare '/admin/*' is a SPA route space (served index.html), never the API.
 * Renders inside SettingsPage's content Card, so no page-level shell here.
 */
export default function BackupTab() {
  const { language } = useApp();
  const isRtl = language === 'ar';
  const [actionMsg, setActionMsg] = useState('');
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data: backups, isLoading } = useApiQuery<BackupEntry[]>(
    ['backups'],
    () => api.get('/api/v1/admin/backup/list').then(r => r.data.data || []),
    { staleTime: 60_000 }
  );

  // نسخة تلقائية يومية (cron 03:30 للصالات المفعّلة)
  const { data: settingsRes } = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const autoOn = (settingsRes?.data?.backup_auto_daily ?? 'false') === 'true';
  const autoMut = useMutation({
    mutationFn: (v: boolean) => updateSettings({ backup_auto_daily: v ? 'true' : 'false' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['settings'] }),
  });

  async function handleDownloadNow() {
    setCreating(true);
    setActionMsg('');
    try {
      const res = await api.post('/api/v1/admin/backup/create');
      const folder = res.data.folder || res.data.data?.folder;
      setActionMsg(res.data.message || 'Backup created');
      queryClient.invalidateQueries({ queryKey: ['backups'] });
      if (folder) handleDownload(folder);
    } catch (err: any) {
      setActionMsg(`Error: ${err.response?.data?.error || err.message}`);
    } finally {
      setCreating(false);
    }
  }

  const [confirmFolder, setConfirmFolder] = useState<string | null>(null);

  async function handleRestore(folder: string) {
    setRestoring(folder);
    setActionMsg('');
    try {
      const res = await api.post('/api/v1/admin/backup/restore', { folder });
      setActionMsg(res.data.message || 'Backup restored');
      queryClient.invalidateQueries({ queryKey: ['backups'] });
    } catch (err: any) {
      setActionMsg(`Error: ${err.response?.data?.error || err.message}`);
    } finally {
      setRestoring(null);
    }
  }

  function handleDownload(folder: string) {
    // Same-origin relative path → nginx proxies /api/ to the backend in every
    // deployment (VITE_API_URL, if set, already ends with /api/v1 — strip it
    // and re-append the full proxied path to avoid a doubled prefix).
    const root = (import.meta.env.VITE_API_URL || '').replace(/\/api\/v1$/, '');
    window.open(`${root}/api/v1/admin/backup/download/${folder}`, '_blank');
  }

  function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1048576).toFixed(1)} MB`;
  }

  if (isLoading) return <PageLoader variant="skeleton" rows={3} />;

  return (
    <div className="space-y-4" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <p className="text-sm text-gray-500">
          {isRtl ? 'نسخ احتياطية معزولة لبيانات الصالة' : 'Isolated tenant data backups'}
        </p>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-500">
            {isRtl ? 'نسخة تلقائية يومية' : 'Daily auto backup'}
            <Toggle checked={autoOn} onChange={(v) => autoMut.mutate(v)} />
          </label>
          <Button variant="primary" onClick={handleDownloadNow} disabled={creating} className="!bg-orange-500 hover:!bg-orange-600">
            <Icon name={creating ? 'progress_activity' : 'download'} size={18} className="" />
            {creating
              ? (isRtl ? 'جارٍ التجهيز...' : 'Preparing...')
              : (isRtl ? 'تحميل نسخة الآن' : 'Download backup now')}
          </Button>
        </div>
      </div>

      {actionMsg && (
        <div className="text-sm w-fit">
          <StatusBadge
            status={actionMsg}
            variant={actionMsg.startsWith('Error') ? 'error' : 'success'}
          />
        </div>
      )}

      {(backups || []).length === 0 ? (
        <div className="text-center py-8">
          <Icon name="backup" size={48} className="text-gray-500/30 block mb-3" />
          <p className="text-sm text-gray-500">{isRtl ? 'لا توجد نسخ احتياطية بعد' : 'No backups yet'}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(backups || []).map((b) => (
            <div key={b.folder} className="border border-gray-100 rounded-2xl p-4 hover:bg-gray-50 transition-colors">
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <p className="font-mono text-sm text-gray-900">{b.folder}</p>
                  <p className="text-xs text-gray-500">
                    {formatDateTime(b.timestamp)} &middot; {formatBytes(b.sizeBytes)} &middot; {b.totalRecords} {isRtl ? 'سجل' : 'records'}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => setConfirmFolder(b.folder)}
                    disabled={restoring === b.folder}
                    className="text-emerald-600 hover:underline text-sm font-medium disabled:opacity-40"
                  >
                    {restoring === b.folder
                      ? (isRtl ? 'جارٍ الاستعادة...' : 'Restoring...')
                      : (isRtl ? 'استعادة' : 'Restore')}
                  </button>
                  <button
                    onClick={() => handleDownload(b.folder)}
                    className="text-gray-500 hover:underline text-sm font-medium"
                  >
                    {isRtl ? 'تحميل' : 'Download'}
                  </button>
                </div>
              </div>
              {b.summary && Object.keys(b.summary).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(b.summary).map(([table, count]) => (
                    <StatusBadge key={table} status={`${table}: ${count}`} variant="neutral" />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmFolder !== null}
        rtl={isRtl}
        danger
        busy={!!restoring}
        title={isRtl ? 'استعادة نسخة احتياطية' : 'Restore a backup'}
        message={isRtl
          ? `استعادة النسخة «${confirmFolder ?? ''}»؟ هيستبدل بيانات الصالة الحالية بمحتوى النسخة.`
          : `Restore backup "${confirmFolder ?? ''}"? Current gym data will be replaced by the backup contents.`}
        confirmLabel={isRtl ? 'استعادة' : 'Restore'}
        onCancel={() => setConfirmFolder(null)}
        onConfirm={() => { const f = confirmFolder; setConfirmFolder(null); if (f) void handleRestore(f); }}
      />
    </div>
  );
}
