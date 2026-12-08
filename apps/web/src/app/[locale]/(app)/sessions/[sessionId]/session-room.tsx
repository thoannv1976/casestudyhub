'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  answersDueAt,
  questionWindowOpen,
  questionsCloseAt,
  type AfterClassQa,
  type ClassQuestion,
  type PeerReview,
  type PresentationPolicy,
  type PresentationSession,
} from '@casestudyhub/shared';
import type { SessionAskers } from '@casestudyhub/core';
import { Badge, Card, CardTitle } from '@/components/ui/card';
import { Link } from '@/i18n/navigation';
import { PeerReviewForm } from './peer-review';
import { QuestionWall } from './question-wall';
import { SessionTimer } from './session-timer';

/**
 * The live part of the room, driven by one poll.
 *
 * The clock, the question wall and the scoring form all depend on the same
 * thing: what the lecturer has opened. Before this, each was rendered once on
 * the server, so a lecturer opening scoring reached nobody until every student
 * in the room pressed reload. Now one request every ten seconds carries the
 * session's state alongside the questions, and the three panels read it.
 *
 * One poll for the whole room rather than one per panel: sixty students at
 * three requests each would be eighteen a second for the same information.
 */
export const ROOM_POLL_MS = 10_000;

export interface RoomState {
  session: PresentationSession;
  questions: ClassQuestion[];
  myVotes: string[];
  ownReview: PeerReview | null;
  isPresenter: boolean;
  /** Staff only: who in the class has asked, and who has not. */
  askers?: SessionAskers | null;
}

export function SessionRoom({
  sessionId,
  policy,
  afterClassQa,
  initial,
  ownUid,
  isStaff,
  isStudent,
  title,
  subtitle,
  liveQaUrl = null,
  presenters = [],
}: {
  sessionId: string;
  /** The presenting group, so the short scoring form can name each member. */
  presenters?: { uid: string; fullName: string }[];
  /** The class asks its questions in ClassInteract during class, when set. */
  liveQaUrl?: string | null;
  /** The framework this session runs under, frozen when the case was set. */
  policy: PresentationPolicy;
  /** How long asking and answering stay open after the session ends. */
  afterClassQa: AfterClassQa;
  initial: RoomState;
  ownUid: string;
  isStaff: boolean;
  isStudent: boolean;
  /** The heading lives here because the badge beside it is live state. */
  title: string;
  subtitle: string;
}) {
  const t = useTranslations('session');
  const tQuestions = useTranslations('questions');
  // Read once: the windows are dated in days, and the server decides anyway.
  const [now] = useState(() => Date.now());
  const tPeer = useTranslations('peerReview');

  const [room, setRoom] = useState(initial);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/sessions/${sessionId}/room`);
    if (!response.ok) return;
    const body = (await response.json()) as Partial<RoomState>;
    if (!body.session) return;
    setRoom({
      session: body.session,
      questions: body.questions ?? [],
      myVotes: body.myVotes ?? [],
      ownReview: body.ownReview ?? null,
      isPresenter: body.isPresenter ?? false,
      askers: body.askers ?? null,
    });
  }, [sessionId]);

  useEffect(() => {
    const id = setInterval(() => void refresh(), ROOM_POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const { session, isPresenter } = room;
  const questionsOpen = questionWindowOpen(session, afterClassQa, now);
  // The nudge on a student's phone: every student but the presenters owes
  // the group one question.
  const owesQuestion =
    isStudent &&
    !isPresenter &&
    questionsOpen &&
    !room.questions.some((question) => question.askedByUid === ownUid);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="text-muted mt-2 text-sm">{subtitle}</p>
        </div>
        <Badge tone={session.status === 'completed' ? 'neutral' : 'info'}>
          {t(`status.${session.status}`)}
        </Badge>
      </div>
      {liveQaUrl && session.status !== 'completed' ? (
        <a
          href={liveQaUrl}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="live-qa-link"
          className="bg-brand-600 hover:bg-brand-700 inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-white"
        >
          {t('liveQaLink')}
        </a>
      ) : null}

      {owesQuestion ? (
        <div
          role="status"
          data-testid="ask-reminder"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
        >
          {t('askReminder')}
        </div>
      ) : null}

      {isStaff && room.askers ? (
        <Card>
          <CardTitle>{t('askersTitle')}</CardTitle>
          <div className="mt-3 space-y-2 text-sm" data-testid="room-askers">
            <p>{t('askersCount', { asked: room.askers.asked, expected: room.askers.expected })}</p>
            {room.askers.missing > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {room.askers.rows
                  .filter((row) => !row.asked)
                  .map((row) => (
                    <li key={row.studentUid} className="surface-card rounded-full px-3 py-1">
                      <span className="font-mono text-xs">{row.studentId}</span> {row.fullName}
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-muted">{t('everyoneAsked')}</p>
            )}
            <Link
              href={`/teaching/${session.classId}/questions/${sessionId}`}
              className="text-brand-600 dark:text-brand-300 font-medium underline"
            >
              {t('questionBoardLink')}
            </Link>
          </div>
        </Card>
      ) : null}

      <Card>
        <CardTitle>{t('timerTitle')}</CardTitle>
        <div className="mt-4">
          <SessionTimer
            session={session}
            policy={policy}
            canControl={isStaff}
            onChanged={refresh}
          />
        </div>
      </Card>

      {isStudent && !isPresenter ? (
        <Card>
          <CardTitle>{tPeer('title')}</CardTitle>
          <div className="mt-4">
            <PeerReviewForm
              sessionId={sessionId}
              rubric={policy.rubric}
              mode={session.audienceScoring ?? 'rubric'}
              presenters={presenters}
              own={room.ownReview}
              open={session.peerReviewOpen}
              onChanged={refresh}
            />
          </div>
        </Card>
      ) : null}

      <Card>
        <CardTitle icon="chat" tone="case">
          {tQuestions('title')}
        </CardTitle>
        <p className="text-muted mt-2 text-sm">{tQuestions('purpose')}</p>
        <div className="mt-4">
          <QuestionWall
            sessionId={sessionId}
            caseStudyId={session.caseStudyId ?? null}
            questions={room.questions}
            votes={room.myVotes}
            ownUid={ownUid}
            isStaff={isStaff}
            isPresenter={isPresenter}
            canAsk={isStudent && !isPresenter}
            questionsOpen={questionsOpen}
            questionsCloseAt={questionsCloseAt(session, afterClassQa)}
            answersDueAt={answersDueAt(session, afterClassQa)}
            afterSession={session.status === 'completed'}
            onChanged={refresh}
          />
        </div>
      </Card>
    </div>
  );
}
