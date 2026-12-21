import { describe, expect, it } from 'vitest';
import { askHelp } from '../src/services/helpSearch';

// 20 questions a visitor might type, each with the answer it should get. Written before the first run.
const QUESTIONS: [string, string][] = [
  ['Do I need to create an account?', 'accounts'],
  ['Is this traffic data live?', 'live'],
  ['Does it show live traffic in Hyderabad?', 'cities'],
  ['What is the Bay Area forecast?', 'gnn'],
  ['How accurate is the graph neural network?', 'gnn-accuracy'],
  ['Does the graph actually help compared with no graph?', 'gnn-accuracy'],
  ['How do I report an accident?', 'report'],
  ['Where is my data stored?', 'data'],
  ['How can I delete everything I saved?', 'delete'],
  ['Can I export my alerts?', 'delete'],
  ['Does it work without internet?', 'offline'],
  ['Is the Neura-X city real?', 'demo'],
  ['Can it predict crashes?', 'crash'],
  ['Does it use ChatGPT or Gemini?', 'llm'],
  ['How do I switch to dark mode?', 'theme'],
  ['Why is the map blank?', 'map-blank'],
  ['Which services get my search text?', 'services'],
  ['Can it read the briefing aloud in Telugu?', 'voice'],
  ['What does the Traffic Predictor do?', 'nyc-forecast'],
  ['I found a bug, where do I tell you?', 'bug'],
];

// Questions about other things: no answer is better than a wrong one.
const OFF_TOPIC = ['What is the capital of France?', 'Write me a poem about cats', 'Best biryani recipe', 'Who won the cricket match yesterday?', 'Tell me a joke'];

describe('Ask about MargaNetra', () => {
  const results = QUESTIONS.map(([q, want]) => ({ q, want, got: askHelp(q)?.doc.id ?? null }));
  it('answers at least 18 of the 20 questions with the right answer', () => {
    const right = results.filter((r) => r.got === r.want).length;
    console.log(`help accuracy ${right}/20`, results.filter((r) => r.got !== r.want));
    expect(right).toBeGreaterThanOrEqual(18);
  });
  it('gives no answer to questions about other things', () => {
    expect(OFF_TOPIC.map((q) => askHelp(q)?.doc.id ?? null)).toEqual(OFF_TOPIC.map(() => null));
  });
  it('treats pasted markup as words, never as code', () => {
    expect(() => askHelp('<script>alert(1)</script>'.repeat(200))).not.toThrow();
  });
});
