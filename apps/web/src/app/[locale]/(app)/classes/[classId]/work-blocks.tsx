import { useFormatter, useTranslations } from 'next-intl';
import type { Deliverable } from '@casestudyhub/shared';
import type { CardTint } from '@/components/ui/card';
import { Illustration, type IllustrationName } from '@/components/ui/banner';

/**
 * The two pieces of work a group owes - the case study and the class group
 * project - drawn as two numbered, differently coloured blocks.
 *
 * They used to be two cards that looked alike, and the case study card only
 * appeared once a case had been set: a group without one saw a single place
 * to hand work in and took it for the only one.
 */

/** How many of the required deliverables have been handed in at least once. */
export function requiredTally(
  deliverables: readonly Deliverable[],
  submissions: readonly { deliverableId: string }[],
): { done: number; total: number } {
  const handedIn = new Set(submissions.map((submission) => submission.deliverableId));
  const required = deliverables.filter((deliverable) => deliverable.required);
  return {
    done: required.filter((deliverable) => handedIn.has(deliverable.id)).length,
    total: required.length,
  };
}

export function BlockHeading({
  number,
  title,
  hint,
  image,
}: {
  number: number;
  title: string;
  hint: string;
  /** A small drawing on the right, from a tablet up. */
  image?: IllustrationName;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        aria-hidden="true"
        className="tint-number inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-bold text-white"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
        <p className="text-muted mt-1 text-base">{hint}</p>
      </div>
      {image ? (
        <div className="hidden w-32 shrink-0 md:block lg:w-40">
          <Illustration name={image} />
        </div>
      ) : null}
    </div>
  );
}

/** One line at the top of the page per block: what is due, by when, how far. */
export function WorkSummary({
  href,
  tint,
  number,
  title,
  deadline,
  done,
  total,
  emptyText,
}: {
  href: string;
  tint: Extract<CardTint, 'case' | 'project'>;
  number: number;
  title: string;
  deadline: string | null;
  done: number;
  total: number;
  /** Said instead of a count when there is nothing to hand in yet. */
  emptyText: string | null;
}) {
  const t = useTranslations('classPage');
  const format = useFormatter();
  const complete = total > 0 && done === total;

  return (
    <a
      href={href}
      className={`tint-${tint} block rounded-xl p-4 transition-transform hover:-translate-y-0.5`}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="tint-number inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
        >
          {number}
        </span>
        <span className="text-lg font-semibold">{title}</span>
        {complete ? (
          <span className="ml-auto rounded-full bg-[var(--tone-success-bg)] px-2.5 py-0.5 text-xs font-medium text-[var(--tone-success-fg)]">
            {t('allHandedIn')}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-sm">{emptyText ?? t('handedInCount', { done, total })}</p>
      {deadline ? (
        <p className="text-muted mt-1 text-xs">
          {t('dueOn', {
            when: format.dateTime(new Date(deadline), { dateStyle: 'medium', timeStyle: 'short' }),
          })}
        </p>
      ) : null}
    </a>
  );
}
