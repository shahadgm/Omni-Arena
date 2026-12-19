/**
 * Authoritative server-side score calculation and payload validation helpers
 * for all Omni Arena competition engines.
 */

export const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

import { evaluateQuizQuestionAnswer } from './quizQuestions.js';

export function sanitizeText(str, maxLen = 500) {
  if (typeof str !== 'string') return '';
  return str.slice(0, maxLen);
}

export function validateAndScoreAbandonment() {
  return {
    score: 0,
    displayScore: 0,
    accuracy: 0,
    progress: 0,
    wpm: 0,
    timeElapsed: 0,
    abandoned: true
  };
}

/**
 * Recompute or bound-check typing sprint metrics.
 */
export function scoreTypingSubmission(tournament, submission, serverElapsedSec) {
  const sections = Array.isArray(tournament?.customText) && tournament.customText.length > 0
    ? tournament.customText
    : null;

  const clientElapsedSec = clamp(Math.round(Number(submission?.timeElapsedSecs) || 0), 2, 86400);
  const effectiveSecs = serverElapsedSec > 0
    ? Math.max(1, serverElapsedSec)
    : clientElapsedSec;
  const timeMins = Math.max(effectiveSecs / 60, 0.05);

  if (sections) {
    const rawInputs = Array.isArray(submission?.sectionInputs) ? submission.sectionInputs : [];
    let totalScore = 0;
    let totalErrs = 0;
    let totalChars = 0;
    let totalTargetChars = 0;
    const sectionStats = [];

    sections.forEach((sec, idx) => {
      const target = typeof sec.text === 'string' ? sec.text : '';
      const rawInput = typeof rawInputs[idx] === 'string'
        ? rawInputs[idx].slice(0, target.length + 250)
        : '';

      const secChars = rawInput.length;
      const targetChars = target.length;
      totalChars += secChars;
      totalTargetChars += targetChars;

      let secErrs = 0;
      for (let i = 0; i < secChars; i++) {
        if (rawInput[i] !== target[i]) secErrs++;
      }
      totalErrs += secErrs;

      const secGrossWpm = (secChars / 5) / timeMins;
      const secNetWpm = Math.min(260, Math.max(0, secGrossWpm - (secErrs / timeMins)));
      const secAccuracy = secChars === 0 ? 0 : Math.max(0, ((secChars - secErrs) / secChars) * 100);
      const secProgress = targetChars === 0 ? 0 : Math.min(100, (secChars / targetChars) * 100);
      const secScore = secNetWpm * (secAccuracy / 100) * (secProgress / 100);

      totalScore += secScore;
      sectionStats.push({
        language: sanitizeText(sec.language || `Part ${idx + 1}`, 40),
        wpm: Math.round(secNetWpm),
        accuracy: Math.round(secAccuracy),
        progress: Math.round(secProgress),
        score: Number(secScore.toFixed(2))
      });
    });

    const grossWpm = (totalChars / 5) / timeMins;
    const netWpm = Math.min(260, Math.max(0, grossWpm - (totalErrs / timeMins)));
    const overallAccuracy = totalChars === 0 ? 0 : Math.max(0, ((totalChars - totalErrs) / totalChars) * 100);
    const overallProgress = totalTargetChars === 0 ? 0 : Math.min(100, (totalChars / totalTargetChars) * 100);

    return {
      wpm: Math.round(netWpm),
      netSpeed: Math.round(netWpm),
      accuracy: Math.round(overallAccuracy),
      charsTyped: totalChars,
      progress: Math.round(overallProgress),
      score: Number(totalScore.toFixed(2)),
      displayScore: Number(totalScore.toFixed(1)),
      timeElapsed: Math.round(effectiveSecs),
      sectionDetails: sectionStats
    };
  }

  const charsTyped = clamp(Math.round(Number(submission?.charsTyped) || 0), 0, 50000);
  const accuracy = clamp(Math.round(Number(submission?.accuracy) || 0), 0, 100);
  const progress = clamp(Math.round(Number(submission?.progress) || 0), 0, 100);
  const maxPlausibleWpm = Math.min(260, Math.round((charsTyped / 5) / timeMins));
  const netWpm = clamp(Math.round(Number(submission?.wpm) || 0), 0, maxPlausibleWpm);

  const sanitizedSections = Array.isArray(submission?.sectionDetails)
    ? submission.sectionDetails.slice(0, 10).map((s) => ({
        language: sanitizeText(s?.language || 'Typing', 40),
        wpm: clamp(Math.round(Number(s?.wpm) || 0), 0, 260),
        accuracy: clamp(Math.round(Number(s?.accuracy) || 0), 0, 100),
        progress: clamp(Math.round(Number(s?.progress) || 0), 0, 100),
        score: clamp(Number(s?.score) || 0, 0, 260)
      }))
    : [];

  const computedScore = sanitizedSections.length > 0
    ? sanitizedSections.reduce((sum, s) => sum + (s.wpm * (s.accuracy / 100) * (s.progress / 100)), 0)
    : netWpm * (accuracy / 100) * (progress / 100);

  return {
    wpm: netWpm,
    netSpeed: netWpm,
    accuracy,
    charsTyped,
    progress,
    score: Number(computedScore.toFixed(2)),
    displayScore: Number(computedScore.toFixed(1)),
    timeElapsed: Math.round(effectiveSecs),
    sectionDetails: sanitizedSections
  };
}

