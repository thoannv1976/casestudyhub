'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { Alert, Button } from '@/components/ui/form';

/**
 * The second group drawn follows the first: once this room is done, the
 * lecturer starts the next one from here rather than going back to the class
 * page in front of the projector.
 */
export function NextGroup({
  assignmentId,
  groupName,
}: {
  assignmentId: string;
  groupName: string;
}) {
  const t = useTranslations('draw');
  const tAll = useTranslations();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setErrorKey(null);
    try {
      const response = await fetch(`/api/assignments/${assignmentId}/session`, { method: 'POST' });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      router.push(`/sessions/${payload.session.id}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3" data-testid="next-group">
      {errorKey ? <Alert tone="error">{tAll(errorKey)}</Alert> : null}
      <p className="text-sm">{t('nextUp', { name: groupName })}</p>
      <Button onClick={() => void start()} disabled={busy}>
        {t('startNext')}
      </Button>
    </div>
  );
}
