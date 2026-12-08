/**
 * "Has somebody already asked this?" - the cheap half of the answer.
 *
 * Before a model is asked whether two questions mean the same thing, the words
 * are compared. Most repeats on a wall are near-copies ("Shopify kiếm tiền từ
 * đâu?" / "Shopify kiếm tiền từ những nguồn nào?"), and those need no model at
 * all. The comparison ignores case, Vietnamese tone marks and the small words
 * every question has, so it is the words that carry the meaning that count.
 *
 * It is a filter, not a judge: a score says "worth a closer look", and a
 * student is never stopped by it - they are shown the other question and
 * choose.
 */

/** Words that appear in nearly every question, in either language. */
const STOPWORDS = new Set([
  // Vietnamese, without tone marks (matching is done on stripped text).
  'la',
  'cua',
  'va',
  'co',
  'khong',
  'nhung',
  'cac',
  'mot',
  'nhu',
  'the',
  'nao',
  'gi',
  'de',
  'trong',
  'cho',
  'voi',
  'duoc',
  'thi',
  'ma',
  'tai',
  'sao',
  'vi',
  've',
  'tu',
  'den',
  'neu',
  'khi',
  'da',
  'se',
  'dang',
  'nay',
  'do',
  'ban',
  'nhom',
  'em',
  'anh',
  'chi',
  'theo',
  'o',
  'hay',
  'hoac',
  'bao',
  'nhieu',
  'lam',
  // English.
  'the',
  'a',
  'an',
  'of',
  'to',
  'in',
  'and',
  'or',
  'is',
  'are',
  'was',
  'were',
  'what',
  'which',
  'how',
  'why',
  'does',
  'do',
  'did',
  'for',
  'on',
  'with',
  'your',
  'you',
  'group',
  'it',
  'its',
  'this',
  'that',
  'be',
  'can',
  'would',
  'should',
  'from',
  'by',
  'as',
  'at',
  'if',
]);

/** Lower case, tone marks and punctuation removed, spaces collapsed. */
export function normaliseQuestion(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words of a question that carry its meaning. */
export function contentWords(text: string): string[] {
  return normaliseQuestion(text)
    .split(' ')
    .filter((word) => word.length > 1 && !STOPWORDS.has(word));
}

function bigrams(words: readonly string[]): Set<string> {
  const pairs = new Set<string>();
  for (let index = 0; index + 1 < words.length; index += 1) {
    pairs.add(`${words[index]} ${words[index + 1]}`);
  }
  return pairs;
}

function overlap(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const item of a) if (b.has(item)) shared += 1;
  return shared;
}

/**
 * How alike two questions are in their words, from 0 (nothing shared) to 1.
 *
 * Two readings, the larger wins: the share of the shorter question's words the
 * other one also uses (a short question wholly inside a long one is a repeat),
 * and word pairs in common (the same phrase, not just the same vocabulary).
 * Vietnamese meaning lives in two-syllable words, so the pairs matter there.
 */
export function wordSimilarity(a: string, b: string): number {
  const wordsA = contentWords(a);
  const wordsB = contentWords(b);
  if (wordsA.length === 0 || wordsB.length === 0) return 0;

  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  const containment = overlap(setA, setB) / Math.min(setA.size, setB.size);

  const pairsA = bigrams(wordsA);
  const pairsB = bigrams(wordsB);
  const dice =
    pairsA.size + pairsB.size === 0
      ? 0
      : (2 * overlap(pairsA, pairsB)) / (pairsA.size + pairsB.size);

  // A question of one or two meaningful words matches anything that mentions
  // them; damp containment there so "Shopify?" does not repeat every question.
  const damp = Math.min(setA.size, setB.size) < 3 ? 0.6 : 1;
  return Math.max(containment * damp * 0.9, dice);
}

/** At or above this, the words alone say it is the same question. */
export const WORDS_SAME_THRESHOLD = 0.7;
/** At or above this, the words are close enough to ask the model. */
export const WORDS_CANDIDATE_THRESHOLD = 0.2;

/**
 * How much a question matters to the people who read it.
 *
 * Interest from this class and from later cohorts, every other question that
 * was found to ask the same thing (each is somebody who wanted it), and the
 * lecturer's mark that it is worth reading again. Interest is the bulk of it on
 * purpose: it is the one signal every student gives.
 */
export function questionImportance(input: {
  upvotes: number;
  interestLater?: number;
  duplicates: number;
  featured: boolean;
}): number {
  return (
    input.upvotes + (input.interestLater ?? 0) + 2 * input.duplicates + (input.featured ? 3 : 0)
  );
}

/** For each question, how many others were sent as asking the same thing. */
export function duplicateCounts(
  questions: readonly { id: string; similarToId?: string | null }[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const question of questions) {
    if (!question.similarToId || question.similarToId === question.id) continue;
    counts.set(question.similarToId, (counts.get(question.similarToId) ?? 0) + 1);
  }
  return counts;
}
