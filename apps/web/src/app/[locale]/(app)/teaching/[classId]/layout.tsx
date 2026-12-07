import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { classMenuCounts, getClassById } from '@casestudyhub/core';
import { HeroBanner } from '@/components/ui/banner';
import { openClassAsStaff } from './class-gate';
import { ClassBannerArt } from './class-banner-art';
import { ClassMenu } from './class-menu';

/**
 * Every page of a class sits under one header - the class's name, its code,
 * how many have signed up - and one menu. The page below is one part of the
 * class at a time, rather than all of it on a page nineteen screens long.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; classId: string }>;
}): Promise<Metadata> {
  const { classId } = await params;
  const details = await getClassById(classId);
  return { title: details?.className ?? 'Class' };
}

export default async function ClassLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string; classId: string }>;
}) {
  const { locale, classId } = await params;
  setRequestLocale(locale);

  const access = await openClassAsStaff(classId);
  if ('denied' in access) return access.denied;

  const { details } = access;
  const [counts, t, tNav] = await Promise.all([
    classMenuCounts(classId),
    getTranslations('roster'),
    getTranslations('nav'),
  ]);

  return (
    <div className="space-y-6">
      <HeroBanner
        testId="class-banner"
        eyebrow={tNav('teaching')}
        title={details.className}
        aside={<ClassBannerArt classId={classId} />}
      >
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="font-mono font-semibold">{details.classCode}</span>
          <span className="rounded-full bg-white/20 px-3 py-0.5 text-sm font-semibold">
            {t('joinedCount', { joined: counts.joined, expected: counts.expected })}
          </span>
        </p>
      </HeroBanner>

      <ClassMenu classId={classId} counts={counts} />

      <div>{children}</div>
    </div>
  );
}
