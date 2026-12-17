/**
 * Shared Quiz Question Schema, Block Bulk-Import Parser, Public Secret Sanitizer,
 * and Authoritative Grading Engine for all 5 Omni Arena question types:
 *   - mcq   (Multiple Choice, * right / - wrong)
 *   - text  (Typed Answer, = accepted answers)
 *   - tf    (True / False, TRUE: / FALSE: statement)
 *   - match (Match the Pairs, MATCH: instruction + Left = Right pairs)
 *   - blank (Fill in the Blank, BLANK: sentence with [ans] / [alt1/alt2])
 */

export const QUIZ_QUESTION_TYPES = ['mcq', 'text', 'tf', 'match', 'blank'];

function safeTrimStr(val, maxLen = 600) {
  if (val === null || val === undefined) return '';
  return String(val).slice(0, maxLen).trim();
}

export function normalizeCompareText(val) {
  return String(val ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function clampNum(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function validateSafeImageUrl(rawUrl, allowThrow = true) {
  const clean = safeTrimStr(rawUrl, 1200);
  if (!clean) return '';
  if (/^quizimg:\/\/[A-Za-z0-9_-]{4,80}$/.test(clean)) {
    return clean;
  }
  try {
    const parsed = new URL(clean);
    if (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname))
    ) {
      return parsed.href;
    }
  } catch (_e) {
    // Invalid URL syntax handled below
  }
  if (allowThrow) {
    throw new Error('Image URL must be a valid https:// URL or an uploaded question image.');
  }
  return '';
}

export function getBlankAccepted(entry) {
  if (Array.isArray(entry)) return entry.map((s) => safeTrimStr(s, 180)).filter(Boolean);
  if (Array.isArray(entry?.accepted)) return entry.accepted.map((s) => safeTrimStr(s, 180)).filter(Boolean);
  return [];
}

/**
 * Parse a BLANK sentence such as "The capital of [France] is [Paris] and [100/hundred]."
 * Stores blanks as [{ accepted: string[] }] objects so Firestore never receives nested arrays.
 */
export function parseBlankTemplate(rawTemplate) {
  const template = safeTrimStr(rawTemplate, 800);
  const regex = /\[([^\]]+)\]/g;
  const parts = [];
  const blanks = [];
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(template)) !== null) {
    parts.push(template.slice(lastIndex, match.index));
    const accepted = match[1]
      .split('/')
      .map((s) => safeTrimStr(s, 180))
      .filter(Boolean);
    blanks.push({ accepted });
    lastIndex = match.index + match[0].length;
  }
  parts.push(template.slice(lastIndex));

  const displayPrompt = parts.reduce((acc, part, idx) => {
    return idx < blanks.length ? `${acc}${part}_____` : `${acc}${part}`;
  }, '');

  return {
    template,
    parts,
    blanks,
    blankCount: blanks.length,
    displayPrompt: safeTrimStr(displayPrompt, 800)
  };
}

/**
 * Shuffle right-hand values for Match questions so pairs are shown mixed up.
 */
export function shuffleMatchRights(rightValues) {
  const list = Array.isArray(rightValues) ? rightValues.map((v) => String(v || '')) : [];
  if (list.length <= 1) return [...list];

  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const unchanged = shuffled.every((val, idx) => val === list[idx]);
  if (unchanged && shuffled.length >= 2) {
    shuffled.push(shuffled.shift());
  }
  return shuffled;
}

export function createDefaultQuizQuestion(type = 'mcq', overrides = {}) {
  const cleanType = QUIZ_QUESTION_TYPES.includes(type) ? type : 'mcq';
  const base = {
    type: cleanType,
    section: safeTrimStr(overrides.section || 'General', 60) || 'General',
    question: '',
    options: ['', '', '', ''],
    correctOptionIndex: 0,
    correctAnswer: '',
    acceptedAnswers: [''],
    correctAnswerBool: true,
    pairs: [
      { left: '', right: '' },
      { left: '', right: '' }
    ],
    rightOptions: [],
    imageUrl: '',
    timeLimitSec: clampNum(overrides.timeLimitSec, 5, 600, 30),
    points: clampNum(overrides.points, 1, 1000, 1)
  };

  if (cleanType === 'tf') {
    base.options = ['True', 'False'];
  }
  return { ...base, ...overrides, type: cleanType };
}

