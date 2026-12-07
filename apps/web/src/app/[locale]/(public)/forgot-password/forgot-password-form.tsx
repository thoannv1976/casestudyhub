'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useHydrated } from '@/lib/use-hydrated';
import { Alert, Button, Field, Input } from '@/components/ui/form';

/**
 * Asks for a reset e-mail. The confirmation reads the same whether or not an
 * account was found - the page must not tell a stranger who studies here.
 */
export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const hydrated = useHydrated();
  const tError = useTranslations();
  const [identifier, setIdentifier] = useState('');
  const [sent, setSent] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!identifier.trim()) return;
    setBusy(true);
    setErrorKey(null);
    try {
      const response = await fetch('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setErrorKey(body?.error?.messageKey ?? 'errors.unexpected');
        return;
      }
      setSent(true);
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <Alert tone="success">{t('forgotSent')}</Alert>;

  return (
    <form method="post" onSubmit={submit} className="space-y-5" noValidate>
      {errorKey ? <Alert tone="error">{tError(errorKey)}</Alert> : null}
      <Field label={t('identifier')} htmlFor="identifier">
        <Input
          id="identifier"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
        />
      </Field>
      <Button type="submit" disabled={busy || !hydrated || !identifier.trim()} className="w-full">
        {busy ? t('working') : t('forgotSubmit')}
      </Button>
    </form>
  );
}
