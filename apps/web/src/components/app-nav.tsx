'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { Icon, type IconName } from '@/components/ui/icon';

export interface NavItem {
  href: string;
  labelKey: string;
  icon: IconName;
}

/**
 * One nav definition drives both the desktop sidebar and the mobile bar, so
 * the two can never drift apart. Which items arrive here is decided on the
 * server from the caller's role.
 */
export function AppNav({ items, variant }: { items: NavItem[]; variant: 'sidebar' | 'mobile' }) {
  const t = useTranslations('nav');
  const tShort = useTranslations('navShort');
  const pathname = usePathname();

  const base =
    variant === 'sidebar'
      ? 'surface-card flex flex-col gap-1 rounded-xl p-2'
      : // Equal columns that may shrink below their word: sized by content, six
        // labels summed wider than a 390px phone once the CI's fonts were 5px
        // wider than a Windows desktop's, and the whole page swiped sideways.
        'grid auto-cols-fr grid-flow-col border-t border-[var(--border-subtle)] bg-[var(--surface)]';

  return (
    <nav className={base} aria-label={t('dashboard')}>
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const classes =
          variant === 'sidebar'
            ? `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-brand-700 text-white shadow-sm'
                  : 'text-muted hover:bg-[var(--surface-muted)] hover:text-[var(--text-strong)]'
              }`
            : // On the phone bar the active item is named by a rule above it:
              // a filled pill in a six-across strip leaves no room for the word.
              `relative flex min-w-0 flex-col items-center gap-0.5 px-0.5 pt-2 pb-1.5 text-center text-xs font-medium transition-colors ${
                active
                  ? 'text-brand-600 dark:text-brand-300 before:bg-brand-600 dark:before:bg-brand-300 before:absolute before:inset-x-3 before:top-0 before:h-0.5 before:rounded-full'
                  : 'text-muted'
              }`;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={classes}
          >
            <Icon
              name={item.icon}
              className={`h-5 w-5 shrink-0 ${variant === 'sidebar' && !active ? 'text-brand-600 dark:text-brand-300' : ''}`}
            />
            {variant === 'mobile' ? (
              // A word too long for its sixth of the screen breaks rather than
              // pushing the page wider.
              <span className="w-full leading-tight wrap-anywhere">{tShort(item.labelKey)}</span>
            ) : (
              <span>{t(item.labelKey)}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
