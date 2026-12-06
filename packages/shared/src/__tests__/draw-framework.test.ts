import { describe, expect, it } from 'vitest';
import {
  BUILT_IN_POLICIES,
  DEFAULT_PRESENTATION_POLICY,
  DRAW_PRESENTATION_POLICY,
  acceptsFile,
  acceptsLink,
  assignmentProgress,
  assignmentSchema,
  builtInPolicy,
  presentationPolicySchema,
  validateLink,
  youtubeVideoId,
} from '../index';

/**
 * A class that draws its presenting groups by lot (plan 06/12/2026, part B):
 * the framework it runs under, the YouTube link its video must be, and a case
 * set with no presentation date.
 */

describe('the YouTube video a link points at', () => {
  it('reads the forms students paste', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/live/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    ]) {
      expect(youtubeVideoId(url), url).toBe('dQw4w9WgXcQ');
    }
  });

  it('refuses what is not one video', () => {
    for (const url of [
      'http://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/@ftu',
      'https://www.youtube.com/playlist?list=PL123',
      'https://www.youtube.com/watch?v=short',
      'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
      'https://drive.google.com/file/d/xyz/view',
      'youtube.com/watch?v=dQw4w9WgXcQ',
    ]) {
      expect(youtubeVideoId(url), url).toBeNull();
    }
  });

  it('is what a YouTube-only deliverable demands; a plain link takes anything https', () => {
    expect(validateLink('https://youtu.be/dQw4w9WgXcQ', ['YOUTUBE'])).toBeNull();
    expect(validateLink('https://vimeo.com/123', ['YOUTUBE'])?.messageKey).toBe(
      'errors.linkNotYoutube',
    );
    expect(validateLink('http://youtu.be/dQw4w9WgXcQ', ['YOUTUBE'])?.messageKey).toBe(
      'errors.linkNotHttps',
    );
    expect(validateLink('https://vimeo.com/123', ['LINK', 'YOUTUBE'])).toBeNull();
    expect(validateLink('https://youtu.be/dQw4w9WgXcQ', ['PDF'])?.messageKey).toBe(
      'errors.deliverableIsNotALink',
    );
  });
});

describe('what a deliverable can be handed in as', () => {
  it('offers both ways where both are allowed', () => {
    expect(acceptsFile(['PDF', 'PPTX', 'LINK'])).toBe(true);
    expect(acceptsLink(['PDF', 'PPTX', 'LINK'])).toBe(true);
    expect(acceptsFile(['YOUTUBE'])).toBe(false);
    expect(acceptsLink(['YOUTUBE'])).toBe(true);
    expect(acceptsLink(['PDF'])).toBe(false);
  });
});

describe('the draw framework', () => {
  it('is a valid framework, built in beside the standard one', () => {
    expect(presentationPolicySchema.safeParse(DRAW_PRESENTATION_POLICY).success).toBe(true);
    expect(BUILT_IN_POLICIES).toContain(DRAW_PRESENTATION_POLICY);
    expect(builtInPolicy(DRAW_PRESENTATION_POLICY.id, DRAW_PRESENTATION_POLICY.version)).toBe(
      DRAW_PRESENTATION_POLICY,
    );
    expect(builtInPolicy(DRAW_PRESENTATION_POLICY.id, '1999.1')).toBeNull();
  });

  it('requires the presentation and the YouTube video, and nothing else', () => {
    const required = DRAW_PRESENTATION_POLICY.deliverables.filter((item) => item.required);
    expect(required.map((item) => [item.id, item.formats])).toEqual([
      ['slides-pdf', ['PDF', 'PPTX', 'LINK']],
      ['presentation-video', ['YOUTUBE']],
    ]);
    expect(DRAW_PRESENTATION_POLICY.deliverables).toHaveLength(6);
  });

  it('marks and times exactly as the standard framework does', () => {
    expect(DRAW_PRESENTATION_POLICY.rubric).toEqual(DEFAULT_PRESENTATION_POLICY.rubric);
    expect(DRAW_PRESENTATION_POLICY.grading).toEqual(DEFAULT_PRESENTATION_POLICY.grading);
  });
});

describe('a case set before the day is drawn', () => {
  it('has a deadline and no presentation date', () => {
    const parsed = assignmentSchema.safeParse({
      id: 'A1',
      classId: 'C',
      groupId: 'G',
      caseStudyId: 'K',
      caseVersionId: 'v1',
      policyId: DRAW_PRESENTATION_POLICY.id,
      policyVersion: DRAW_PRESENTATION_POLICY.version,
      rubricVersion: '1',
      submissionDeadline: '2026-12-20T10:00:00.000Z',
      fixedDeadline: true,
      status: 'submission_open',
    });
    expect(parsed.success).toBe(true);
  });

  it('names what is still owed', () => {
    const progress = assignmentProgress({
      requiredDeliverables: DRAW_PRESENTATION_POLICY.deliverables,
      submitted: [{ deliverableId: 'slides-pdf', isLate: false }],
      submissionDeadline: '2099-01-01T00:00:00.000Z',
      nowMs: Date.parse('2026-12-07T00:00:00.000Z'),
      marked: false,
      published: false,
    });
    expect(progress.missingIds).toEqual(['presentation-video']);
    expect(progress.state).toBe('awaiting');
  });
});
