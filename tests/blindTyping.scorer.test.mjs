import assert from 'node:assert/strict';
import {
  normalizeBlindText,
  countBlindPassageMetrics,
  alignBlindTyping,
  evaluateBlindTypingSubmission,
  normalizeBlindSections,
  extractBlindSectionPublicMeta,
  evaluateMultiSectionBlindTypingSubmission
} from '../api/_lib/blindTypingScorer.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

test('Exact match yields 100% accuracy, zero errors, and identical Gross/Net WPM', () => {
  const ref = 'Precision typing requires calm rhythm, exact punctuation, and focus.';
  const res = evaluateBlindTypingSubmission(ref, ref, 30); // 67 chars in 0.5 min -> 13.4/0.5 = 26.8 WPM
  assert.equal(res.correctChars, ref.length);
  assert.equal(res.totalErrors, 0);
  assert.equal(res.substitutions, 0);
  assert.equal(res.insertions, 0);
  assert.equal(res.deletions, 0);
  assert.equal(res.unreachedChars, 0);
  assert.equal(res.accuracy, 100);
  assert.equal(res.grossWpm, res.netWpm);
  assert.equal(res.completedPassage, true);
});

test('Missing character alignment does NOT cascade errors across subsequent words', () => {
  const ref = 'The quick brown fox jumps over the lazy dog.';
  const sub = 'The quik brown fox jumps over the lazy dog.'; // missing 'c'
  const al = alignBlindTyping(ref, sub);
  assert.equal(al.deletions, 1);
  assert.equal(al.insertions, 0);
  assert.equal(al.substitutions, 0);
  assert.equal(al.totalErrors, 1);
  assert.equal(al.correctChars, sub.length);
});

test('Extra inserted character alignment isolates single insertion cleanly', () => {
  const ref = 'Typing accuracy matters in examinations.';
  const sub = 'Typing accurracy matters in examinations.'; // extra 'r'
  const al = alignBlindTyping(ref, sub);
  assert.equal(al.insertions, 1);
  assert.equal(al.deletions, 0);
  assert.equal(al.substitutions, 0);
  assert.equal(al.totalErrors, 1);
  assert.equal(al.correctChars, ref.length);
});

test('Substitutions track exact replacement count without misalignment', () => {
  const ref = 'Data structures enable fast algorithms.';
  const sub = 'Date structures enable fast elgorithms.'; // a->e, a->e
  const al = alignBlindTyping(ref, sub);
  assert.equal(al.substitutions, 2);
  assert.equal(al.insertions, 0);
  assert.equal(al.deletions, 0);
  assert.equal(al.totalErrors, 2);
  assert.equal(al.correctChars, ref.length - 2);
});

test('Punctuation, whitespace, and multi-paragraph CRLF line breaks are preserved strictly', () => {
  const ref = 'Paragraph one: hello, world!\n\nParagraph two; line break.\nEnd.';
  const sub = 'Paragraph one: hello, world!\r\n\r\nParagraph two; line break.\r\nEnd.';
  const res = evaluateBlindTypingSubmission(ref, sub, 60);
  assert.equal(res.accuracy, 100);
  assert.equal(res.totalErrors, 0);

  // Removing paragraph spacing counts as errors
  const collapsed = 'Paragraph one: hello, world! Paragraph two; line break. End.';
  const bad = evaluateBlindTypingSubmission(ref, collapsed, 60);
  assert.ok(bad.totalErrors >= 2, 'Collapsed whitespace/newlines must be detected as errors');
});

test('Unicode NFC normalization handles accented, Arabic RTL, and Urdu scripts consistently', () => {
  const refAccentNfc = 'Café résumé naïve.';
  const subAccentNfd = 'Cafe\u0301 re\u0301sume\u0301 nai\u0308ve.';
  assert.equal(normalizeBlindText(refAccentNfc), normalizeBlindText(subAccentNfd));
  const resAccent = evaluateBlindTypingSubmission(refAccentNfc, subAccentNfd, 20);
  assert.equal(resAccent.accuracy, 100);
  assert.equal(resAccent.totalErrors, 0);

  const arabicRef = 'بسم الله الرحمن الرحيم، مرحباً بكم في الاختبار.';
  const arabicSub = 'بسم الله الرحمن الرحيم، مرحباً بكم في الاختبار.';
  const resAr = evaluateBlindTypingSubmission(arabicRef, arabicSub, 30);
  assert.equal(resAr.accuracy, 100);
  assert.equal(resAr.correctChars, Array.from(arabicRef).length);

  const urduRef = 'اردو ٹائپنگ کا عملی امتحان جاری ہے۔';
  const urduWrong = 'اردو ٹائپنگ کا عمل امتحان جاری ہے۔'; // missing 'ی'
  const alUr = alignBlindTyping(urduRef, urduWrong);
  assert.equal(alUr.deletions, 1);
  assert.equal(alUr.totalErrors, 1);
});

