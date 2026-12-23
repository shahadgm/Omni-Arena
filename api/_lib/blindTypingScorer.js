/**
 * Authoritative Server-Side Blind Typing Evaluation & Alignment Engine
 * -------------------------------------------------------------------
 * Evaluates a contestant's blind typing submission against the server-stored
 * reference passage using character-level alignment (Levenshtein with prefix
 * progression and semi-global end-of-submission cutoff).
 *
 * Scoring Methodology:
 *  - Normalization: CRLF/CR line endings normalized to '\n' and Unicode
 *    canonicalized with NFC. Punctuation, spaces, tabs, and paragraph breaks
 *    are strictly preserved.
 *  - Alignment: Exact prefix match first, then optimal DP character alignment
 *    minimizing total edit operations (substitutions + insertions + internal
 *    deletions) across all consumed reference prefixes dp[0..n][m]. Unreached
 *    trailing characters past the aligned reference endpoint are tracked
 *    separately as `unreachedChars` so unfinished timed exams do not count
 *    unreached paragraphs as typing errors.
 *  - Gross WPM = (totalCharsTyped / 5) / elapsedMinutes
 *  - Accuracy (%) = (correctChars / totalCharsTyped) * 100
 *  - Total Errors = substitutions + insertions + deletions (internal omissions)
 *  - Net WPM = clamp(Gross WPM - (totalErrors / elapsedMinutes), 0, 260)
 *    (Consistent with Omni Arena's standard typing penalty: 1 WPM per error/min)
 */

const MAX_BLIND_CHARS = 100000;

export const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

/**
 * Normalize line endings and Unicode composition while preserving spaces,
 * punctuation, tabs, and paragraph breaks verbatim.
 */
export function normalizeBlindText(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .normalize('NFC')
    .slice(0, MAX_BLIND_CHARS);
}

/**
 * Compute non-secret structural counts for organizer preview/metadata.
 */
export function countBlindPassageMetrics(rawText) {
  const norm = normalizeBlindText(rawText);
  const chars = Array.from(norm);
  const trimmed = norm.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const lineCount = norm ? norm.split('\n').length : 0;
  const paragraphCount = trimmed ? trimmed.split(/\n\s*\n/).filter(Boolean).length : 0;
  return {
    charCount: chars.length,
    wordCount,
    lineCount,
    paragraphCount
  };
}

/**
 * Optimal two-row semi-global character alignment on trimmed codepoint slices.
 * Consumes all submitted characters S[0..m-1] against optimal reference prefix
 * R[0..bestI-1], leaving R[bestI..n-1] as `unreachedChars`.
 */
function alignSlicedDp(R, S) {
  const n = R.length;
  const m = S.length;

  let prevCost = new Uint32Array(m + 1);
  let prevMatch = new Uint32Array(m + 1);
  let prevSub = new Uint32Array(m + 1);
  let prevIns = new Uint32Array(m + 1);
  let prevDel = new Uint32Array(m + 1);

  let curCost = new Uint32Array(m + 1);
  let curMatch = new Uint32Array(m + 1);
  let curSub = new Uint32Array(m + 1);
  let curIns = new Uint32Array(m + 1);
  let curDel = new Uint32Array(m + 1);

  for (let j = 0; j <= m; j++) {
    prevCost[j] = j;
    prevIns[j] = j;
  }

  let best = {
    cost: prevCost[m],
    matches: 0,
    subs: 0,
    ins: m,
    dels: 0,
    refConsumed: 0
  };

  for (let i = 1; i <= n; i++) {
    const rCh = R[i - 1];
    curCost[0] = i;
    curMatch[0] = 0;
    curSub[0] = 0;
    curIns[0] = 0;
    curDel[0] = i;

    for (let j = 1; j <= m; j++) {
      const sCh = S[j - 1];
      const isMatch = rCh === sCh;

      // Option 1: Diagonal (match or substitution)
      const diagCost = prevCost[j - 1] + (isMatch ? 0 : 1);
      const diagMatches = prevMatch[j - 1] + (isMatch ? 1 : 0);

      // Option 2: Deletion from reference
      const delCost = prevCost[j] + 1;
      const delMatches = prevMatch[j];

      // Option 3: Insertion into submission
      const insCost = curCost[j - 1] + 1;
      const insMatches = curMatch[j - 1];

      // Choose minimum cost; break ties favoring match, higher matches, then sub -> del -> ins
      let winner = 0; // 0 = diag, 1 = del, 2 = ins
      let minCost = diagCost;
      let winMatches = diagMatches;

      if (delCost < minCost || (delCost === minCost && delMatches > winMatches)) {
        winner = 1;
        minCost = delCost;
        winMatches = delMatches;
      }
      if (insCost < minCost || (insCost === minCost && insMatches > winMatches)) {
        winner = 2;
        minCost = insCost;
      }

      if (winner === 0) {
        curCost[j] = diagCost;
        curMatch[j] = diagMatches;
        curSub[j] = prevSub[j - 1] + (isMatch ? 0 : 1);
        curIns[j] = prevIns[j - 1];
        curDel[j] = prevDel[j - 1];
      } else if (winner === 1) {
        curCost[j] = delCost;
        curMatch[j] = prevMatch[j];
        curSub[j] = prevSub[j];
        curIns[j] = prevIns[j];
        curDel[j] = prevDel[j] + 1;
      } else {
        curCost[j] = insCost;
        curMatch[j] = curMatch[j - 1];
        curSub[j] = curSub[j - 1];
        curIns[j] = curIns[j - 1] + 1;
        curDel[j] = curDel[j - 1];
      }
    }

    const endCost = curCost[m];
    const endMatches = curMatch[m];
    if (endCost < best.cost || (endCost === best.cost && endMatches > best.matches)) {
      best = {
        cost: endCost,
        matches: endMatches,
        subs: curSub[m],
        ins: curIns[m],
        dels: curDel[m],
        refConsumed: i
      };
    }

    // Swap rolling buffers without allocation
    [prevCost, curCost] = [curCost, prevCost];
    [prevMatch, curMatch] = [curMatch, prevMatch];
    [prevSub, curSub] = [curSub, prevSub];
    [prevIns, curIns] = [curIns, prevIns];
    [prevDel, curDel] = [curDel, prevDel];
  }

  return best;
}

