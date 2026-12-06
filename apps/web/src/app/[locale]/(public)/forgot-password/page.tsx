import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { ForgotPasswordForm } from './forgot-password-form';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'auth' });
  return { title: t('forgotTitle') };
}

export default async function ForgotPasswordPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('auth');

  return (
    <main id="main-content" className="mx-auto w-full max-w-md px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t('forgotTitle')}</h1>
      <p className="text-muted mt-2 text-sm">{t('forgotSubtitle')}</p>

      <div className="surface-card mt-8 rounded-xl p-6">
        <ForgotPasswordForm />
      </div>

      <p className="text-muted mt-6 text-center text-sm">
        <Link href="/login" className="text-brand-600 dark:text-brand-300 font-medium underline">
          {t('backToSignIn')}
        </Link>
      </p>
    </main>
  );
}
