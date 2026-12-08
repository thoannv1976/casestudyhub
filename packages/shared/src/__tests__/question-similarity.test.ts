import { describe, expect, it } from 'vitest';
import {
  WORDS_CANDIDATE_THRESHOLD,
  WORDS_SAME_THRESHOLD,
  contentWords,
  duplicateCounts,
  normaliseQuestion,
  questionImportance,
  wordSimilarity,
} from '../index';

describe('comparing two questions by their words', () => {
  it('ignores tone marks, case and punctuation', () => {
    expect(normaliseQuestion('Shopify KIẾM TIỀN từ đâu?!')).toBe('shopify kiem tien tu dau');
    expect(normaliseQuestion('Đối thủ')).toBe('doi thu');
  });

  it('keeps the words that carry the meaning', () => {
    expect(contentWords('What is the main source of revenue for Shopify?')).toEqual([
      'main',
      'source',
      'revenue',
      'shopify',
    ]);
  });

  it('calls a near-copy in Vietnamese the same question', () => {
    const score = wordSimilarity(
      'Shopify kiếm tiền từ những nguồn nào?',
      'Shopify kiếm tiền từ nguồn nào là chính?',
    );
    expect(score).toBeGreaterThanOrEqual(WORDS_SAME_THRESHOLD);
  });

  it('calls a near-copy in English the same question', () => {
    const score = wordSimilarity(
      'Which figure shows the marketplace is more profitable?',
      'Which figure shows that the marketplace is the more profitable one?',
    );
    expect(score).toBeGreaterThanOrEqual(WORDS_SAME_THRESHOLD);
  });

  it('does not call two questions on the same company the same question', () => {
    const score = wordSimilarity(
      'Shopify kiếm tiền từ những nguồn nào?',
      'Shopify nên mở rộng sang thị trường Đông Nam Á như thế nào?',
    );
    expect(score).toBeLessThan(WORDS_SAME_THRESHOLD);
  });

  it('sends a paraphrase to the model rather than deciding it', () => {
    const score = wordSimilarity(
      'How does Shopify make money?',
      'What are the revenue streams through which Shopify makes its money?',
    );
    expect(score).toBeGreaterThanOrEqual(WORDS_CANDIDATE_THRESHOLD);
    expect(score).toBeLessThan(WORDS_SAME_THRESHOLD);
  });

  it('scores nothing in common as nothing', () => {
    expect(wordSimilarity('Lazada logistics?', 'Tiki return policy')).toBe(0);
    expect(wordSimilarity('', 'Anything at all')).toBe(0);
  });

  it('is the same whichever way round it is asked', () => {
    const a = 'Why did Tiki invest in its own warehouses?';
    const b = 'Why Tiki invested in own warehouses instead of partners';
    expect(wordSimilarity(a, b)).toBeCloseTo(wordSimilarity(b, a), 10);
  });
});

describe('how much a question matters', () => {
  it('counts interest from every cohort, repeats and the lecturer’s mark', () => {
    expect(
      questionImportance({ upvotes: 4, interestLater: 2, duplicates: 1, featured: true }),
    ).toBe(4 + 2 + 2 + 3);
    expect(questionImportance({ upvotes: 0, duplicates: 0, featured: false })).toBe(0);
  });

  it('counts each question sent as a repeat of another toward that other one', () => {
    const counts = duplicateCounts([
      { id: 'a' },
      { id: 'b', similarToId: 'a' },
      { id: 'c', similarToId: 'a' },
      { id: 'd', similarToId: 'b' },
      { id: 'e', similarToId: 'e' },
    ]);
    expect(counts.get('a')).toBe(2);
    expect(counts.get('b')).toBe(1);
    expect(counts.has('e')).toBe(false);
  });
});
