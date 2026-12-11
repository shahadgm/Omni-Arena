import assert from 'node:assert/strict';
import {
  parseQuizImportText,
  sanitizePublicQuizQuestion,
  evaluateQuizQuestionAnswer,
  buildLiveQuizRevealPayload,
  normalizeQuizQuestion
} from '../api/_lib/quizQuestions.js';

const sampleBlockImport = `
Q: Which gas makes up most of Earth's atmosphere?
- Oxygen
* Nitrogen
- Carbon Dioxide
- Argon

Q: Who formulated the theory of relativity?
= Albert Einstein
= Einstein

TRUE: Sound travels faster in water than in air.

FALSE: Venus is the coldest planet in the solar system.

MATCH: Match each country to its capital
India = New Delhi
Japan = Tokyo
France = Paris

BLANK: The capital of [France] is [Paris] and a century has [100/hundred] years.
`;

const imported = parseQuizImportText(sampleBlockImport, { section: 'General', defaultDurationSec: 25, defaultPoints: 10 });
assert.equal(imported.length, 6, 'Parses all 6 questions separated by blank lines');

// 1. MCQ checks (* marks right option at any line)
assert.equal(imported[0].type, 'mcq');
assert.deepEqual(imported[0].options, ['Oxygen', 'Nitrogen', 'Carbon Dioxide', 'Argon']);
assert.equal(imported[0].correctOptionIndex, 1);

// 2. Multi-answer typed question (= lines)
assert.equal(imported[1].type, 'text');
assert.deepEqual(imported[1].acceptedAnswers, ['Albert Einstein', 'Einstein']);
assert.equal(evaluateQuizQuestionAnswer(imported[1], '  einstein ').isCorrect, true);
assert.equal(evaluateQuizQuestionAnswer(imported[1], 'Albert  Einstein').isCorrect, true);
assert.equal(evaluateQuizQuestionAnswer(imported[1], 'Newton').isCorrect, false);

// 3. True / False one-liners
assert.equal(imported[2].type, 'tf');
assert.equal(imported[2].correctAnswerBool, true);
assert.equal(imported[3].type, 'tf');
assert.equal(imported[3].correctAnswerBool, false);
assert.equal(evaluateQuizQuestionAnswer(imported[2], true).isCorrect, true);
assert.equal(evaluateQuizQuestionAnswer(imported[2], false).isCorrect, false);
assert.equal(evaluateQuizQuestionAnswer(imported[3], false).isCorrect, true);

// 4. MATCH: right options guaranteed mixed up + zero leak on sanitizePublicQuizQuestion
assert.equal(imported[4].type, 'match');
assert.deepEqual(imported[4].leftItems, ['India', 'Japan', 'France']);
const origRights = imported[4].pairs.map((p) => p.right);
assert.equal(imported[4].rightOptions.length, 3);
assert.equal(
  imported[4].rightOptions.some((r, idx) => r !== origRights[idx]),
  true,
  'Right side of MATCH must be mixed up cleanly'
);
const publicMatch = sanitizePublicQuizQuestion(imported[4], 4);
assert.equal(publicMatch.pairs, undefined, 'Public match question must never leak pairs');
assert.deepEqual(publicMatch.leftItems, ['India', 'Japan', 'France']);
assert.equal(publicMatch.rightOptions.length, 3);
assert.equal(evaluateQuizQuestionAnswer(imported[4], ['New Delhi', 'Tokyo', 'Paris']).isCorrect, true);
assert.equal(evaluateQuizQuestionAnswer(imported[4], ['Tokyo', 'New Delhi', 'Paris']).isCorrect, false);

// 5. BLANK: accepts alternatives via / + strips secret answers from public prompt
assert.equal(imported[5].type, 'blank');
assert.equal(imported[5].blankCount, 3);
const publicBlank = sanitizePublicQuizQuestion(imported[5], 5);
assert.equal(publicBlank.blanks, undefined, 'Public blank question must never expose answers');
assert.equal(publicBlank.template, undefined, 'Public blank question must never expose raw bracket template');
assert.ok(!publicBlank.question.includes('[France]'), 'Bracketed answers stripped from public prompt');
assert.equal(publicBlank.blankCount, 3);
assert.equal(evaluateQuizQuestionAnswer(imported[5], ['france', 'PARIS', 'hundred']).isCorrect, true);
assert.equal(evaluateQuizQuestionAnswer(imported[5], ['france', 'paris', '100']).isCorrect, true);
assert.equal(evaluateQuizQuestionAnswer(imported[5], ['france', 'paris', 'fifty']).isCorrect, false);

// Reveal payload sanity check
const blankReveal = buildLiveQuizRevealPayload(imported[5], [{ isCorrect: true }]);
assert.deepEqual(blankReveal.blanks, ['France', 'Paris', '100 / hundred']);
const tfReveal = buildLiveQuizRevealPayload(imported[2], [{ answer: true, isCorrect: true }, { answer: false, isCorrect: false }]);
assert.deepEqual(tfReveal.stats.optionCounts, [1, 1]);

// Legacy TSV import compatibility
const tsvImported = parseQuizImportText('mcq\tTech\tHTML?\tMarkup\tStyle\tDB\tOS\t1\t20\t5\ntext\tGeo\tCapital of Japan?\tTokyo\t20\t5');
assert.equal(tsvImported.length, 2);
assert.equal(tsvImported[0].type, 'mcq');
assert.equal(tsvImported[0].correctOptionIndex, 0);
assert.equal(tsvImported[1].type, 'text');
assert.deepEqual(tsvImported[1].acceptedAnswers, ['Tokyo']);

// Image attachment checks (IMG: syntax, HTTPS/quizimg preservation, XSS URL rejection)
const imgBlocks = parseQuizImportText(`
Q: Identify this landmark
IMG: https://example.com/taj.jpg
* Taj Mahal
- Red Fort

TRUE: This diagram shows a solar eclipse.
IMG: quizimg://imgDoc12345
`);
assert.equal(imgBlocks.length, 2);
assert.equal(imgBlocks[0].imageUrl, 'https://example.com/taj.jpg');
assert.equal(imgBlocks[1].type, 'tf');
assert.equal(imgBlocks[1].imageUrl, 'quizimg://imgDoc12345');
assert.equal(sanitizePublicQuizQuestion(imgBlocks[0], 0).imageUrl, 'https://example.com/taj.jpg');
assert.equal(sanitizePublicQuizQuestion(imgBlocks[1], 1).imageUrl, 'quizimg://imgDoc12345');

// Malformed block & unsafe URL rejection check
assert.throws(() => parseQuizImportText('Q: Bad img\nIMG: javascript:alert(1)\n* Yes\n- No'), /Image URL must be/);
assert.throws(() => normalizeQuizQuestion({ type: 'mcq', question: 'SVG XSS', imageUrl: 'data:image/svg+xml;base64,PHN2Zz4=', options: ['A', 'B'], correctOptionIndex: 0 }), /Image URL must be/);
assert.throws(() => parseQuizImportText('Q: Missing star\n- Only wrong\n- Also wrong'), /Mark exactly 1 right option/);
assert.throws(() => parseQuizImportText('BLANK: Missing brackets here'), /Mark missing words inside \[brackets\]/);
assert.throws(() => normalizeQuizQuestion({ type: 'match', question: 'Only 1', pairs: [{ left: 'A', right: 'B' }] }), /2 to 8/);

console.log('ALL QUIZ QUESTION FORMAT & BLOCK PARSER TESTS PASSED.');