export function getAcceptedTextAnswers(q) {
  if (Array.isArray(q?.acceptedAnswers) && q.acceptedAnswers.length > 0) {
    return q.acceptedAnswers.map((a) => safeTrimStr(a, 240)).filter(Boolean);
  }
  const single = safeTrimStr(q?.correctAnswer, 240);
  return single ? [single] : [];
}

/**
 * Normalize & validate one quiz question on the server (or before submission).
 * Throws Error with descriptive message on invalid schema.
 */
export function normalizeQuizQuestion(raw, idx = 0, defaults = {}) {
  const qNum = idx + 1;
  const rawType = String(raw?.type || 'mcq').toLowerCase();
  const type = QUIZ_QUESTION_TYPES.includes(rawType) ? rawType : 'mcq';
  const section = safeTrimStr(raw?.section || 'General', 60) || 'General';
  const defaultDur = clampNum(defaults.defaultDurationSec, 5, 600, 30);
  const timeLimitSec = clampNum(raw?.timeLimitSec, 5, 600, defaultDur);
  const points = clampNum(raw?.points, 1, 1000, clampNum(defaults.defaultPoints, 1, 1000, 1));
  const imageUrl = validateSafeImageUrl(raw?.imageUrl, true);
  const imageProp = imageUrl ? { imageUrl } : {};

  if (type === 'tf') {
    const question = safeTrimStr(raw?.question, 600);
    if (!question) throw new Error(`Question ${qNum} (True/False) needs a statement.`);
    let boolVal;
    if (typeof raw?.correctAnswerBool === 'boolean') {
      boolVal = raw.correctAnswerBool;
    } else if (typeof raw?.correctOptionIndex === 'number') {
      boolVal = raw.correctOptionIndex === 0;
    } else {
      const str = normalizeCompareText(raw?.correctAnswer);
      boolVal = str !== 'false' && str !== 'f' && str !== '0';
    }
    return {
      type: 'tf',
      section,
      question,
      ...imageProp,
      options: ['True', 'False'],
      correctOptionIndex: boolVal ? 0 : 1,
      correctAnswerBool: boolVal,
      timeLimitSec,
      points
    };
  }

  if (type === 'text') {
    const question = safeTrimStr(raw?.question, 600);
    if (!question) throw new Error(`Question ${qNum} (Typed Answer) prompt cannot be empty.`);
    const acceptedAnswers = getAcceptedTextAnswers(raw);
    if (acceptedAnswers.length === 0) {
      throw new Error(`Question ${qNum} (Typed Answer) requires at least one accepted answer.`);
    }
    return {
      type: 'text',
      section,
      question,
      ...imageProp,
      options: [],
      correctAnswer: acceptedAnswers[0],
      acceptedAnswers,
      timeLimitSec,
      points
    };
  }

  if (type === 'match') {
    const question = safeTrimStr(raw?.question || 'Match the pairs', 600) || 'Match the pairs';
    const rawPairs = Array.isArray(raw?.pairs) ? raw.pairs : [];
    const pairs = rawPairs
      .map((p) => ({
        left: safeTrimStr(p?.left, 200),
        right: safeTrimStr(p?.right, 200)
      }))
      .filter((p) => p.left && p.right);

    if (pairs.length < 2 || pairs.length > 8) {
      throw new Error(`Question ${qNum} (Match) requires 2 to 8 valid Left = Right pairs.`);
    }

    const expectedRights = pairs.map((p) => p.right);
    const sortedExpected = [...expectedRights].sort().join('\u0000');
    const existingRightOpts = Array.isArray(raw?.rightOptions) ? raw.rightOptions.map((r) => safeTrimStr(r, 200)) : [];
    const hasValidExistingMix =
      existingRightOpts.length === expectedRights.length &&
      [...existingRightOpts].sort().join('\u0000') === sortedExpected &&
      (expectedRights.length < 2 || existingRightOpts.some((v, i) => v !== expectedRights[i]));

    return {
      type: 'match',
      section,
      question,
      ...imageProp,
      pairs,
      leftItems: pairs.map((p) => p.left),
      rightOptions: hasValidExistingMix ? existingRightOpts : shuffleMatchRights(expectedRights),
      options: [],
      timeLimitSec,
      points
    };
  }

  if (type === 'blank') {
    const templateRaw = safeTrimStr(raw?.template || raw?.question, 800);
    const parsed = parseBlankTemplate(templateRaw);
    if (!parsed.template || parsed.blankCount === 0 || parsed.blanks.some((b) => getBlankAccepted(b).length === 0)) {
      throw new Error(`Question ${qNum} (Fill in the Blank) must include at least one [answer] inside the sentence.`);
    }
    if (parsed.blankCount > 8) {
      throw new Error(`Question ${qNum} (Fill in the Blank) supports up to 8 blanks per sentence.`);
    }
    return {
      type: 'blank',
      section,
      question: parsed.template,
      template: parsed.template,
      displayPrompt: parsed.displayPrompt,
      ...imageProp,
      parts: parsed.parts,
      blanks: parsed.blanks,
      blankCount: parsed.blankCount,
      options: [],
      timeLimitSec,
      points
    };
  }

  // Default: mcq
  const question = safeTrimStr(raw?.question, 600);
  if (!question) throw new Error(`Question ${qNum} prompt cannot be empty.`);
  const options = (Array.isArray(raw?.options) ? raw.options : [])
    .map((o) => safeTrimStr(o, 240))
    .filter(Boolean);
  if (options.length < 2 || options.length > 6) {
    throw new Error(`Question ${qNum} (MCQ) needs 2 to 6 non-empty options.`);
  }
  const correctOptionIndex = Number.isInteger(raw?.correctOptionIndex) ? raw.correctOptionIndex : 0;
  if (correctOptionIndex < 0 || correctOptionIndex >= options.length) {
    throw new Error(`Question ${qNum} has an invalid correct option index.`);
  }
  return {
    type: 'mcq',
    section,
    question,
    ...imageProp,
    options,
    correctOptionIndex,
    timeLimitSec,
    points
  };
}

