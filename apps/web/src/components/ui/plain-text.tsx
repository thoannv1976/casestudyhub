import { Fragment, type ReactNode } from 'react';

/**
 * Text a model wrote, shown as text.
 *
 * Models are asked for plain text and now and then send a little markup
 * anyway - an HTML line break, a pair of asterisks for bold. Printed as it
 * came, a student reads "<br><br>" and "**Subscription**" in the middle of an
 * answer. This turns exactly those two into what they meant and leaves every
 * other character alone: nothing is parsed as HTML, so nothing can be
 * injected through it.
 */
export function PlainText({ text, className = '' }: { text: string; className?: string }) {
  const lines = text.replace(/<br\s*\/?>/gi, '\n');
  const parts = lines.split(/(\*\*[^*\n]+\*\*)/g);
  const nodes: ReactNode[] = parts.map((part, index) =>
    /^\*\*[^*\n]+\*\*$/.test(part) ? (
      <strong key={index}>{part.slice(2, -2)}</strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
  return <p className={`whitespace-pre-wrap ${className}`}>{nodes}</p>;
}
