import Image from 'next/image';
import type { ReactNode } from 'react';

/**
 * The drawings the app ships with. They were made once in Gemini and are
 * served from `public/illustrations`, so a page never waits on an outside
 * service and nothing is paid per view. None has a word in it: the words are
 * the page's, in the reader's language.
 */
export const ILLUSTRATIONS = {
  classroom: '/illustrations/classroom.webp',
  teamwork: '/illustrations/teamwork.webp',
  caseAnalysis: '/illustrations/case-analysis.webp',
  shopApp: '/illustrations/shop-app.webp',
  lecturer: '/illustrations/lecturer.webp',
  draw: '/illustrations/draw.webp',
  empty: '/illustrations/empty.webp',
  award: '/illustrations/award.webp',
} as const;

export type IllustrationName = keyof typeof ILLUSTRATIONS;

/**
 * One drawing. It is decoration beside text that already says everything, so
 * it is hidden from screen readers rather than described twice.
 */
export function Illustration({
  name,
  className = '',
  priority = false,
}: {
  name: IllustrationName;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={ILLUSTRATIONS[name]}
      alt=""
      aria-hidden="true"
      width={640}
      height={480}
      // Already sized and compressed when they were added; the optimiser
      // would only spend server time making them again.
      unoptimized
      priority={priority}
      className={`h-auto w-full rounded-2xl ${className}`}
    />
  );
}

/**
 * The orange banner at the head of a main page, after the course banner in the
 * LMS. The words sit on the colour; the drawing sits to the right and steps
 * aside on a phone, where the words need the width.
 */
export function HeroBanner({
  eyebrow,
  title,
  children,
  image,
  aside,
  level = 1,
  testId,
}: {
  eyebrow?: string;
  title: ReactNode;
  children?: ReactNode;
  image?: IllustrationName;
  /** Drawn in place of `image`, for a page that decides it on the client. */
  aside?: ReactNode;
  level?: 1 | 2;
  testId?: string;
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <section
      data-testid={testId}
      className="hero-banner rounded-2xl px-5 py-6 shadow-md sm:px-8 sm:py-8"
    >
      <div className="flex items-center gap-6">
        <div className="min-w-0 flex-1">
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <Heading className={`page-title ${eyebrow ? 'mt-2' : ''}`}>{title}</Heading>
          {children ? <div className="mt-4 text-base leading-relaxed">{children}</div> : null}
        </div>
        {image ? <BannerArt name={image} /> : aside}
      </div>
    </section>
  );
}

/** The framed drawing on the right of a banner; gone on a phone. */
export function BannerArt({ name }: { name: IllustrationName }) {
  return (
    <div className="hidden w-48 shrink-0 rounded-2xl bg-white/90 p-1.5 shadow-lg sm:block lg:w-64">
      <Illustration name={name} priority />
    </div>
  );
}

/**
 * What a page shows when there is nothing in it yet: a small drawing and the
 * sentence, instead of a grey line on its own.
 */
export function EmptyState({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="flex flex-col items-center gap-3 py-6 text-center">
      <div className="w-32 opacity-90">
        <Illustration name="empty" />
      </div>
      <div className="text-muted max-w-md text-base">{children}</div>
    </div>
  );
}
