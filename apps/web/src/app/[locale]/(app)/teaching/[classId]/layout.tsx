import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { classMenuCounts, getClassById } from '@casestudyhub/core';
import { Badge } from '@/components/ui/card';
import { openClassAsStaff } from './class-gate';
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
  const [counts, t] = await Promise.all([classMenuCounts(classId), getTranslations('roster')]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{details.className}</h1>
          <p className="text-muted mt-1 font-mono text-sm">{details.classCode}</p>
        </div>
        <Badge tone="brand">
          {t('joinedCount', { joined: counts.joined, expected: counts.expected })}
        </Badge>
      </div>

      <ClassMenu classId={classId} counts={counts} />

      <div>{children}</div>
    </div>
  );
}