test('Partial completion before timeout evaluates typed text fairly without penalizing unreached text', () => {
  const ref = 'First sentence is typed cleanly here. Second paragraph has not been reached before timeout expires.';
  const sub = 'First sentence is typed cleanly here.';
  const res = evaluateBlindTypingSubmission(ref, sub, 30);
  assert.equal(res.correctChars, sub.length);
  assert.equal(res.totalErrors, 0);
  assert.equal(res.deletions, 0);
  assert.ok(res.unreachedChars > 40, 'Remaining unreached chars tracked separately');
  assert.equal(res.accuracy, 100);
  assert.equal(res.completedPassage, false);
  assert.equal(res.grossWpm, res.netWpm);
  assert.ok(res.progress > 30 && res.progress < 50);
});

test('Empty submission returns zero WPM and zero accuracy cleanly', () => {
  const res = evaluateBlindTypingSubmission('Non-empty passage.', '', 60);
  assert.equal(res.grossWpm, 0);
  assert.equal(res.netWpm, 0);
  assert.equal(res.accuracy, 0);
  assert.equal(res.charsTyped, 0);
  assert.equal(res.totalErrors, 0);
  assert.equal(res.unreachedChars, 18);
});

test('Passage metrics count words, lines, paragraphs, and chars accurately', () => {
  const m = countBlindPassageMetrics('One two three.\r\n\r\nFour five.');
  assert.equal(m.wordCount, 5);
  assert.equal(m.paragraphCount, 2);
  assert.equal(m.lineCount, 3);
  assert.equal(m.charCount, 26);
});

test('Kannada script with ottakshara conjuncts and matras scores and aligns accurately', () => {
  const knRef = 'ಕನ್ನಡ ಭಾಷೆಯ ಬೆರಳಚ್ಚು ಪರೀಕ್ಷೆ: ನಿಖರತೆ ಮತ್ತು ವೇಗ ಮುಖ್ಯವಾಗಿದೆ.';
  const exactRes = evaluateBlindTypingSubmission(knRef, knRef, 60);
  assert.equal(exactRes.accuracy, 100);
  assert.equal(exactRes.totalErrors, 0);
  assert.equal(exactRes.correctChars, Array.from(knRef).length);
  assert.ok(exactRes.netWpm > 0);

  // Single missing vowel/conjunct character isolates 1 deletion cleanly
  const knMissing = 'ಕನ್ನಡ ಭಾಷೆಯ ಬೆರಳಚ್ಚು ಪರೀಕ್ಷೆ: ನಿಖರತೆ ಮತು ವೇಗ ಮುಖ್ಯವಾಗಿದೆ.'; // 'ಮತ್ತು' -> 'ಮತು' (missing virama + ತ)
  const knAl = alignBlindTyping(knRef, knMissing);
  assert.equal(knAl.deletions, 2);
  assert.equal(knAl.substitutions, 0);
  assert.equal(knAl.insertions, 0);
});

test('Multi-section normalizer and public metadata extraction strip all secret passages and lengths', () => {
  const sections = normalizeBlindSections([
    { id: 's1', language: 'English', label: 'Part A', passage: 'Hello world.' },
    { id: 's2', language: 'Kannada', label: 'Part B', passage: 'ಕನ್ನಡ ಪಠ್ಯ' },
    { id: 's3', language: 'Arabic', label: 'Part C', passage: 'مرحبا بالعالم' }
  ]);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].dir, 'ltr');
  assert.equal(sections[1].dir, 'ltr');
  assert.equal(sections[2].dir, 'rtl');

  const publicMeta = extractBlindSectionPublicMeta(sections);
  assert.deepEqual(publicMeta, [
    { id: 's1', index: 0, language: 'English', label: 'Part A', dir: 'ltr' },
    { id: 's2', index: 1, language: 'Kannada', label: 'Part B', dir: 'ltr' },
    { id: 's3', index: 2, language: 'Arabic', label: 'Part C', dir: 'rtl' }
  ]);
  const serialized = JSON.stringify(publicMeta);
  assert.equal(serialized.includes('Hello world'), false);
  assert.equal(serialized.includes('ಕನ್ನಡ'), false);
  assert.equal(serialized.includes('مرحبا'), false);
});

test('Multi-section evaluator scores English + Kannada + Arabic independently and handles partial sections', () => {
  const secretSections = normalizeBlindSections([
    { id: 'en', language: 'English', label: 'Part 1', passage: 'Accuracy matters.' },
    { id: 'kn', language: 'Kannada', label: 'Part 2', passage: 'ಕನ್ನಡ ಪಠ್ಯ' },
    { id: 'ar', language: 'Arabic', label: 'Part 3', passage: 'اكتب بدقة' }
  ]);
  const res = evaluateMultiSectionBlindTypingSubmission(
    secretSections,
    ['Accuracy matters.', 'ಕನ್ನಡ ಪಠ್ಯ', ''],
    60
  );
  assert.equal(res.sectionResults.length, 3);
  assert.equal(res.sectionResults[0].accuracy, 100);
  assert.equal(res.sectionResults[1].accuracy, 100);
  assert.equal(res.sectionResults[2].charsTyped, 0);
  assert.equal(res.sectionResults[2].progress, 0);
  assert.equal(res.sectionResults[2].accuracy, 0);
  assert.equal(res.totalErrors, 0);
  assert.equal(res.accuracy, 100);
  assert.equal(res.completedPassage, false);
  assert.ok(res.progress > 50 && res.progress < 100);
});

console.log(`\nALL BLIND TYPING SCORER TESTS PASSED (${passed} suites).`);