/**
 * Fallback banded / block-wise alignment for exceptionally large texts
 * (where n * m > 4,000,000) to guarantee bounded serverless CPU time.
 */
function alignLargeText(R, S) {
  const CHUNK_REF = 1200;
  let rIdx = 0;
  let sIdx = 0;
  let matches = 0;
  let subs = 0;
  let ins = 0;
  let dels = 0;

  while (sIdx < S.length && rIdx < R.length) {
    const remS = S.length - sIdx;
    const remR = R.length - rIdx;
    const sSliceLen = Math.min(remS, CHUNK_REF);
    const isFinalSubChunk = sIdx + sSliceLen >= S.length;
    const rWindowLen = isFinalSubChunk
      ? Math.min(remR, sSliceLen + 400)
      : Math.min(remR, Math.max(sSliceLen + 250, CHUNK_REF));

    const seg = alignSlicedDp(
      R.slice(rIdx, rIdx + rWindowLen),
      S.slice(sIdx, sIdx + sSliceLen)
    );

    matches += seg.matches;
    subs += seg.subs;
    ins += seg.ins;
    dels += seg.dels;
    rIdx += seg.refConsumed > 0 ? seg.refConsumed : sSliceLen;
    sIdx += sSliceLen;
  }

  if (sIdx < S.length) {
    ins += S.length - sIdx;
  }

  return {
    matches,
    subs,
    ins,
    dels,
    refConsumed: Math.min(rIdx, R.length)
  };
}

/**
 * Align normalized codepoints between reference passage and submitted text.
 */
export function alignBlindTyping(referenceText, submittedText) {
  const normRef = normalizeBlindText(referenceText);
  const normSub = normalizeBlindText(submittedText);
  const refChars = Array.from(normRef);
  const subChars = Array.from(normSub);

  const refLen = refChars.length;
  const subLen = subChars.length;

  let prefixLen = 0;
  const minLen = Math.min(refLen, subLen);
  while (prefixLen < minLen && refChars[prefixLen] === subChars[prefixLen]) {
    prefixLen++;
  }

  const remRef = refChars.slice(prefixLen);
  const remSub = subChars.slice(prefixLen);

  let tail;
  if (remSub.length === 0) {
    tail = { matches: 0, subs: 0, ins: 0, dels: 0, refConsumed: 0 };
  } else if (remRef.length === 0) {
    tail = { matches: 0, subs: 0, ins: remSub.length, dels: 0, refConsumed: 0 };
  } else if (remRef.length * remSub.length <= 4000000) {
    tail = alignSlicedDp(remRef, remSub);
  } else {
    tail = alignLargeText(remRef, remSub);
  }

  const correctChars = prefixLen + tail.matches;
  const substitutions = tail.subs;
  const insertions = tail.ins;
  const deletions = tail.dels;
  const refReachedChars = prefixLen + tail.refConsumed;
  const unreachedChars = Math.max(0, refLen - refReachedChars);
  const totalErrors = substitutions + insertions + deletions;
  const incorrectChars = totalErrors;

  return {
    referenceChars: refLen,
    totalTypedChars: subLen,
    correctChars,
    substitutions,
    insertions,
    deletions,
    incorrectChars,
    totalErrors,
    refReachedChars,
    unreachedChars
  };
}