/**
 * Strip secret answers before sending questions to contestants (or live session doc).
 * Preserves only mixed-up rightOptions for Match and safe blank placeholders for Blank.
 */
export function sanitizePublicQuizQuestion(q, index = 0) {
  const rawType = String(q?.type || 'mcq').toLowerCase();
  const type = QUIZ_QUESTION_TYPES.includes(rawType) ? rawType : 'mcq';
  const section = safeTrimStr(q?.section || 'General', 60) || 'General';
  const points = clampNum(q?.points, 1, 1000, 1);
  const timeLimitSec = clampNum(q?.timeLimitSec, 5, 600, 30);
  const imageUrl = validateSafeImageUrl(q?.imageUrl, false);
  const imageProp = imageUrl ? { imageUrl } : {};

  if (type === 'tf') {
    return {
      index,
      type: 'tf',
      section,
      question: safeTrimStr(q?.question, 600),
      ...imageProp,
      options: ['True', 'False'],
      timeLimitSec,
      points
    };
  }

  if (type === 'text') {
    return {
      index,
      type: 'text',
      section,
      question: safeTrimStr(q?.question, 600),
      ...imageProp,
      options: [],
      timeLimitSec,
      points
    };
  }

  if (type === 'match') {
    const pairs = Array.isArray(q?.pairs) ? q.pairs : [];
    const leftItems = Array.isArray(q?.leftItems) && q.leftItems.length > 0
      ? q.leftItems.map((l) => safeTrimStr(l, 200))
      : pairs.map((p) => safeTrimStr(p?.left, 200));
    let rightOptions = Array.isArray(q?.rightOptions) && q.rightOptions.length > 0
      ? q.rightOptions.map((r) => safeTrimStr(r, 200))
      : shuffleMatchRights(pairs.map((p) => safeTrimStr(p?.right, 200)));

    if (pairs.length >= 2 && rightOptions.every((v, i) => v === pairs[i]?.right)) {
      rightOptions = shuffleMatchRights(rightOptions);
    }

    return {
      index,
      type: 'match',
      section,
      question: safeTrimStr(q?.question || 'Match the pairs', 600),
      ...imageProp,
      leftItems,
      rightOptions,
      pairCount: leftItems.length,
      options: [],
      timeLimitSec,
      points
    };
  }

  if (type === 'blank') {
    const hasParsedParts = Array.isArray(q?.parts) && typeof q?.blankCount === 'number' && q.blankCount > 0;
    const parsed = hasParsedParts
      ? {
          parts: q.parts,
          blankCount: q.blankCount,
          displayPrompt: safeTrimStr(q.displayPrompt || q.question, 800)
        }
      : parseBlankTemplate(q?.template || q?.question || '');

    return {
      index,
      type: 'blank',
      section,
      question: parsed.displayPrompt,
      ...imageProp,
      parts: parsed.parts,
      blankCount: parsed.blankCount,
      options: [],
      timeLimitSec,
      points
    };
  }

  return {
    index,
    type: 'mcq',
    section,
    question: safeTrimStr(q?.question, 600),
    ...imageProp,
    options: Array.isArray(q?.options) ? q.options.map((o) => safeTrimStr(o, 240)) : [],
    timeLimitSec,
    points
  };
}

