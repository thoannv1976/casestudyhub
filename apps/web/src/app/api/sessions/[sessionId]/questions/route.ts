import { NextResponse, type NextRequest } from 'next/server';
import {
  aiProviderSchema,
  aiUseOf,
  answerChannelFor,
  answerQuestionSchema,
  answerWindowOpen,
  askQuestionSchema,
  checkQuestionSchema,
  redactForViewer,
  suggestAnswerSchema,
  suggestionForGroup,
} from '@casestudyhub/shared';
import {
  AppError,
  answerQuestion,
  askQuestion,
  assertCanManageClass,
  assertCanViewClass,
  checkQuestionSimilarity,
  findMembership,
  getSession,
  getQuestion,
  getUserProfile,
  listSessionQuestions,
  qaPolicyOfClass,
  reviewQuestion,
  selectQuestion,
  suggestAnswer,
  toggleUpvote,
  votesOf,
} from '@casestudyhub/core';
import { requireSessionUser } from '@casestudyhub/core/auth/session';
import { respondWithError } from '@/lib/api/respond';
import { aiErrorToAppError } from '@/lib/api/ai-errors';

export const dynamic = 'force-dynamic';
// One question's suggestion is one model call, which can take a while.
export const maxDuration = 120;

/** Everyone in the class reads the wall; the identities shown are filtered in the page. */
export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const caller = await requireSessionUser();
    const { sessionId } = await context.params;

    const session = await getSession(sessionId);
    if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');
    await assertCanViewClass(caller, session.classId);

    const [questions, myVotes, membership] = await Promise.all([
      listSessionQuestions(sessionId),
      votesOf(caller.uid, sessionId),
      findMembership(session.classId, caller.uid),
    ]);

    // Anonymity is applied here, not in the markup: the browser receives only
    // what this viewer is entitled to see.
    const isPresenter = membership?.groupId === session.groupId;
    const viewer = {
      uid: caller.uid,
      isStaff: caller.role === 'admin' || caller.role === 'lecturer',
      isPresenter,
      aiHelpOn: isPresenter
        ? (await qaPolicyOfClass(session.classId)).afterClassQa.groupAiHelp > 0
        : false,
    };

    return NextResponse.json({
      questions: questions.map((question) => redactForViewer(question, viewer)),
      myVotes,
    });
  } catch (error) {
    return respondWithError(error);
  }
}

/**
 * One endpoint for what happens on the wall: checking a question before it is
 * sent, asking, marking interest, the group choosing what to answer, asking
 * the model for a suggestion, and recording the answer given - the group's,
 * or the lecturer's.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const caller = await requireSessionUser();
    const { sessionId } = await context.params;

    const session = await getSession(sessionId);
    if (!session) throw new AppError('NOT_FOUND', 'errors.sessionNotFound');
    await assertCanViewClass(caller, session.classId);

    const body = (await request.json()) as Record<string, unknown>;
    const profile = await getUserProfile(caller.uid);
    const membership = await findMembership(session.classId, caller.uid);
    const isPresenter = membership?.groupId === session.groupId;
    const isStaff = caller.role === 'admin' || caller.role === 'lecturer';

    switch (body.action) {
      case 'ask': {
        if (!profile?.studentId) {
          throw new AppError('POLICY_VIOLATION', 'errors.studentIdRequiredToJoin');
        }
        const input = askQuestionSchema.parse(body);
        const question = await askQuestion(
          caller,
          sessionId,
          { fullName: profile.fullName, studentId: profile.studentId },
          {
            category: input.category,
            text: input.text,
            roleId: input.roleId,
            anonymousToClass: input.anonymousToClass,
            similarToId: input.similarToId,
            similarSource: input.similarSource,
            similarCheckedBy: input.similarCheckedBy,
          },
        );
        return NextResponse.json({ question }, { status: 201 });
      }

      case 'check': {
        // Nothing is stored: the asker is shown what looks like theirs and
        // decides. The presenting group is refused at 'ask', not here.
        const input = checkQuestionSchema.parse(body);
        return NextResponse.json(await checkQuestionSimilarity(caller, sessionId, input.text));
      }

      case 'upvote': {
        const upvotes = await toggleUpvote(caller, String(body.questionId ?? ''));
        return NextResponse.json({ upvotes });
      }

      case 'select': {
        // The group being asked chooses what it will answer aloud.
        if (!isPresenter && !isStaff) throw new AppError('FORBIDDEN', 'errors.notPresentingGroup');
        await selectQuestion(caller, String(body.questionId ?? ''), body.selected === true);
        return NextResponse.json({ ok: true });
      }

      case 'suggest': {
        // The model's suggestion for one question: for the group being asked,
        // within the class's cap, or for the lecturer of the class.
        const input = suggestAnswerSchema.parse(body);
        const question = await getQuestion(input.questionId);
        if (!question || question.sessionId !== sessionId) {
          throw new AppError('NOT_FOUND', 'errors.questionNotFound');
        }
        if (isStaff) {
          await assertCanManageClass(caller, session.classId);
          const chosen = aiProviderSchema.safeParse(body.provider);
          return NextResponse.json(
            await suggestAnswer(caller, question.id, {
              provider: chosen.success ? chosen.data : undefined,
            }),
          );
        }
        if (!isPresenter) throw new AppError('FORBIDDEN', 'errors.notPresentingGroup');
        const { afterClassQa } = await qaPolicyOfClass(session.classId);
        if (!answerWindowOpen(session, afterClassQa, Date.now())) {
          throw new AppError('POLICY_VIOLATION', 'errors.answersClosed');
        }
        if (afterClassQa.groupAiHelp <= 0) {
          throw new AppError('POLICY_VIOLATION', 'errors.aiHelpOff');
        }
        return NextResponse.json(
          await suggestAnswer(caller, question.id, {
            group: { groupId: session.groupId, limit: afterClassQa.groupAiHelp },
          }),
        );
      }

      case 'answer': {
        const input = answerQuestionSchema.parse(body);
        const question = await getQuestion(input.questionId);
        if (!question || question.sessionId !== sessionId) {
          throw new AppError('NOT_FOUND', 'errors.questionNotFound');
        }
        if (isStaff) {
          // The lecturer's answer is settled as the lecturer's: it does not
          // stand in for the group, nor count as a member having answered.
          await assertCanManageClass(caller, session.classId);
          await reviewQuestion(caller, profile?.fullName ?? caller.email, {
            questionId: question.id,
            finalAnswer: input.answerText,
          });
          return NextResponse.json({ ok: true });
        }
        if (!isPresenter) throw new AppError('FORBIDDEN', 'errors.notPresentingGroup');
        // After the session the group answers in writing, until the date the
        // class set.
        const { afterClassQa } = await qaPolicyOfClass(session.classId);
        if (!answerWindowOpen(session, afterClassQa, Date.now())) {
          throw new AppError('POLICY_VIOLATION', 'errors.answersClosed');
        }
        await answerQuestion(
          caller,
          profile?.fullName ?? caller.email,
          question.id,
          input.answerText,
          answerChannelFor(session, question),
          // Judged against the suggestion the group was given, not taken from
          // the form: the class reads this beside the answer.
          aiUseOf(
            input.answerText,
            suggestionForGroup(question, afterClassQa.groupAiHelp > 0)
              ? question.aiSuggestion?.text
              : null,
            input.fromSuggestion === true,
          ),
        );
        return NextResponse.json({ ok: true });
      }

      default:
        throw new AppError('VALIDATION_FAILED', 'errors.unknownKind');
    }
  } catch (error) {
    return respondWithError(aiErrorToAppError(error));
  }
}