/**
 * Evaluate a blind typing attempt deterministically on the server.
 *
 * @param {string} referencePassage Authoritative passage from tournamentSecrets
 * @param {string} submittedText Contestant typed text
 * @param {number} serverElapsedSec Authoritative server elapsed seconds (>= 1)
 * @returns {object} Verified evaluation metrics
 */
export function evaluateBlindTypingSubmission(referencePassage, submittedText, serverElapsedSec) {
  const safeSecs = Math.max(1, Math.round(Number(serverElapsedSec) || 1));
  const timeMins = Math.max(safeSecs / 60, 1 / 60);

  const alignment = alignBlindTyping(referencePassage, submittedText);
  const {
    referenceChars,
    totalTypedChars,
    correctChars,
    substitutions,
    insertions,
    deletions,
    incorrectChars,
    totalErrors,
    refReachedChars,
    unreachedChars
  } = alignment;

  const rawGrossWpm = totalTypedChars === 0 ? 0 : (totalTypedChars / 5) / timeMins;
  const grossWpm = Number(clamp(rawGrossWpm, 0, 260).toFixed(2));
  const rawNetWpm = totalTypedChars === 0 ? 0 : Math.max(0, rawGrossWpm - (totalErrors / timeMins));
  const netWpm = Number(clamp(rawNetWpm, 0, 260).toFixed(2));

  const accuracyPct = totalTypedChars === 0
    ? 0
    : Number(clamp((correctChars / totalTypedChars) * 100, 0, 100).toFixed(2));

  const completionPct = referenceChars === 0
    ? 0
    : Number(clamp((refReachedChars / referenceChars) * 100, 0, 100).toFixed(2));

  return {
    grossWpm,
    netWpm,
    wpm: Math.round(netWpm),
    netSpeed: Math.round(netWpm),
    accuracy: Number(accuracyPct.toFixed(1)),
    progress: Math.round(completionPct),
    charsTyped: totalTypedChars,
    referenceChars,
    correctChars,
    incorrectChars,
    totalErrors,
    substitutions,
    insertions,
    deletions,
    unreachedChars,
    timeElapsed: safeSecs,
    score: netWpm,
    displayScore: Number(netWpm.toFixed(1)),
    completedPassage: unreachedChars === 0 && totalTypedChars > 0
  };
}

const MAX_BLIND_SECTIONS = 10;

export function resolveBlindLanguageDirection(language = 'English') {
  const norm = String(language || '').trim().toLowerCase();
  if (norm === 'arabic' || norm === 'urdu') return 'rtl';
  if (norm === 'multilingual' || norm === 'bilingual' || norm === 'trilingual') return 'auto';
  return 'ltr';
}

/**
 * Normalize organizer-supplied Blind Typing multi-language sections cleanly.
 */