/**
 * Normalize a TF answer into boolean true | false | null.
 */
function parseBooleanSubmission(raw) {
  if (typeof raw === 'boolean') return raw;
  if (raw === 0) return true;
  if (raw === 1) return false;
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    if (clean === 'true' || clean === 't' || clean === '0') return true;
    if (clean === 'false' || clean === 'f' || clean === '1') return false;
  }
  return null;
}

/**
 * Authoritatively evaluate one submitted quiz answer across all 5 question types.
 */
export function evaluateQuizQuestionAnswer(question, rawAnswer) {
  const rawType = String(question?.type || 'mcq').toLowerCase();
  const type = QUIZ_QUESTION_TYPES.includes(rawType) ? rawType : 'mcq';
  const pts = clampNum(question?.points, 1, 1000, 1);

  if (type === 'tf') {
    const expectedBool = typeof question.correctAnswerBool === 'boolean'
      ? question.correctAnswerBool
      : (question.correctOptionIndex !== 1);
    const chosenBool = parseBooleanSubmission(rawAnswer);
    const isCorrect = chosenBool !== null && chosenBool === expectedBool;
    return {
      invalid: false,
      answer: chosenBool,
      isCorrect,
      pointsAwarded: isCorrect ? pts : 0,
      maxPoints: pts,
      userAnswerDisplay: chosenBool === null ? 'No Answer' : (chosenBool ? 'True' : 'False'),
      correctAnswerDisplay: expectedBool ? 'True' : 'False'
    };
  }

  if (type === 'text') {
    const submitted = safeTrimStr(rawAnswer ?? '', 300);
    const normSub = normalizeCompareText(submitted);
    const accepted = getAcceptedTextAnswers(question);
    const isCorrect = normSub !== '' && accepted.some((acc) => normalizeCompareText(acc) === normSub);
    return {
      invalid: false,
      answer: submitted,
      isCorrect,
      pointsAwarded: isCorrect ? pts : 0,
      maxPoints: pts,
      userAnswerDisplay: submitted || 'No Answer',
      correctAnswerDisplay: accepted.join(' / ')
    };
  }

  if (type === 'match') {
    const pairs = Array.isArray(question?.pairs) ? question.pairs : [];
    const submittedArr = Array.isArray(rawAnswer) ? rawAnswer : [];
    const normalizedSub = pairs.map((_, idx) => safeTrimStr(submittedArr[idx] ?? '', 200));
    const pairResults = pairs.map((p, idx) => ({
      left: p.left,
      expectedRight: p.right,
      chosenRight: normalizedSub[idx] || '',
      isCorrect: normalizedSub[idx] !== '' && normalizeCompareText(normalizedSub[idx]) === normalizeCompareText(p.right)
    }));
    const isCorrect = pairs.length > 0 && pairResults.every((r) => r.isCorrect);
    const answeredAny = normalizedSub.some(Boolean);
    return {
      invalid: false,
      answer: normalizedSub,
      isCorrect,
      pointsAwarded: isCorrect ? pts : 0,
      maxPoints: pts,
      userAnswerDisplay: answeredAny
        ? pairs.map((p, i) => `${p.left} -> ${normalizedSub[i] || '?'}`).join('; ')
        : 'No Answer',
      correctAnswerDisplay: pairs.map((p) => `${p.left} -> ${p.right}`).join('; '),
      pairResults
    };
  }

  if (type === 'blank') {
    const parsed = Array.isArray(question?.blanks) && question.blanks.length > 0
      ? { blanks: question.blanks, displayPrompt: question.displayPrompt || question.question }
      : parseBlankTemplate(question?.template || question?.question || '');
    const blanks = parsed.blanks;
    const submittedArr = Array.isArray(rawAnswer) ? rawAnswer : [];
    const normalizedSub = blanks.map((_, idx) => safeTrimStr(submittedArr[idx] ?? '', 200));
    const blankResults = blanks.map((entry, idx) => {
      const acceptedList = getBlankAccepted(entry);
      const subNorm = normalizeCompareText(normalizedSub[idx]);
      return {
        submitted: normalizedSub[idx],
        accepted: acceptedList,
        isCorrect: subNorm !== '' && acceptedList.some((acc) => normalizeCompareText(acc) === subNorm)
      };
    });
    const isCorrect = blanks.length > 0 && blankResults.every((r) => r.isCorrect);
    const answeredAny = normalizedSub.some(Boolean);
    return {
      invalid: false,
      answer: normalizedSub,
      isCorrect,
      pointsAwarded: isCorrect ? pts : 0,
      maxPoints: pts,
      userAnswerDisplay: answeredAny
        ? normalizedSub.map((v, i) => `[${i + 1}] ${v || '—'}`).join(' | ')
        : 'No Answer',
      correctAnswerDisplay: blanks.map((entry, i) => `[${i + 1}] ${getBlankAccepted(entry).join('/')}`).join(' | '),
      blankResults
    };
  }

  // Default: mcq
  const chosenIdx = typeof rawAnswer === 'number' && Number.isInteger(rawAnswer) ? rawAnswer : null;
  const opts = Array.isArray(question?.options) ? question.options : [];
  if (chosenIdx !== null && (chosenIdx < 0 || chosenIdx >= opts.length)) {
    return { invalid: true };
  }
  const isCorrect = chosenIdx !== null && chosenIdx === question.correctOptionIndex;
  return {
    invalid: false,
    answer: chosenIdx,
    isCorrect,
    pointsAwarded: isCorrect ? pts : 0,
    maxPoints: pts,
    userAnswerDisplay: chosenIdx !== null && opts[chosenIdx] !== undefined ? safeTrimStr(String(opts[chosenIdx]), 200) : 'No Answer',
    correctAnswerDisplay: opts[question?.correctOptionIndex] !== undefined ? safeTrimStr(String(opts[question.correctOptionIndex]), 200) : ''
  };
}

