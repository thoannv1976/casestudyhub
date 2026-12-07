import type { ReactNode } from 'react';
import { IconTile, type IconName } from './icon';

/** Which kind of block a card is, drawn as a tinted ground with a coloured edge. */
export type CardTint = 'case' | 'project' | 'class' | 'me' | 'todo';

export function Card({
  children,
  className = '',
  tint,
  id,
  testId,
}: {
  children: ReactNode;
  className?: string;
  tint?: CardTint;
  id?: string;
  testId?: string;
}) {
  const ground = tint ? `tint-${tint}` : 'surface-card shadow-sm';
  return (
    <div id={id} data-testid={testId} className={`${ground} rounded-xl p-5 ${className}`}>
      {children}
    </div>
  );
}

/**
 * A block's name, 20px, with an optional tile of colour in front of it so the
 * block is found by its symbol before its words are read.
 */
export function CardTitle({
  children,
  icon,
  tone,
}: {
  children: ReactNode;
  icon?: IconName;
  tone?: CardTint;
}) {
  const title = <h3 className="text-lg font-semibold sm:text-xl">{children}</h3>;
  if (!icon) return title;
  return (
    <div className="flex items-center gap-3">
      <IconTile name={icon} tone={tone} />
      {title}
    </div>
  );
}

export function CardBody({ children }: { children: ReactNode }) {
  return <p className="text-muted mt-2 text-base leading-relaxed">{children}</p>;
}

/**
 * The vocabulary a badge speaks.
 *
 * `neutral`, `brand` and `accent` say how loud a badge is; the four below say
 * what it means. The distinction matters because the app had only the first
 * three, so "published", "not handed in", "late" and "locked" were all drawn
 * the same way - and a lecturer scanning the class overview had to read every
 * word to find the rows in trouble.
 */
export type BadgeTone = 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: BadgeTone }) {
  const tones = {
    neutral: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
    brand: 'bg-brand-600 text-white',
    accent: 'bg-accent-500 text-white',
    // Tinted rather than filled: a table with six solid badges in a column is
    // harder to read than one where only the meaning differs. Each pair is
    // checked for contrast in both themes.
    success: 'bg-[var(--tone-success-bg)] text-[var(--tone-success-fg)]',
    warning: 'bg-[var(--tone-warning-bg)] text-[var(--tone-warning-fg)]',
    danger: 'bg-[var(--tone-danger-bg)] text-[var(--tone-danger-fg)]',
    info: 'bg-[var(--tone-info-bg)] text-[var(--tone-info-fg)]',
  } as const;
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function Section({
  id,
  title,
  subtitle,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6"
    >
      <h2 id={`${id}-heading`} className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {title}
      </h2>
      {subtitle ? (
        <p className="text-muted mt-3 max-w-3xl text-sm leading-relaxed">{subtitle}</p>
      ) : null}
      <div className="mt-8">{children}</div>
    </section>
  );
}