export function normalizeBlindSections(rawSections = []) {
  if (!Array.isArray(rawSections)) return [];
  return rawSections.slice(0, MAX_BLIND_SECTIONS).map((sec, idx) => {
    const language = String(sec?.language || 'English').trim().slice(0, 40) || 'English';
    const dir = resolveBlindLanguageDirection(language);
    const defaultLabel = `${language}`;
    const label = String(sec?.label || defaultLabel).trim().slice(0, 80) || defaultLabel;
    const rawId = String(sec?.id || `sec_${idx + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const id = rawId || `sec_${idx + 1}`;
    const passage = normalizeBlindText(sec?.passage ?? sec?.text ?? '');
    return {
      id,
      language,
      label,
      dir,
      passage
    };
  });
}

/**
 * Return contestant-safe metadata for multi-section Blind Typing (ZERO passage text or lengths).
 */
export function extractBlindSectionPublicMeta(rawSections = []) {
  if (!Array.isArray(rawSections)) return [];
  return rawSections.slice(0, MAX_BLIND_SECTIONS).map((sec, idx) => {
    const language = String(sec?.language || 'English').trim().slice(0, 40) || 'English';
    const dir = resolveBlindLanguageDirection(language);
    const label = String(sec?.label || language).trim().slice(0, 80) || language;
    const rawId = String(sec?.id || `sec_${idx + 1}`).trim().replace(/[^a-zA-Z0-9_-]/g, '');
    return {
      id: rawId || `sec_${idx + 1}`,
      index: idx,
      language,
      label,
      dir
    };
  });
}

export function combineBlindSectionsText(sections = []) {
  if (!Array.isArray(sections) || sections.length === 0) return '';
  return sections
    .map((s) => normalizeBlindText(s?.passage ?? s?.text ?? ''))
    .filter((t) => t.length > 0)
    .join('\n\n');
}

/**
 * Deterministically score a multi-section (e.g. Trilingual) Blind Typing submission.
 * Evaluates each language section independently so errors or skips in one script
 * never misalign another script, then computes aggregate exam metrics.
 */
export function evaluateMultiSectionBlindTypingSubmission(secretSections, submittedSectionTexts, serverElapsedSec) {
  const sections = normalizeBlindSections(secretSections);
  if (sections.length === 0) {
    const joined = Array.isArray(submittedSectionTexts)
      ? submittedSectionTexts.map((t) => normalizeBlindText(t || '')).join('\n\n')
      : '';
    return {
      ...evaluateBlindTypingSubmission('', joined, serverElapsedSec),
      sectionResults: []
    };
  }

  const safeSecs = Math.max(1, Math.round(Number(serverElapsedSec) || 1));
  const timeMins = Math.max(safeSecs / 60, 1 / 60);
  const inputs = Array.isArray(submittedSectionTexts) ? submittedSectionTexts : [];

  let referenceChars = 0;
  let totalTypedChars = 0;
  let correctChars = 0;
  let substitutions = 0;
  let insertions = 0;
  let deletions = 0;
  let refReachedChars = 0;
  let unreachedChars = 0;

  const sectionResults = sections.map((sec, idx) => {
    const subNorm = normalizeBlindText(typeof inputs[idx] === 'string' ? inputs[idx] : '');
    const al = alignBlindTyping(sec.passage, subNorm);
    referenceChars += al.referenceChars;
    totalTypedChars += al.totalTypedChars;
    correctChars += al.correctChars;
    substitutions += al.substitutions;
    insertions += al.insertions;
    deletions += al.deletions;
    refReachedChars += al.refReachedChars;
    unreachedChars += al.unreachedChars;

    const secGross = al.totalTypedChars === 0 ? 0 : Number(clamp((al.totalTypedChars / 5) / timeMins, 0, 260).toFixed(2));
    const secNet = al.totalTypedChars === 0 ? 0 : Number(clamp(Math.max(0, secGross - (al.totalErrors / timeMins)), 0, 260).toFixed(2));
    const secAcc = al.totalTypedChars === 0 ? 0 : Number(clamp((al.correctChars / al.totalTypedChars) * 100, 0, 100).toFixed(1));
    const secProg = al.referenceChars === 0 ? 0 : Math.round(clamp((al.refReachedChars / al.referenceChars) * 100, 0, 100));

    return {
      id: sec.id,
      language: sec.language,
      label: sec.label,
      dir: sec.dir,
      referenceChars: al.referenceChars,
      charsTyped: al.totalTypedChars,
      correctChars: al.correctChars,
      incorrectChars: al.incorrectChars,
      totalErrors: al.totalErrors,
      substitutions: al.substitutions,
      insertions: al.insertions,
      deletions: al.deletions,
      unreachedChars: al.unreachedChars,
      accuracy: secAcc,
      progress: secProg,
      grossWpm: secGross,
      netWpm: secNet,
      submittedText: subNorm
    };
  });

  const totalErrors = substitutions + insertions + deletions;
  const incorrectChars = totalErrors;
  const rawGrossWpm = totalTypedChars === 0 ? 0 : (totalTypedChars / 5) / timeMins;
  const grossWpm = Number(clamp(rawGrossWpm, 0, 260).toFixed(2));
  const rawNetWpm = totalTypedChars === 0 ? 0 : Math.max(0, rawGrossWpm - (totalErrors / timeMins));
  const netWpm = Number(clamp(rawNetWpm, 0, 260).toFixed(2));
  const accuracyPct = totalTypedChars === 0
    ? 0
    : Number(clamp((correctChars / totalTypedChars) * 100, 0, 100).toFixed(2));
  const completionPct = referenceChars === 0
    ? 0
    : Number(clamp((refReachedChars / referenceChars) * 100, 0, 100).toFixed(2));

  return {
    grossWpm,
    netWpm,
    wpm: Math.round(netWpm),
    netSpeed: Math.round(netWpm),
    accuracy: Number(accuracyPct.toFixed(1)),
    progress: Math.round(completionPct),
    charsTyped: totalTypedChars,
    referenceChars,
    correctChars,
    incorrectChars,
    totalErrors,
    substitutions,
    insertions,
    deletions,
    unreachedChars,
    timeElapsed: safeSecs,
    score: netWpm,
    displayScore: Number(netWpm.toFixed(1)),
    completedPassage: unreachedChars === 0 && totalTypedChars > 0,
    sectionResults
  };
}