/**
 * Build public reveal payload for Reality Show Live Quiz TV and Candidate screens.
 */
export function buildLiveQuizRevealPayload(question, currentAnswers = []) {
  const rawType = String(question?.type || 'mcq').toLowerCase();
  const type = QUIZ_QUESTION_TYPES.includes(rawType) ? rawType : 'mcq';
  const stats = {
    totalSubmitted: currentAnswers.length,
    correctCount: currentAnswers.filter((a) => a.isCorrect === true).length
  };

  if (type === 'tf') {
    const expectedBool = typeof question.correctAnswerBool === 'boolean'
      ? question.correctAnswerBool
      : (question.correctOptionIndex !== 1);
    let trueCount = 0;
    let falseCount = 0;
    currentAnswers.forEach((a) => {
      const b = parseBooleanSubmission(a.answer);
      if (b === true) trueCount++;
      else if (b === false) falseCount++;
    });
    stats.optionCounts = [trueCount, falseCount];
    return {
      type: 'tf',
      correctAnswerBool: expectedBool,
      correctOptionIndex: expectedBool ? 0 : 1,
      stats
    };
  }

  if (type === 'text') {
    const acceptedAnswers = getAcceptedTextAnswers(question);
    return {
      type: 'text',
      correctAnswer: acceptedAnswers.join(' / '),
      acceptedAnswers,
      stats
    };
  }

  if (type === 'match') {
    return {
      type: 'match',
      pairs: Array.isArray(question?.pairs) ? question.pairs : [],
      stats
    };
  }

  if (type === 'blank') {
    const parsed = Array.isArray(question?.blanks) && question.blanks.length > 0
      ? { parts: question.parts, blanks: question.blanks, template: question.template || question.question }
      : parseBlankTemplate(question?.template || question?.question || '');
    return {
      type: 'blank',
      parts: parsed.parts,
      blanks: parsed.blanks.map((entry) => getBlankAccepted(entry).join(' / ')),
      stats
    };
  }

  const counts = (question.options || []).map(() => 0);
  currentAnswers.forEach((a) => {
    if (typeof a.answer === 'number' && a.answer >= 0 && a.answer < counts.length) {
      counts[a.answer]++;
    }
  });
  stats.optionCounts = counts;
  return {
    type: 'mcq',
    correctOptionIndex: question.correctOptionIndex,
    stats
  };
}

