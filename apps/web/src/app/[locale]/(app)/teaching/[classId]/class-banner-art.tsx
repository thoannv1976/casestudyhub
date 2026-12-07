'use client';

import { BannerArt } from '@/components/ui/banner';
import { usePathname } from '@/i18n/navigation';

/**
 * The drawing in a class's banner, on the class's home page only. The other
 * pages under the banner include marking and the projector view, which stay
 * plain so nothing competes with the work on them.
 */
export function ClassBannerArt({ classId }: { classId: string }) {
  const pathname = usePathname();
  const home = pathname.replace(/\/$/, '') === `/teaching/${classId}`;
  return home ? <BannerArt name="lecturer" /> : null;
}
