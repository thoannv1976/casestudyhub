import {
  AiBudgetSpentError,
  AiNotConfiguredError,
  AiResponseError,
  AppError,
} from '@casestudyhub/core';

/**
 * A model call's failure, as a message the reader can act on. The detail of
 * an unusable response names a vendor endpoint and a status code: it goes to
 * the server log, not to the page.
 */
export function aiErrorToAppError(error: unknown): unknown {
  if (error instanceof AiNotConfiguredError || error instanceof AiBudgetSpentError) {
    return new AppError('POLICY_VIOLATION', error.messageKey);
  }
  if (error instanceof AiResponseError) {
    console.error('AI response unusable:', error.message);
    return new AppError('INTERNAL', error.messageKey);
  }
  return error;
}