/**
 * Authoritatively grades Knowledge Quiz submissions against the server answer key.
 */
export function scoreQuizSubmission(tournament, secretDoc, submission, serverElapsedSec) {
  const authoritativeQs = Array.isArray(secretDoc?.quizAnswerKey) && secretDoc.quizAnswerKey.length > 0
    ? secretDoc.quizAnswerKey
    : (Array.isArray(tournament?.quizQuestions) ? tournament.quizQuestions : []);

  if (authoritativeQs.length === 0) {
    throw new Error('Tournament contains no quiz questions to grade.');
  }

  const submittedAnswers = Array.isArray(submission?.answers) ? submission.answers : [];
  let correctCount = 0;
  let totalScore = 0;
  const details = [];
  const sectionScores = {};

  const submittedByOrigIdx = new Map();
  submittedAnswers.forEach((entry, idx) => {
    if (entry && typeof entry === 'object' && Number.isInteger(entry.origIdx)) {
      submittedByOrigIdx.set(entry.origIdx, entry.answer);
    } else {
      submittedByOrigIdx.set(idx, entry);
    }
  });

  authoritativeQs.forEach((q, origIdx) => {
    const pts = Math.max(1, Number(q.points) || 1);
    const ans = submittedByOrigIdx.has(origIdx) ? submittedByOrigIdx.get(origIdx) : null;
    const sec = sanitizeText(q.section || 'General', 60);
    if (!sectionScores[sec]) sectionScores[sec] = { score: 0, max: 0 };
    sectionScores[sec].max += pts;

    const evalRes = evaluateQuizQuestionAnswer(q, ans);
    const isCorrect = Boolean(evalRes.isCorrect);
    const userAnswerDisplay = evalRes.userAnswerDisplay;
    const correctAnswerDisplay = evalRes.correctAnswerDisplay;

    if (isCorrect) {
      correctCount++;
      totalScore += pts;
      sectionScores[sec].score += pts;
    }

    details.push({
      type: q.type || 'mcq',
      question: sanitizeText(q.displayPrompt || q.question || '', 500),
      section: sec,
      userAnswer: userAnswerDisplay,
      correctAnswer: correctAnswerDisplay,
      isCorrect,
      pointsAwarded: isCorrect ? pts : 0,
      maxPoints: pts,
      ...(evalRes.pairResults ? { pairResults: evalRes.pairResults } : {}),
      ...(evalRes.blankResults ? { blankResults: evalRes.blankResults } : {})
    });
  });

  const sectionDetails = Object.keys(sectionScores).map((sec) => ({
    section: sec,
    score: sectionScores[sec].score,
    max: sectionScores[sec].max
  }));

  const accuracy = Math.round((correctCount / authoritativeQs.length) * 100);
  const timeElapsed = Math.max(1, serverElapsedSec || Number(submission?.timeElapsed) || 1);

  return {
    score: totalScore,
    displayScore: totalScore,
    accuracy,
    correctAnswers: correctCount,
    totalQuestions: authoritativeQs.length,
    progress: 100,
    wpm: 0,
    timeElapsed: Math.round(timeElapsed),
    quizDetails: details,
    sectionDetails
  };
}

