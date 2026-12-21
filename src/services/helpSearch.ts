// "Ask about MargaNetra": BM25 keyword retrieval over the written answers in src/data/appHelp.ts. Offline, no model.
// Below MIN_SCORE it gives no answer rather than a wrong one. Measured in tests/help.test.ts.
import { APP_HELP, type HelpDoc } from '../data/appHelp';

const STOP = new Set('a an and are as at be but by can do does for from has have how i if in is it its my of on or so that the this to was what when where which who why will with you your me we our there these those any app marganetra please'.split(' '));
// ponytail: crude suffix stemming; swap for a Porter stemmer if recall on plurals and tenses is poor
const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w);
export const terms = (text: string): string[] => (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);

const K1 = 1.5, B = 0.75, MIN_SCORE = 2.5;
// topic counted twice: a match in the title is stronger evidence
const docTerms = APP_HELP.map((d) => terms(`${d.topic} ${d.topic} ${d.keywords} ${d.answer}`));
// An answer counts only if the question shares a word with its topic or keywords, not just with its wording.
const keyTerms = APP_HELP.map((d) => new Set(terms(`${d.topic} ${d.keywords}`)));
const avgLen = docTerms.reduce((s, t) => s + t.length, 0) / docTerms.length;
const df = new Map<string, number>();
for (const t of docTerms) for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1);
const idf = (w: string) => Math.log(1 + (docTerms.length - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));

/** The best answer for a question, or null when nothing matches well enough. */
export function askHelp(question: string): { doc: HelpDoc; score: number } | null {
  const q = [...new Set(terms(question.slice(0, 500)))];
  let best: { doc: HelpDoc; score: number } | null = null;
  docTerms.forEach((t, i) => {
    let score = 0;
    for (const w of q) {
      const f = t.filter((x) => x === w).length;
      if (f) score += idf(w) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * t.length) / avgLen)));
    }
    if (!q.some((w) => keyTerms[i].has(w))) return;
    if (!best || score > best.score) best = { doc: APP_HELP[i], score };
  });
  return best && (best as { score: number }).score >= MIN_SCORE ? best : null;
}
