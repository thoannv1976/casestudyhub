'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from '@/i18n/navigation';
import type { NavItem } from '@/components/app-nav';

/**
 * The small orange capitals over a page's title - "MY CLASSES", "TEACHING" -
 * naming the part of the app the page belongs to, as the LMS does. Taken from
 * the menu, so it can never name a part the menu does not have.
 *
 * Pages that open with a banner carry their own, and are left alone here.
 */
export function PageEyebrow({ items }: { items: NavItem[] }) {
  const t = useTranslations('nav');
  const pathname = usePathname();

  const banner =
    pathname === '/dashboard' ||
    pathname === '/portfolio' ||
    /^\/classes\/[^/]+/.test(pathname) ||
    /^\/teaching\/[^/]+/.test(pathname);
  if (banner) return null;

  const item = items.find(
    (entry) => pathname === entry.href || pathname.startsWith(`${entry.href}/`),
  );
  if (!item) return null;
  return (
    <p className="eyebrow mb-2" data-testid="page-eyebrow">
      {t(item.labelKey)}
    </p>
  );
}
