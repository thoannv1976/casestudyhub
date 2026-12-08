'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import {
  DEFAULT_PRESENTATION_ROLES,
  MAX_SELECTED_QUESTIONS,
  officialAnswer,
  roleKeyOf,
  QUESTION_CATEGORIES,
  type ClassQuestion,
  type SimilarityCheck,
} from '@casestudyhub/shared';
import { Alert, Button, Field, Input, Select, Textarea } from '@/components/ui/form';
import { Badge } from '@/components/ui/card';

/**
 * The question wall.
 *
 * Every student asks one question; the group answers two or three aloud and
 * the rest become the case's question bank.
 *
 * The list is handed in by the room, which polls once for every panel rather
 * than through a live subscription: the room does not need sub-second updates,
 * and polling keeps every read behind the server's authorisation checks.
 */
export function QuestionWall({
  sessionId,
  caseStudyId = null,
  questions,
  votes,
  ownUid,
  isStaff,
  isPresenter,
  canAsk,
  questionsOpen,
  questionsCloseAt = null,
  answersDueAt = null,
  afterSession = false,
  aiHelp = null,
  onChanged,
}: {
  sessionId: string;
  /** The case behind the session, whose bank earlier cohorts' questions live in. */
  caseStudyId?: string | null;
  questions: ClassQuestion[];
  votes: string[];
  ownUid: string;
  isStaff: boolean;
  isPresenter: boolean;
  canAsk: boolean;
  questionsOpen: boolean;
  /** When asking closes, if the class keeps it open after the session. */
  questionsCloseAt?: string | null;
  /** When the group's written answers are due, if the class set a date. */
  answersDueAt?: string | null;
  /** The session has ended: the group now answers in writing, any question. */
  afterSession?: boolean;
  /** The presenting group's suggestions from the model: the cap and how many are used. */
  aiHelp?: { limit: number; used: number } | null;
  /** Asks the room to poll again, so every panel sees the same state. */
  onChanged: () => Promise<void>;
}) {
  const t = useTranslations('questions');
  const tRoles = useTranslations('roles');
  const tError = useTranslations();
  const format = useFormatter();
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [answering, setAnswering] = useState<string | null>(null);
  // A question held back because it looks like one already asked, and what
  // it looks like. Nothing is sent until the student chooses.
  const [held, setHeld] = useState<{
    body: Record<string, unknown>;
    check: SimilarityCheck;
  } | null>(null);
  const [angle, setAngle] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The group (and the lecturer) work through the wall: what nobody has
  // answered yet, the questions the class cares most about first.
  const [onlyUnanswered, setOnlyUnanswered] = useState(false);
  const [byInterest, setByInterest] = useState(false);

  const own = questions.find((question) => question.askedByUid === ownUid);
  const selectedCount = questions.filter((question) => question.status === 'selected').length;
  const voted = new Set(votes);
  const answers = isPresenter || isStaff;
  const interestOf = (question: ClassQuestion) => question.upvotes + question.interestLater;
  const shown = questions
    // The question being answered stays, so saving its answer - or the
    // lecturer settling it meanwhile - does not take the draft away mid-word.
    .filter((question) => question.id === answering || !onlyUnanswered || !officialAnswer(question))
    .sort((a, b) => (byInterest ? interestOf(b) - interestOf(a) : 0));
  const aiLeft = aiHelp ? Math.max(0, aiHelp.limit - aiHelp.used) : 0;

  /** One question's suggestion from the model; the caller puts it in the answer box. */
  async function suggest(questionId: string): Promise<string | null> {
    setBusy(true);
    setErrorKey(null);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'suggest', questionId }),
      });
      const payload = (await response.json().catch(() => null)) as {
        text?: string;
        error?: { messageKey?: string };
      } | null;
      if (!response.ok || !payload?.text) {
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return null;
      }
      await onChanged();
      return payload.text;
    } catch {
      setErrorKey('errors.unexpected');
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setErrorKey(null);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setErrorKey(payload?.error?.messageKey ?? 'errors.unexpected');
        return false;
      }
      await onChanged();
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function ask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      action: 'ask',
      category: String(form.get('category') ?? 'clarification'),
      roleId: String(form.get('roleId') ?? '') || null,
      text: String(form.get('text') ?? ''),
      anonymousToClass: form.get('anonymousToClass') === 'on',
    };
    setNotice(null);

    // Re-sending one's own unchanged question is an edit of the other fields,
    // not a new question to check.
    if (!own || own.text.trim() !== body.text.trim()) {
      setBusy(true);
      try {
        const response = await fetch(`/api/sessions/${sessionId}/questions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'check', text: body.text }),
        });
        // A check that failed is no reason to stop a student asking.
        const check = response.ok ? ((await response.json()) as SimilarityCheck) : null;
        if (check && check.matches.length > 0) {
          setHeld({ body, check });
          return;
        }
      } catch {
        // As above: sent unchecked rather than not at all.
      } finally {
        setBusy(false);
      }
    }

    if (await send(body)) setAngle(null);
  }

  /** Marks the lookalike: in this room, or in the case's bank for an earlier cohort's. */
  async function markInterest(match: SimilarityCheck['matches'][number]) {
    if (match.interested) {
      setNotice(t('similar.alreadyInterested'));
      return;
    }
    const ok =
      match.source === 'session'
        ? await send({ action: 'upvote', questionId: match.id })
        : await (async () => {
            setBusy(true);
            try {
              const response = await fetch(`/api/cases/${caseStudyId}/interest`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ questionId: match.id }),
              });
              return response.ok;
            } finally {
              setBusy(false);
            }
          })();
    if (ok) {
      setHeld(null);
      // Marking somebody else's question is not asking one: attendance counts
      // the student's own question, so the form stays for it.
      setNotice(t('similar.interestNoted'));
    }
  }

  return (
    <div className="space-y-6">
      {errorKey ? <Alert tone="error">{tError(errorKey)}</Alert> : null}

      {notice ? <Alert tone="success">{notice}</Alert> : null}

      {held ? (
        <SimilarPanel
          check={held.check}
          busy={busy}
          onInterest={(match) => void markInterest(match)}
          onRewrite={() => {
            setAngle(held.check.deeperAngle ?? t('similar.rewriteDefault'));
            setHeld(null);
          }}
          onSendAnyway={async () => {
            const first = held.check.matches[0]!;
            const ok = await send({
              ...held.body,
              similarToId: first.id,
              similarSource: first.source,
              similarCheckedBy: held.check.checkedBy,
            });
            if (ok) {
              setHeld(null);
              setAngle(null);
            }
          }}
        />
      ) : null}

      {canAsk && questionsOpen ? (
        <form onSubmit={ask} className="space-y-4" hidden={held !== null}>
          <p className="text-muted text-sm">{own ? t('editHint') : t('askHint')}</p>
          {angle ? (
            <p
              className="rounded-lg bg-[var(--tone-info-bg)] px-3 py-2 text-sm text-[var(--tone-info-fg)]"
              data-testid="deeper-angle"
            >
              {angle}
            </p>
          ) : null}

          <Field label={t('yourQuestion')} htmlFor="text">
            <Textarea
              id="text"
              name="text"
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              defaultValue={own?.text ?? ''}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('category')} htmlFor="category">
              <Select id="category" name="category" defaultValue={own?.category ?? 'clarification'}>
                {QUESTION_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t(`categories.${category}`)}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={t('aboutRole')} htmlFor="roleId" hint={t('aboutRoleHint')}>
              <Select id="roleId" name="roleId" defaultValue={own?.roleId ?? ''}>
                <option value="">{t('anyRole')}</option>
                {DEFAULT_PRESENTATION_ROLES.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.id} · {tRoles(`${role.key}.title`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <Input
              id="anonymousToClass"
              name="anonymousToClass"
              type="checkbox"
              defaultChecked={own?.anonymousToClass ?? true}
              className="h-4 w-4"
            />
            {t('anonymous')}
          </label>

          <Button type="submit" disabled={busy}>
            {own ? t('updateQuestion') : t('sendQuestion')}
          </Button>
        </form>
      ) : null}

      {!questionsOpen ? <p className="text-muted text-sm">{t('closed')}</p> : null}
      {questionsOpen && questionsCloseAt ? (
        <p className="text-muted text-sm" data-testid="ask-until">
          {t('askUntil', { when: when(questionsCloseAt) })}
        </p>
      ) : null}
      {afterSession && isPresenter ? (
        <Alert tone="success">
          {answersDueAt ? t('answerInAppUntil', { when: when(answersDueAt) }) : t('answerInApp')}
        </Alert>
      ) : null}

      <div>
        <h3 className="text-sm font-semibold">
          {t('count', { count: questions.length })}
          {isPresenter
            ? ` · ${t('selectedOf', { count: selectedCount, max: MAX_SELECTED_QUESTIONS })}`
            : ''}
        </h3>

        {questions.length > 1 ? (
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-6 w-6"
                checked={byInterest}
                onChange={(event) => setByInterest(event.target.checked)}
                data-testid="sort-interest"
              />
              {t('sortInterest')}
            </label>
            {answers ? (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-6 w-6"
                  checked={onlyUnanswered}
                  onChange={(event) => setOnlyUnanswered(event.target.checked)}
                  data-testid="only-unanswered"
                />
                {t('onlyUnanswered')}
              </label>
            ) : null}
          </div>
        ) : null}
        {isPresenter && aiHelp ? (
          <p className="text-muted mt-2 text-xs" data-testid="ai-help-left">
            {t('aiLeft', { left: aiLeft, limit: aiHelp.limit })}
          </p>
        ) : null}

        <ul className="mt-3 space-y-3">
          {questions.length === 0 ? (
            <li className="text-muted text-sm">{t('none')}</li>
          ) : shown.length === 0 ? (
            <li className="text-muted text-sm">{t('allAnswered')}</li>
          ) : (
            shown.map((question) => {
              const asker = isStaff
                ? question.askedByName
                : question.anonymousToClass
                  ? null
                  : question.askedByName;
              const hasVoted = voted.has(question.id);

              return (
                <li key={question.id} className="surface-card rounded-xl p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{t(`categories.${question.category}`)}</Badge>
                      {question.roleId ? (
                        <Badge tone="accent">{tRoles(`${roleKeyOf(question.roleId)}.title`)}</Badge>
                      ) : null}
                      {question.status === 'selected' ? (
                        <Badge tone="brand">{t('selected')}</Badge>
                      ) : null}
                      {question.status === 'answered' ? (
                        <Badge tone="brand">{t('answered')}</Badge>
                      ) : null}
                      {question.featuredQuestion ? (
                        <Badge tone="accent">{t('featuredQuestion')}</Badge>
                      ) : null}
                      {isStaff && question.similarToId ? (
                        <span data-testid="similar-badge">
                          <Badge tone="warning">
                            {question.similarSource === 'bank'
                              ? t('similar.badgeBank')
                              : t('similar.badgeSession')}
                          </Badge>
                        </span>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      disabled={busy || question.askedByUid === ownUid}
                      onClick={() => void send({ action: 'upvote', questionId: question.id })}
                      aria-pressed={hasVoted}
                      aria-label={t('interestLabel', {
                        count: question.upvotes + question.interestLater,
                      })}
                      title={t('interestHint')}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium tabular-nums transition-colors disabled:opacity-50 ${
                        hasVoted
                          ? 'bg-accent-500 border-transparent text-white'
                          : 'surface-card hover:border-accent-400'
                      }`}
                    >
                      <span aria-hidden="true">{hasVoted ? '★' : '☆'}</span>
                      {t('interest')} · {question.upvotes + question.interestLater}
                    </button>
                  </div>

                  <p className="mt-3 text-sm">{question.text}</p>
                  {isStaff && question.similarToId ? (
                    <p className="text-muted mt-1 text-xs">
                      {(() => {
                        const other = questions.find((item) => item.id === question.similarToId);
                        return other
                          ? t('similar.sameAs', { text: other.text.slice(0, 120) })
                          : t('similar.sameAsEarlier');
                      })()}
                    </p>
                  ) : null}
                  {asker ? <p className="text-muted mt-1 text-xs">{asker}</p> : null}

                  <AnswerShown question={question} />

                  {/* An unsent suggestion, for those who answer: the group
                      drafts from it, the lecturer settles from it. */}
                  {answers && question.aiSuggestion && !question.finalAnswer ? (
                    <div
                      className="mt-3 rounded-lg border border-dashed border-[var(--border-subtle)] p-3"
                      data-testid="ai-suggestion"
                    >
                      <p className="text-muted text-xs">
                        {t('aiSuggestionTitle')}
                        {question.aiSuggestion.groundedInCase ? '' : ` · ${t('aiNotGrounded')}`}
                      </p>
                      <p className="mt-1 text-sm">{question.aiSuggestion.text}</p>
                    </div>
                  ) : null}

                  {/* The group answers what it has not answered yet; the
                      lecturer answers anything not yet settled. */}
                  {/* Once the lecturer has settled a question, the group's answer
                      would be read by nobody: the settled one is shown. */}
                  {(isPresenter && question.status !== 'answered' && !question.finalAnswer) ||
                  (isStaff && !question.finalAnswer) ? (
                    <div className="mt-3 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {afterSession || question.status === 'answered' ? null : (
                          <Button
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              void send({
                                action: 'select',
                                questionId: question.id,
                                selected: question.status !== 'selected',
                              })
                            }
                          >
                            {question.status === 'selected' ? t('deselect') : t('select')}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            setAnswering(answering === question.id ? null : question.id)
                          }
                        >
                          {isStaff
                            ? t('lecturerAnswer')
                            : afterSession
                              ? t('writeAnswer')
                              : t('recordAnswer')}
                        </Button>
                      </div>

                      {answering === question.id ? (
                        <AnswerForm
                          key={question.id}
                          question={question}
                          asLecturer={isStaff}
                          busy={busy}
                          // The lecturer is not capped; the group is, and the
                          // button goes once its suggestions are spent.
                          canSuggest={isStaff || aiLeft > 0}
                          onSuggest={() => suggest(question.id)}
                          onSubmit={async (answerText, fromSuggestion) => {
                            const ok = await send({
                              action: 'answer',
                              questionId: question.id,
                              answerText,
                              fromSuggestion,
                            });
                            if (ok) setAnswering(null);
                          }}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}

/**
 * The answer a reader is given, and whose it is - with how much of it came
 * from the model, which every reader is told.
 */
export function AnswerShown({ question }: { question: ClassQuestion }) {
  const t = useTranslations('questions');
  const answer = officialAnswer(question);
  if (!answer) return null;
  const aiUse = answer.source === 'group' ? (question.answerAiUse ?? 'none') : 'none';
  return (
    <div className="border-brand-300 mt-3 border-l-2 pl-3">
      <p className="text-sm whitespace-pre-line">{answer.text}</p>
      <p className="text-muted mt-1 text-xs" data-testid="answer-byline">
        {answer.source === 'final'
          ? `${t('settledBy', { name: question.finalizedByName ?? '' })}${
              question.finalSource === 'lecturer' ? ` · ${t('lecturerWords')}` : ''
            }`
          : answer.source === 'ai'
            ? `${question.answeredByName ?? ''} · ${t('byAi')}`
            : `${question.answeredByName ?? ''} · ${t(
                answer.channel === 'app' ? 'inApp' : 'inClass',
              )}`}
        {aiUse === 'edited' ? ` · ${t('aiUseEdited')}` : ''}
        {aiUse === 'verbatim' ? ` · ${t('aiUseVerbatim')}` : ''}
        {question.featuredAnswer ? ` · ${t('featuredAnswer')}` : ''}
      </p>
    </div>
  );
}

/**
 * Writing one answer: the group's, or the lecturer's.
 *
 * The model's suggestion can be put in the box - a fresh one, or the one
 * already beside the question - and edited there. Sent as it stands, the
 * answer is recorded as the model's, approved by the group; reworded, as
 * drafted from it. The server makes that call from the texts; the form only
 * says the suggestion was used.
 */
function AnswerForm({
  question,
  asLecturer,
  busy,
  canSuggest,
  onSuggest,
  onSubmit,
}: {
  question: ClassQuestion;
  asLecturer: boolean;
  busy: boolean;
  canSuggest: boolean;
  onSuggest: () => Promise<string | null>;
  onSubmit: (answerText: string, fromSuggestion: boolean) => Promise<void>;
}) {
  const t = useTranslations('questions');
  const [text, setText] = useState('');
  const [fromSuggestion, setFromSuggestion] = useState(false);
  const [thinking, setThinking] = useState(false);

  function takeSuggestion(suggestion: string) {
    setText(suggestion);
    setFromSuggestion(true);
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        await onSubmit(text, fromSuggestion);
      }}
      className="space-y-2"
      data-testid="answer-form"
    >
      {asLecturer ? <p className="text-muted text-xs">{t('lecturerAnswerHint')}</p> : null}
      <div className="flex flex-wrap gap-2">
        {canSuggest ? (
          <Button
            variant="ghost"
            disabled={busy || thinking}
            onClick={async () => {
              setThinking(true);
              try {
                const suggestion = await onSuggest();
                if (suggestion) takeSuggestion(suggestion);
              } finally {
                setThinking(false);
              }
            }}
          >
            {thinking ? t('aiSuggesting') : t('aiSuggest')}
          </Button>
        ) : null}
        {question.aiSuggestion ? (
          <Button
            variant="ghost"
            disabled={busy || thinking}
            onClick={() => takeSuggestion(question.aiSuggestion!.text)}
          >
            {t('aiUseExisting')}
          </Button>
        ) : null}
      </div>
      {fromSuggestion ? (
        <p className="text-xs text-[var(--tone-warning-fg)]" data-testid="ai-draft-note">
          {asLecturer ? t('aiDraftNoteLecturer') : t('aiDraftNote')}
        </p>
      ) : null}
      <Textarea
        name="answerText"
        required
        minLength={10}
        maxLength={4000}
        rows={4}
        value={text}
        // While the model writes, the box waits: what it brings replaces it.
        readOnly={thinking}
        onChange={(event) => setText(event.target.value)}
        aria-label={asLecturer ? t('lecturerAnswer') : t('recordAnswer')}
      />
      <Button type="submit" disabled={busy || thinking}>
        {t('saveAnswer')}
      </Button>
    </form>
  );
}

/**
 * What a student sees when their question looks like one already asked: the
 * other question (never who asked it), its answer when it has one, and three
 * ways on. None of them is a dead end.
 */
function SimilarPanel({
  check,
  busy,
  onInterest,
  onRewrite,
  onSendAnyway,
}: {
  check: SimilarityCheck;
  busy: boolean;
  onInterest: (match: SimilarityCheck['matches'][number]) => void;
  onRewrite: () => void;
  onSendAnyway: () => void;
}) {
  const t = useTranslations('questions.similar');
  return (
    <section
      data-testid="similar-panel"
      aria-live="polite"
      className="rounded-xl border-2 border-[var(--tint-project-edge)] bg-[var(--tint-project-bg)] p-4 sm:p-5"
    >
      <h3 className="text-base font-semibold">
        {check.matches.length === 1 ? t('titleOne') : t('titleMany')}
      </h3>
      <p className="text-muted mt-1 text-sm">{t('explain')}</p>

      <ul className="mt-4 space-y-3">
        {check.matches.map((match) => (
          <li key={match.id} className="surface-card rounded-xl p-4" data-testid="similar-match">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={match.source === 'session' ? 'info' : 'neutral'}>
                {match.source === 'session' ? t('fromSession') : t('fromBank')}
              </Badge>
              <span className="text-muted text-xs">
                {t('interestCount', { count: match.interest })}
              </span>
            </div>
            <p className="mt-2 text-sm">{match.text}</p>
            {match.answer ? (
              <div className="border-brand-300 mt-2 border-l-2 pl-3">
                <p className="text-muted text-xs font-semibold">{t('answerSoFar')}</p>
                <p className="mt-1 text-sm">{match.answer}</p>
              </div>
            ) : null}
            <div className="mt-3">
              <Button variant="ghost" disabled={busy} onClick={() => onInterest(match)}>
                {match.interested ? t('alreadyMarked') : t('markInterest')}
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {check.deeperAngle ? (
        <p className="mt-4 rounded-lg bg-[var(--tone-info-bg)] px-3 py-2 text-sm text-[var(--tone-info-fg)]">
          {t('angle')} {check.deeperAngle}
        </p>
      ) : null}

      <p className="text-muted mt-4 text-xs">{t('stillCounts')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button disabled={busy} onClick={onRewrite}>
          {t('rewrite')}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={onSendAnyway}>
          {t('sendAnyway')}
        </Button>
      </div>
    </section>
  );
}
