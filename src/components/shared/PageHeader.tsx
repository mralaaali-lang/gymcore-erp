import React from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../../context/GymBrandContext';
import { resolvePageHeading } from '../layout/navConfig';

/** Collapse whitespace so the same sentence from two sources compares equal. */
const normalize = (value: string) => value.replace(/\s+/g, ' ').trim();

interface PageHeaderProps {
  /** Page title displayed in large text.
   *  §35ث — optional: gym-admin page titles moved to the top bar, so pages
   *  pass no title and PageHeader renders only actions/breadcrumbs. */
  title?: string;
  /** Optional subtitle/description below the title */
  subtitle?: string;
  /** Optional breadcrumbs for navigation context */
  breadcrumbs?: { label: string; onClick?: () => void }[];
  /** Action buttons rendered on the right (LTR) or left (RTL) side */
  actions?: React.ReactNode;
  /** Optional icon (Material Symbol name) displayed before the title */
  icon?: string;
  /** Optional icon color (Tailwind class, e.g., 'text-petrol') */
  iconColor?: string;
  /** Extra CSS classes */
  className?: string;
}

/**
 * PageHeader — Standardized page header with title, subtitle, breadcrumbs, and actions.
 *
 * Usage:
 * ```tsx
 * <PageHeader
 *   title={t('عنوان الصفحة', 'Page Title')}
 *   subtitle={t('وصف', 'Description')}
 *   icon='dashboard'
 *   actions={<Button variant='primary'>{t('إضافة', 'Add')}</Button>}
 * />
 * ```
 */
export default function PageHeader({
  title,
  subtitle,
  breadcrumbs,
  actions,
  icon,
  className = '',
}: PageHeaderProps) {
  const { language } = useApp();
  const isRtl = language === 'ar';
  const { pathname } = useLocation();

  // §35ث — a page with no title/subtitle/breadcrumbs/actions has nothing for
  // this component to render (its heading now lives in the top bar).
  if (!title && !subtitle && !breadcrumbs?.length && !actions) return null;

  // The top bar already prints the route's title and subtitle. When a page
  // passes the same words, this header would print them a second time — drop
  // the copy, but keep anything that says something new (a page-specific
  // subtitle, a different section title).
  const topHeading = resolvePageHeading(pathname, isRtl);
  const duplicatesTitle = !!title && !!topHeading && normalize(title) === normalize(topHeading.title);
  const duplicatesSubtitle =
    !!subtitle && !!topHeading?.subtitle && normalize(subtitle) === normalize(topHeading.subtitle);
  const shownTitle = duplicatesTitle ? undefined : title;
  const shownSubtitle = duplicatesSubtitle ? undefined : subtitle;

  const hasIdentity = !!(shownTitle || shownSubtitle || (icon && (shownTitle || shownSubtitle)));

  return (
    <div
      className={`flex flex-col gap-3 mb-6 ${className}`}
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      {/* Breadcrumbs */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav className="flex items-center gap-1.5 text-xs text-gray-500">
          {breadcrumbs.map((crumb, i) => (
            <React.Fragment key={i}>
              {i > 0 && (
                <span className="material-symbols-outlined text-base text-gray-400">
                  {isRtl ? 'chevron_left' : 'chevron_right'}
                </span>
              )}
              {crumb.onClick ? (
                <button
                  onClick={crumb.onClick}
                  className="hover:text-gray-900 transition-colors cursor-pointer"
                >
                  {crumb.label}
                </button>
              ) : (
                <span className="text-gray-900 font-medium">{crumb.label}</span>
              )}
            </React.Fragment>
          ))}
        </nav>
      )}

      {/* Title Row — §35ث: identity block only when the page still passes one */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        {hasIdentity && (
        <div className="flex items-center gap-3">
          {icon && hasIdentity &&
            (typeof icon === 'string' ? (
              <span className="icon-chip w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
                <span className={`material-symbols-outlined text-2xl text-white`}>
                  {icon}
                </span>
              </span>
            ) : (
              icon
            ))}
          <div>
            {shownTitle && <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">{shownTitle}</h1>}
            {shownSubtitle && (
              <p className="text-sm text-gray-500 mt-1">{shownSubtitle}</p>
            )}
          </div>
        </div>
        )}

        {/* Actions */}
        {actions && (
          <div className="flex items-center gap-2" dir={isRtl ? 'rtl' : 'ltr'}>
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
