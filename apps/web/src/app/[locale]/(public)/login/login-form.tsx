'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslations } from 'next-intl';
import { useHydrated } from '@/lib/use-hydrated';
import { Link, useRouter } from '@/i18n/navigation';
import { Alert, Button, Field, Input } from '@/components/ui/form';
import {
  authErrorKey,
  looksLikeEmail,
  signInAndStartSession,
  signInWithStudentIdAndStartSession,
} from '@/lib/firebase/auth-client';

interface SignInValues {
  identifier: string;
  password: string;
}

/**
 * One box for either an e-mail address or a student code. An address signs in
 * from the browser, as it always has; a code goes through the server, which
 * knows the address behind it.
 */
export function LoginForm() {
  const t = useTranslations('auth');
  const hydrated = useHydrated();
  const tError = useTranslations();
  const router = useRouter();
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({ defaultValues: { identifier: '', password: '' } });

  async function onSubmit(values: SignInValues) {
    setErrorKey(null);
    const identifier = values.identifier.trim();
    try {
      if (looksLikeEmail(identifier)) {
        await signInAndStartSession(identifier, values.password);
      } else {
        await signInWithStudentIdAndStartSession(identifier, values.password);
      }
      router.replace('/dashboard');
      router.refresh();
    } catch (error) {
      setErrorKey(
        error instanceof Error && error.message.startsWith('errors.')
          ? error.message
          : authErrorKey(error),
      );
    }
  }

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {errorKey ? <Alert tone="error">{tError(errorKey)}</Alert> : null}

      <Field
        label={t('identifier')}
        htmlFor="identifier"
        error={errors.identifier ? tError('errors.validationFailed') : undefined}
      >
        <Input
          id="identifier"
          type="text"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="username"
          aria-invalid={errors.identifier ? 'true' : 'false'}
          {...register('identifier', { required: true })}
        />
      </Field>

      <Field
        label={t('password')}
        htmlFor="password"
        error={errors.password ? tError('errors.validationFailed') : undefined}
      >
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          aria-invalid={errors.password ? 'true' : 'false'}
          {...register('password', { required: true })}
        />
      </Field>

      <Button type="submit" disabled={isSubmitting || !hydrated} className="w-full">
        {isSubmitting ? t('working') : t('submitSignIn')}
      </Button>

      <p className="text-center text-sm">
        <Link
          href="/forgot-password"
          className="text-brand-600 dark:text-brand-300 font-medium underline"
        >
          {t('forgotPassword')}
        </Link>
      </p>
    </form>
  );
}
