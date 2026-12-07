import type { ReactElement } from 'react';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import {
  assertCanManageClass,
  getClassById,
  type ClassSummary,
  type SessionUser,
} from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { Alert } from '@/components/ui/form';

/**
 * The check every page of a class makes before it reads anything: signed in,
 * staff, and teaching this class (an admin may open any). The class layout
 * makes it too, but a page never relies on its layout for access - each one
 * answers for itself.
 */
export async function openClassAsStaff(
  classId: string,
): Promise<{ user: SessionUser; details: ClassSummary } | { denied: ReactElement }> {
  const user = await requireSessionUser();
  const tError = await getTranslations('errors');

  if (user.role !== 'lecturer' && user.role !== 'admin') {
    return { denied: <Alert tone="error">{tError('forbidden')}</Alert> };
  }

  const details = await getClassById(classId);
  if (!details) notFound();

  try {
    await assertCanManageClass(user, classId);
  } catch {
    return { denied: <Alert tone="error">{tError('notYourClass')}</Alert> };
  }
  return { user, details };
}