/**
 * Validate a list of builder quiz questions and return an error message or null.
 */
export function validateQuizQuestionsClient(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return 'At least 1 quiz question is required.';
  }
  for (let i = 0; i < questions.length; i++) {
    const rawDur = questions[i]?.timeLimitSec;
    if (rawDur !== undefined && (rawDur === '' || Number.isNaN(Number(rawDur)) || Number(rawDur) < 5 || Number(rawDur) > 600)) {
      return `Question ${i + 1}: Time limit must be between 5 and 600 seconds.`;
    }
    try {
      normalizeQuizQuestion(questions[i], i);
    } catch (err) {
      return err.message || `Question ${i + 1} is incomplete.`;
    }
  }
  return null;
}

/**
 * Parse block-format OR TSV quiz text into normalized quiz question objects.
 *
 * Supported block syntax (empty line between blocks):
 * - Q: question \n * right \n - wrong ...  -> mcq
 * - Q: question \n = ans1 \n = ans2 ...   -> text
 * - TRUE: statement  OR  FALSE: statement  -> tf
 * - MATCH: instruction \n Left = Right ... -> match
 * - BLANK: sentence with [ans] / [a/b]     -> blank
 *
 * Also preserves backward compatibility with tab-separated (TSV) rows.
 */
export function parseQuizImportText(rawText, defaults = {}) {
  const input = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!input.trim()) return [];

  const sectionDefault = safeTrimStr(defaults.section || 'General', 60) || 'General';
  const defaultDur = clampNum(defaults.defaultDurationSec, 5, 600, 30);
  const defaultPts = clampNum(defaults.defaultPoints, 1, 1000, 1);

  const rawBlocks = input
    .split(/\n\s*\n+/)
    .map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);

  const results = [];

  const parseTsvLine = (line, idxForErr) => {
    const parts = line.split('\t').map((p) => p.trim());
    const qType = (parts[0] || '').toLowerCase();
    if (qType === 'mcq') {
      let _t, sec, q, o1, o2, o3, o4, correct, time, pts;
      if (parts.length >= 10) {
        [_t, sec, q, o1, o2, o3, o4, correct, time, pts] = parts;
      } else {
        sec = sectionDefault;
        [_t, q, o1, o2, o3, o4, correct, time, pts] = parts;
      }
      return normalizeQuizQuestion({
        type: 'mcq',
        section: sec || sectionDefault,
        question: q || '',
        options: [o1 || '', o2 || '', o3 || '', o4 || ''],
        correctOptionIndex: Math.max(0, (parseInt(correct, 10) || 1) - 1),
        timeLimitSec: parseInt(time, 10) || defaultDur,
        points: parseInt(pts, 10) || defaultPts
      }, idxForErr, defaults);
    }
    if (qType === 'text') {
      let _t, sec, q, ans, time, pts;
      if (parts.length >= 6) {
        [_t, sec, q, ans, time, pts] = parts;
      } else {
        sec = sectionDefault;
        [_t, q, ans, time, pts] = parts;
      }
      const accepted = String(ans || '').split('/').map((s) => s.trim()).filter(Boolean);
      return normalizeQuizQuestion({
        type: 'text',
        section: sec || sectionDefault,
        question: q || '',
        acceptedAnswers: accepted.length > 0 ? accepted : [ans || ''],
        correctAnswer: accepted[0] || ans || '',
        timeLimitSec: parseInt(time, 10) || defaultDur,
        points: parseInt(pts, 10) || defaultPts
      }, idxForErr, defaults);
    }
    throw new Error(`Unsupported TSV question type: "${qType}"`);
  };

  for (let bIdx = 0; bIdx < rawBlocks.length; bIdx++) {
    const lines = rawBlocks[bIdx];
    const blockLabel = `Block ${bIdx + 1}`;

    // Legacy TSV support when block lines contain tabs starting with mcq/text
    if (lines.every((l) => l.includes('\t') && /^(mcq|text)\t/i.test(l))) {
      lines.forEach((line) => {
        results.push(parseTsvLine(line, results.length));
      });
      continue;
    }

    // Convenience: if all lines in a block are individual TRUE:/FALSE: one-liners, allow importing all of them
    if (lines.length > 1 && lines.every((l) => /^(TRUE|FALSE)\s*:/i.test(l))) {
      lines.forEach((line) => {
        const m = line.match(/^(TRUE|FALSE)\s*:\s*(.+)$/i);
        const isTrue = m[1].toUpperCase() === 'TRUE';
        results.push(normalizeQuizQuestion({
          type: 'tf',
          section: sectionDefault,
          question: m[2],
          correctAnswerBool: isTrue,
          timeLimitSec: defaultDur,
          points: defaultPts
        }, results.length, defaults));
      });
      continue;
    }

    const first = lines[0];
    let blockImageUrl = '';
    const nonImgSubLines = [];
    lines.slice(1).forEach((ln) => {
      const imgMatch = ln.match(/^IMG\s*:\s*(.+)$/i);
      if (imgMatch) {
        blockImageUrl = imgMatch[1].trim();
      } else {
        nonImgSubLines.push(ln);
      }
    });

    // 1. TRUE: / FALSE:
    const tfMatch = first.match(/^(TRUE|FALSE)\s*:\s*(.*)$/i);
    if (tfMatch) {
      const rest = [tfMatch[2], ...nonImgSubLines].filter(Boolean).join(' ').trim();
      if (!rest) throw new Error(`${blockLabel}: Missing statement after ${tfMatch[1].toUpperCase()}:.`);
      results.push(normalizeQuizQuestion({
        type: 'tf',
        section: sectionDefault,
        question: rest,
        imageUrl: blockImageUrl,
        correctAnswerBool: tfMatch[1].toUpperCase() === 'TRUE',
        timeLimitSec: defaultDur,
        points: defaultPts
      }, results.length, defaults));
      continue;
    }

    // 2. MATCH:
    const matchHeader = first.match(/^MATCH\s*:\s*(.*)$/i);
    if (matchHeader) {
      const instruction = matchHeader[1].trim() || 'Match the following pairs';
      const pairLines = nonImgSubLines;
      if (pairLines.length < 2) {
        throw new Error(`${blockLabel} (MATCH): Provide at least 2 "Left = Right" pair lines.`);
      }
      const pairs = pairLines.map((pl, pIdx) => {
        const eqIdx = pl.indexOf('=');
        if (eqIdx === -1) {
          throw new Error(`${blockLabel} (MATCH, pair ${pIdx + 1}): Expected "Left = Right" format.`);
        }
        const left = pl.slice(0, eqIdx).trim();
        const right = pl.slice(eqIdx + 1).trim();
        if (!left || !right) {
          throw new Error(`${blockLabel} (MATCH, pair ${pIdx + 1}): Both left and right sides must be non-empty.`);
        }
        return { left, right };
      });
      results.push(normalizeQuizQuestion({
        type: 'match',
        section: sectionDefault,
        question: instruction,
        imageUrl: blockImageUrl,
        pairs,
        rightOptions: shuffleMatchRights(pairs.map((p) => p.right)),
        timeLimitSec: defaultDur,
        points: defaultPts
      }, results.length, defaults));
      continue;
    }

    // 3. BLANK:
    const blankHeader = first.match(/^BLANK\s*:\s*(.*)$/i);
    if (blankHeader) {
      const sentence = [blankHeader[1], ...nonImgSubLines].filter(Boolean).join(' ').trim();
      if (!sentence) throw new Error(`${blockLabel} (BLANK): Missing sentence.`);
      const parsedBlank = parseBlankTemplate(sentence);
      if (parsedBlank.blankCount === 0 || parsedBlank.blanks.some((b) => getBlankAccepted(b).length === 0)) {
        throw new Error(`${blockLabel} (BLANK): Mark missing words inside [brackets], e.g. [Paris] or [100/hundred].`);
      }
      results.push(normalizeQuizQuestion({
        type: 'blank',
        section: sectionDefault,
        question: sentence,
        template: sentence,
        displayPrompt: parsedBlank.displayPrompt,
        imageUrl: blockImageUrl,
        parts: parsedBlank.parts,
        blanks: parsedBlank.blanks,
        blankCount: parsedBlank.blankCount,
        timeLimitSec: defaultDur,
        points: defaultPts
      }, results.length, defaults));
      continue;
    }

    // 4. Q: -> mcq (* / -) OR typed answer (=)
    const qHeader = first.match(/^Q\s*:\s*(.+)$/i);
    if (qHeader) {
      const qPrompt = qHeader[1].trim();
      const bodyLines = nonImgSubLines;
      if (bodyLines.length === 0) {
        throw new Error(`${blockLabel} (Q): Add options (* right, - wrong) or accepted answers (= answer).`);
      }

      const hasChoiceMarkers = bodyLines.some((l) => /^(\*|-)\s*/.test(l));
      const hasAnswerMarkers = bodyLines.some((l) => /^=\s*/.test(l));

      if (hasChoiceMarkers && !hasAnswerMarkers) {
        const options = [];
        let correctIdx = -1;
        let correctCount = 0;
        bodyLines.forEach((line, optIdx) => {
          if (line.startsWith('*')) {
            const text = line.slice(1).trim();
            if (!text) throw new Error(`${blockLabel} (Q): Empty option text after "*".`);
            correctIdx = options.length;
            correctCount++;
            options.push(text);
          } else if (line.startsWith('-')) {
            const text = line.slice(1).trim();
            if (!text) throw new Error(`${blockLabel} (Q): Empty option text after "-".`);
            options.push(text);
          } else {
            throw new Error(`${blockLabel} (Q, line ${optIdx + 2}): Expected "*" for right option or "-" for wrong option.`);
          }
        });
        if (options.length < 2 || options.length > 6) {
          throw new Error(`${blockLabel} (Q): MCQ needs between 2 and 6 options.`);
        }
        if (correctCount !== 1) {
          throw new Error(`${blockLabel} (Q): Mark exactly 1 right option with "*".`);
        }
        results.push(normalizeQuizQuestion({
          type: 'mcq',
          section: sectionDefault,
          question: qPrompt,
          imageUrl: blockImageUrl,
          options,
          correctOptionIndex: correctIdx,
          timeLimitSec: defaultDur,
          points: defaultPts
        }, results.length, defaults));
        continue;
      }

      if (hasAnswerMarkers && !hasChoiceMarkers) {
        const acceptedAnswers = bodyLines.map((line, aIdx) => {
          if (!line.startsWith('=')) {
            throw new Error(`${blockLabel} (Q, line ${aIdx + 2}): Expected "=" before accepted answer.`);
          }
          const ans = line.slice(1).trim();
          if (!ans) throw new Error(`${blockLabel} (Q, line ${aIdx + 2}): Empty answer after "=".`);
          return ans;
        });
        results.push(normalizeQuizQuestion({
          type: 'text',
          section: sectionDefault,
          question: qPrompt,
          imageUrl: blockImageUrl,
          correctAnswer: acceptedAnswers[0],
          acceptedAnswers,
          timeLimitSec: defaultDur,
          points: defaultPts
        }, results.length, defaults));
        continue;
      }

      throw new Error(`${blockLabel} (Q): Mix of "*"/"-" and "=" is not allowed in the same question.`);
    }

    throw new Error(`${blockLabel}: Must begin with "Q:", "TRUE:", "FALSE:", "MATCH:", "BLANK:", or TSV.`);
  }

  return results;
}