/**
 * Authoritatively grades Crossword submissions against stored crossword layout.
 */
export function scoreCrosswordSubmission(tournament, secretDoc, submission, serverElapsedSec) {
  const layout = secretDoc?.crosswordLayout || tournament?.crosswordLayout;
  if (!layout || !Array.isArray(layout.table) || !Array.isArray(layout.result)) {
    throw new Error('Tournament crossword layout is missing.');
  }

  const userInputs = submission?.userInputs && typeof submission.userInputs === 'object'
    ? submission.userInputs
    : {};

  let total = 0;
  let correctLetters = 0;

  for (let r = 0; r < layout.table.length; r++) {
    const rowStr = layout.table[r];
    for (let c = 0; c < rowStr.length; c++) {
      if (rowStr[c] !== '-') {
        total++;
        const expected = String(rowStr[c]).toUpperCase();
        const actual = typeof userInputs[`${r},${c}`] === 'string'
          ? userInputs[`${r},${c}`].trim().toUpperCase().slice(0, 1)
          : '';
        if (actual && actual === expected) {
          correctLetters++;
        }
      }
    }
  }

  let correctWords = 0;
  layout.result.forEach((wordObj) => {
    const { answer, startx, starty, orientation } = wordObj;
    if (!answer) return;
    let isWordCorrect = true;
    for (let i = 0; i < answer.length; i++) {
      const r = orientation === 'across' ? starty - 1 : starty - 1 + i;
      const c = orientation === 'across' ? startx - 1 + i : startx - 1;
      const actual = typeof userInputs[`${r},${c}`] === 'string'
        ? userInputs[`${r},${c}`].trim().toUpperCase().slice(0, 1)
        : '';
      if (actual !== String(answer[i]).toUpperCase()) {
        isWordCorrect = false;
        break;
      }
    }
    if (isWordCorrect) correctWords++;
  });

  const totalWords = layout.result.length || 1;
  const accuracy = total > 0 ? Math.round((correctLetters / total) * 100) : 0;
  const progress = Math.round((correctWords / totalWords) * 100);
  const clientSecs = clamp(Math.round(Number(submission?.timeElapsed) || 0), 1, 86400);
  const timeElapsed = serverElapsedSec > 0 ? Math.max(1, serverElapsedSec) : clientSecs;
  const score = correctWords > 0 ? Math.max(1, (correctWords * 100000) - timeElapsed) : 0;

  return {
    accuracy,
    timeElapsed,
    progress,
    score,
    displayScore: correctWords,
    correctCount: correctWords,
    totalQuestions: layout.result.length,
    wpm: 0
  };
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Authoritatively validates Map Geography submissions against tournament coordinates & answers.
 */
export function scoreMapSubmission(tournament, submission, serverElapsedSec) {
  const mapLocations = Array.isArray(tournament?.mapLocations) && tournament.mapLocations.length > 0
    ? tournament.mapLocations
    : null;
  const expectedTotal = mapLocations ? mapLocations.length : 10;
  const qMode = tournament?.questionType === 'name-the-place' ? 'name-the-place' : 'find-on-map';

  const locByNormName = new Map();
  if (mapLocations) {
    mapLocations.forEach((loc) => {
      const k = String(loc.name || loc.prompt || '').trim().toLowerCase();
      if (k) locByNormName.set(k, loc);
    });
  }

  const rawDetails = Array.isArray(submission?.mapDetails) ? submission.mapDetails.slice(0, expectedTotal) : [];
  const seenNames = new Set();
  const sanitizedDetails = [];
  let validOkCount = 0;

  rawDetails.forEach((item) => {
    const cleanName = sanitizeText(item?.name || '', 120).trim();
    const norm = cleanName.toLowerCase();
    if (!norm || seenNames.has(norm)) return;
    if (mapLocations && !locByNormName.has(norm)) return;
    seenNames.add(norm);

    const targetLoc = mapLocations ? locByNormName.get(norm) : null;
    let verifiedOk = false;

    if (!item?.skipped && targetLoc) {
      if (qMode === 'name-the-place') {
        const picked = String(item?.selectedOptionName || '').trim().toLowerCase();
        const expectedLocName = String(targetLoc.name || targetLoc.prompt || '').trim().toLowerCase();
        verifiedOk = Boolean(picked && (picked === expectedLocName || expectedLocName.includes(picked)));
      } else {
        const cLat = Number(item?.clickedCoords?.lat);
        const cLng = Number(item?.clickedCoords?.lng);
        const tLat = Number(targetLoc.lat);
        const tLng = Number(targetLoc.lng);
        const clickedFeat = String(item?.clickedFeatureName || '').trim().toLowerCase();
        const featureMatchesTarget = Boolean(
          clickedFeat && (
            clickedFeat === norm ||
            norm.includes(clickedFeat) ||
            (clickedFeat.length >= 4 && clickedFeat.includes(norm))
          )
        );
        if (
          Number.isFinite(cLat) && Number.isFinite(cLng) &&
          Number.isFinite(tLat) && Number.isFinite(tLng)
        ) {
          const allowedKm = featureMatchesTarget
            ? Math.max(Number(targetLoc.radiusKm) || 500, 1500)
            : Math.max(Number(targetLoc.radiusKm) || 250, 250);
          verifiedOk = haversineKm(cLat, cLng, tLat, tLng) <= allowedKm;
        } else if (featureMatchesTarget) {
          verifiedOk = true;
        }
      }
    } else if (!item?.skipped && !mapLocations) {
      verifiedOk = Boolean(item?.ok);
    }

    if (verifiedOk) validOkCount++;
    sanitizedDetails.push({
      name: cleanName,
      ok: verifiedOk,
      fact: sanitizeText(item?.fact || '', 240),
      subtitle: sanitizeText(item?.subtitle || '', 120)
    });
  });

  const clientSecs = clamp(Math.round(Number(submission?.timeElapsed) || 0), 1, 86400);
  const timeElapsed = serverElapsedSec > 0 ? Math.max(1, serverElapsedSec) : clientSecs;
  const score = clamp(validOkCount, 0, expectedTotal);
  const accuracy = Math.round((score / Math.max(expectedTotal, 1)) * 100);

  return {
    score,
    displayScore: score,
    accuracy,
    progress: 100,
    wpm: 0,
    timeElapsed,
    mapDetails: sanitizedDetails
  };
}

export function buildPublicLeaderboardProjection(competitionId, resultData) {
  return {
    competitionId,
    studentId: resultData.studentId,
    displayName: resultData.displayName || 'Contestant',
    isGuest: Boolean(resultData.isGuest),
    score: Number(resultData.score) || 0,
    displayScore: resultData.displayScore !== undefined ? resultData.displayScore : (Number(resultData.score) || 0),
    wpm: Number(resultData.wpm) || 0,
    accuracy: Number(resultData.accuracy) || 0,
    progress: Number(resultData.progress) || 0,
    charsTyped: Number(resultData.charsTyped) || 0,
    timeElapsed: typeof resultData.timeElapsed === 'number' ? resultData.timeElapsed : null,
    correctAnswers: typeof resultData.correctAnswers === 'number' ? resultData.correctAnswers : null,
    totalQuestions: typeof resultData.totalQuestions === 'number' ? resultData.totalQuestions : null,
    sectionDetails: Array.isArray(resultData.sectionDetails) ? resultData.sectionDetails : null,
    won: typeof resultData.won === 'boolean' ? resultData.won : null,
    abandoned: Boolean(resultData.abandoned),
    antiCheatFlags: Number(resultData.antiCheatFlags) || 0,
    antiCheatVoided: Boolean(resultData.antiCheatVoided),
    date: resultData.date
  };
}
