import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { SkeletonRows } from '../components/ui/Skeleton';
import QuizQuestionImage from '../components/quiz/QuizQuestionImage';
import { dbService, authService } from '../services/db';
import { Trophy, Clock, Target, Lock, CheckCircle2, XCircle } from 'lucide-react';
import { useAntiCheat } from '../hooks/useAntiCheat';
import {
  evaluateQuizQuestionAnswer,
  parseBlankTemplate,
  shuffleMatchRights
} from '../../api/_lib/quizQuestions.js';

const QuizArena = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const studentId = localStorage.getItem('studentId');
  const cleanDisplayName = (localStorage.getItem('displayName') || studentId || 'Contestant')
    .replace(/^guest:/i, '')
    .replace(/_[a-f0-9]{6,16}$/i, '')
    .replace(/_[a-z0-9]{5,8}$/, '');
  const isSubmitting = useRef(false);
  
  const [tournament, setTournament] = useState(null);
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState([]); // Array of selected option indices
  const [timeLeft, setTimeLeft] = useState(null);
  
  const [completed, setCompleted] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!studentId && !id.startsWith('practice-')) {
      navigate('/');
      return;
    }
    
    const init = async () => {
      let t;
      if (id === 'practice-quiz-gk') {
        t = {
          name: 'General Knowledge',
          quizQuestions: [
            { question: 'What is the capital of France?', options: ['London', 'Berlin', 'Paris', 'Madrid'], correctOptionIndex: 2, timeLimitSec: 30 },
            { question: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Saturn'], correctOptionIndex: 1, timeLimitSec: 30 },
            { question: 'What is the largest ocean on Earth?', options: ['Atlantic Ocean', 'Indian Ocean', 'Arctic Ocean', 'Pacific Ocean'], correctOptionIndex: 3, timeLimitSec: 30 },
            { question: 'Which instrument measures atmospheric pressure?', options: ['Thermometer', 'Barometer', 'Hygrometer', 'Anemometer'], correctOptionIndex: 1, timeLimitSec: 30 },
            { question: 'Who painted the ceiling of the Sistine Chapel?', options: ['Leonardo da Vinci', 'Raphael', 'Michelangelo', 'Donatello'], correctOptionIndex: 2, timeLimitSec: 30 },
            { question: 'What is the chemical symbol for Gold?', options: ['Ag', 'Au', 'Fe', 'Gd'], correctOptionIndex: 1, timeLimitSec: 30 },
            { question: 'Which desert is the largest hot desert in the world?', options: ['Gobi', 'Kalahari', 'Sahara', 'Thar'], correctOptionIndex: 2, timeLimitSec: 30 },
            { question: 'How many bones are in the adult human body?', options: ['186', '206', '226', '254'], correctOptionIndex: 1, timeLimitSec: 30 },
            { question: 'Which river flows through Cairo?', options: ['Tigris', 'Danube', 'Nile', 'Amazon'], correctOptionIndex: 2, timeLimitSec: 30 },
            { question: 'In what year did the first Apollo moon landing occur?', options: ['1965', '1967', '1969', '1971'], correctOptionIndex: 2, timeLimitSec: 30 }
          ]
        };
      } else if (id === 'practice-quiz-tech') {
        t = {
          name: 'Tech & Science',
          quizQuestions: [
            { question: 'What does HTML stand for?', options: ['Hyper Text Markup Language', 'High Tech Modern Language', 'Hyperlink Text Module Logic', 'Home Tool Markup Language'], correctOptionIndex: 0, timeLimitSec: 30 },
            { question: 'Who is known as the father of the computer?', options: ['Alan Turing', 'Charles Babbage', 'Bill Gates', 'Tim Berners-Lee'], correctOptionIndex: 1, timeLimitSec: 30 },
            { question: 'What is the most abundant gas in Earth\'s atmosphere?', options: ['Oxygen', 'Carbon Dioxide', 'Nitrogen', 'Hydrogen'], correctOptionIndex: 2, timeLimitSec: 30 },
            { question: 'Which data structure operates on Last-In, First-Out (LIFO)?', options: ['Queue', 'Stack', 'Hash Table', 'Heap'], correctOptionIndex: 1, timeLimitSec: 30 },
            { question: 'What is the speed of light in vacuum (approx)?', options: ['300,000 km/s', '150,000 km/s', '30,000 km/s', '1,000,000 km/s'], correctOptionIndex: 0, timeLimitSec: 30 },
            { question: 'Which HTTP status code indicates Not Found?', options: ['401', '403', '404', '500'], correctOptionIndex: 2, timeLimitSec: 30 },
            { question: 'Which organelle is known as the powerhouse of the cell?', options: ['Ribosome', 'Nucleus', 'Mitochondrion', 'Golgi apparatus'], correctOptionIndex: 2, timeLimitSec: 30 },
            { question: 'How many bits make one byte?', options: ['4', '8', '16', '32'], correctOptionIndex: 1, timeLimitSec: 30 },
            { type: 'tf', question: 'HTTP is a stateless application-layer protocol.', correctAnswerBool: true, timeLimitSec: 25 },
            { type: 'text', question: 'Name the programming language created by Guido van Rossum.', correctAnswer: 'Python', acceptedAnswers: ['Python'], timeLimitSec: 30 },
            {
              type: 'match',
              question: 'Match each technology to its primary role',
              pairs: [
                { left: 'HTML', right: 'Structure' },
                { left: 'CSS', right: 'Styling' },
                { left: 'SQL', right: 'Database Queries' }
              ],
              timeLimitSec: 40
            },
            {
              type: 'blank',
              question: 'One kilobyte contains [1024/1000] bytes in computing, and binary uses base [2/two].',
              template: 'One kilobyte contains [1024/1000] bytes in computing, and binary uses base [2/two].',
              timeLimitSec: 35
            }
          ]
        };
      } else {
        t = await dbService.getTournament(id);
      }

      if (t && t.quizQuestions && t.quizQuestions.length > 0) {
        // Attach original index before shuffling within sections so server answer key grading stays exact
        const indexedQuestions = t.quizQuestions.map((q, origIdx) => {
          const base = { ...q, origIdx, type: q.type || 'mcq' };
          if (base.type === 'match' && (!Array.isArray(base.leftItems) || !Array.isArray(base.rightOptions))) {
            const pairs = Array.isArray(base.pairs) ? base.pairs : [];
            base.leftItems = pairs.map((p) => p.left);
            base.rightOptions = shuffleMatchRights(pairs.map((p) => p.right));
          }
          if (base.type === 'blank' && (!Array.isArray(base.parts) || typeof base.blankCount !== 'number')) {
            const parsed = parseBlankTemplate(base.template || base.question || '');
            base.parts = parsed.parts;
            base.blankCount = parsed.blankCount;
            base.displayPrompt = parsed.displayPrompt;
          }
          return base;
        });
        const sectionsMap = {};
        indexedQuestions.forEach(q => {
          const sec = q.section || 'General';
          if (!sectionsMap[sec]) sectionsMap[sec] = [];
          sectionsMap[sec].push(q);
        });

        const shuffledQuestions = [];
        const uniqueSections = [...new Set(indexedQuestions.map(q => q.section || 'General'))];
        
        uniqueSections.forEach(sec => {
          const sectionQs = sectionsMap[sec];
          for (let i = sectionQs.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [sectionQs[i], sectionQs[j]] = [sectionQs[j], sectionQs[i]];
          }
          shuffledQuestions.push(...sectionQs);
        });
        
        t.quizQuestions = shuffledQuestions;

        setAnswers(Array(t.quizQuestions.length).fill(null));
        setTournament(t);
      } else {
        navigate('/dashboard');
      }
    };
    init();
  }, [id, navigate, studentId]);

  // Initialize question timer strictly AFTER the question paints on screen
  useEffect(() => {
    if (!tournament || completed) return undefined;
    const q = tournament.quizQuestions?.[currentQuestionIdx];
    if (!q) return undefined;
    const limit = Number(q.timeLimitSec) >= 5 ? Number(q.timeLimitSec) : 30;
    const rafId = requestAnimationFrame(() => {
      setTimeLeft(limit);
    });
    return () => cancelAnimationFrame(rafId);
  }, [tournament, currentQuestionIdx, completed]);

  useEffect(() => {
    let timer;
    if (tournament && !completed && timeLeft !== null && timeLeft > 0) {
      timer = setTimeout(() => {
        setTimeLeft(prev => prev - 1);
      }, 1000);
    } else if (tournament && !completed && timeLeft === 0) {
      handleNext(true); // time ran out, auto advance
    }
    return () => clearTimeout(timer);
  }, [completed, timeLeft, tournament]);

  // Keyboard navigation for MCQ & True/False
  useEffect(() => {
    if (!tournament || completed) return;
    const currentQ = tournament.quizQuestions?.[currentQuestionIdx];
    const qType = currentQ?.type || 'mcq';
    if (!currentQ || !['mcq', 'tf'].includes(qType)) return;

    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;

      const key = e.key.toUpperCase();
      if (key === 'ENTER') {
        handleNext();
        return;
      }

      if (qType === 'tf') {
        if (key === '1' || key === 'T' || key === 'A') handleSelectOption(true);
        else if (key === '2' || key === 'F' || key === 'B') handleSelectOption(false);
        return;
      }

      let selectedIdx = -1;
      if (key === '1' || key === 'A') selectedIdx = 0;
      else if (key === '2' || key === 'B') selectedIdx = 1;
      else if (key === '3' || key === 'C') selectedIdx = 2;
      else if (key === '4' || key === 'D') selectedIdx = 3;

      if (selectedIdx >= 0 && selectedIdx < (currentQ.options?.length || 0)) {
        handleSelectOption(selectedIdx);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tournament, completed, currentQuestionIdx, answers]);

  const handleSelectOption = (val) => {
    const currentQ = tournament?.quizQuestions?.[currentQuestionIdx];
    const qType = currentQ?.type || 'mcq';
    const hasKeyVisible = Boolean(
      currentQ &&
      (qType === 'mcq' || qType === 'tf') &&
      (id.startsWith('practice-') || tournament?.showQuizAnswers) &&
      (typeof currentQ.correctOptionIndex === 'number' || typeof currentQ.correctAnswerBool === 'boolean')
    );
    // Once instant feedback reveals the right answer in practice/revealed mode, lock the selection for that question
    if (hasKeyVisible && answers[currentQuestionIdx] !== null && answers[currentQuestionIdx] !== undefined) {
      return;
    }
    const newAnswers = [...answers];
    newAnswers[currentQuestionIdx] = val;
    setAnswers(newAnswers);
  };

  const handleNext = (timeOut = false) => {
    if (currentQuestionIdx < tournament.quizQuestions.length - 1) {
      setCurrentQuestionIdx(prev => prev + 1);
    } else {
      handleFinish();
    }
  };

  const [quizDetails, setQuizDetails] = useState([]);

  const handleFinish = async () => {
    if (isSubmitting.current) return;
    isSubmitting.current = true;
    try {
      localStorage.removeItem(`started_${id}_${studentId}`);
    } catch (e) {}

    setCompleted(true);
    
    // Calculate Score
    let correctCount = 0;
    let totalScore = 0;
    const details = [];
    
    const sectionScores = {};

    tournament.quizQuestions.forEach((q, idx) => {
      const pts = q.points || 1;
      const evalRes = evaluateQuizQuestionAnswer(q, answers[idx]);
      const isCorrect = Boolean(evalRes.isCorrect);

      const sec = q.section || 'General';
      if (!sectionScores[sec]) sectionScores[sec] = { score: 0, max: 0 };
      sectionScores[sec].max += pts;

      if (isCorrect) {
        correctCount++;
        totalScore += pts;
        sectionScores[sec].score += pts;
      }

      details.push({
        type: q.type || 'mcq',
        question: q.displayPrompt || q.question,
        section: sec,
        userAnswer: evalRes.userAnswerDisplay,
        correctAnswer: evalRes.correctAnswerDisplay,
        isCorrect,
        pointsAwarded: isCorrect ? pts : 0,
        maxPoints: pts
      });
    });
    
    // Convert sectionScores object to an array for easy rendering/storing
    const sectionDetails = Object.keys(sectionScores).map(sec => ({
      section: sec,
      score: sectionScores[sec].score,
      max: sectionScores[sec].max
    }));
    
    const accuracy = Math.round((correctCount / tournament.quizQuestions.length) * 100);
    setFinalScore(totalScore);
    setQuizDetails(details);

    if (studentId) {
      try {
        const saved = await dbService.saveResult(id, {
          studentId,
          score: totalScore,
          accuracy,
          correctAnswers: correctCount,
          totalQuestions: tournament.quizQuestions.length,
          progress: 100,
          wpm: 0,
          answers: tournament.quizQuestions.map((q, qIdx) => ({
            origIdx: q.origIdx ?? qIdx,
            answer: answers[qIdx]
          })),
          quizDetails: id.startsWith('practice-') ? details : undefined,
          sectionDetails: id.startsWith('practice-') ? sectionDetails : undefined
        });
        if (!id.startsWith('practice-') && saved) {
          if (typeof saved.score === 'number') setFinalScore(saved.score);
          if (Array.isArray(saved.quizDetails)) setQuizDetails(saved.quizDetails);
        }
      } catch (err) {
        console.error('Failed to save quiz result:', err);
        setSaveError(err?.message || 'Unable to save your quiz submission. Please check your connection or contact an organizer.');
      }
    }
  };

  useAntiCheat(() => {
    if (!completed && !isSubmitting.current) handleFinish();
  }, id.startsWith('practice-'));

  if (!tournament) {
    return (
      <div className="container" style={{ maxWidth: '820px', padding: '3rem 1rem' }}>
        <Card padding="0"><SkeletonRows count={4} /></Card>
      </div>
    );
  }

  if (completed) {
    const isPractice = id.startsWith('practice-');
    const currentUser = authService.getCurrentUser();
    const isAdmin = authService.isAdmin();
    const isGuest = authService.isGuest();
    const isRegisteredOwner = !isGuest && currentUser?.username && typeof tournament?.createdBy === 'string' && !tournament.createdBy.startsWith('guest:') && tournament.createdBy.toLowerCase() === currentUser.username.toLowerCase();
    const isManager = isAdmin || isRegisteredOwner;
    const canShowAnswers = isPractice || isManager || !!tournament?.showQuizAnswers;

    return (
      <div className="container" style={{ maxWidth: '800px', margin: '0 auto', paddingBottom: '4rem' }}>
        <Card style={{ textAlign: 'center', padding: '3rem 2rem', marginBottom: '2rem' }}>
          <Trophy size={64} color="var(--accent-primary)" style={{ margin: '0 auto 1.5rem' }} />
          <h2 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>Quiz Complete!</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>Great job, {cleanDisplayName}!</p>
          {saveError && (
            <div role="alert" style={{ padding: '0.85rem 1rem', marginBottom: '1.5rem', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.12)', border: '1px solid rgba(244, 63, 94, 0.35)', color: 'var(--danger)', fontSize: '0.9rem' }}>
              {saveError}
            </div>
          )}
          
          <div style={{ display: 'flex', justifyContent: 'center', gap: '4rem', marginBottom: '2rem' }}>
            <div>
              <div style={{ fontSize: '3rem', fontWeight: '800', color: 'var(--accent-primary)' }}>{finalScore}</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '1rem' }}>Total Points</div>
            </div>
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Button onClick={() => navigate('/dashboard')} variant="secondary">Back to Dashboard</Button>
            <Button onClick={() => navigate(`/leaderboard/${id}`)}>View Leaderboard</Button>
          </div>
        </Card>

        {canShowAnswers ? (
          <>
            <h3 style={{ fontSize: '1.5rem', marginBottom: '1.5rem' }}>Your Results</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {quizDetails.map((detail, idx) => (
                <Card key={idx} style={{ padding: '1.5rem', borderLeft: `4px solid ${detail.isCorrect ? 'var(--success)' : 'var(--error)'}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                    <h4 style={{ fontSize: '1.1rem', fontWeight: '600', flex: '1 1 220px', margin: 0 }}>{idx + 1}. {detail.question}</h4>
                    <div style={{ background: 'var(--glass-bg)', padding: '0.25rem 0.75rem', borderRadius: '20px', fontSize: '0.9rem', color: detail.isCorrect ? 'var(--success)' : 'var(--error)', whiteSpace: 'nowrap' }}>
                      {detail.pointsAwarded} / {detail.maxPoints} pts
                    </div>
                  </div>
                  
                  <div className="responsive-2col">
                    <div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Your Answer</div>
                      <div style={{ color: detail.isCorrect ? 'var(--success)' : 'var(--error)', fontWeight: '500' }}>
                        {detail.userAnswer}
                      </div>
                    </div>
                    {!detail.isCorrect && (
                      <div>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Correct Answer</div>
                        <div style={{ color: 'var(--success)', fontWeight: '500' }}>
                          {detail.correctAnswer}
                        </div>
                      </div>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </>
        ) : (
          <Card style={{ padding: '2.5rem 2rem', textAlign: 'center', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '12px' }}>
            <div style={{
              width: '54px',
              height: '54px',
              borderRadius: '50%',
              background: 'rgba(234, 179, 8, 0.12)',
              border: '1px solid rgba(234, 179, 8, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1rem',
              color: '#eab308'
            }}>
              <Lock size={26} />
            </div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-primary)' }}>
              Answers Hidden by Organizer
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', maxWidth: '520px', margin: '0 auto 1.5rem', lineHeight: '1.6' }}>
              Your submission has been securely recorded. The tournament host has hidden question breakdowns and correct answers while the competition is active.
            </p>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.45rem 1rem', background: 'var(--surface)', borderRadius: '20px', border: '1px solid var(--border)', fontSize: '0.85rem', color: 'var(--text-tertiary)' }}>
              <Clock size={15} /> Check back on the leaderboard once the host reveals answers
            </div>
          </Card>
        )}
      </div>
    );
  }

  const currentQ = tournament.quizQuestions[currentQuestionIdx];

  return (
    <div
      className="container arena-viewport-stack"
      style={{ maxWidth: '820px', padding: '0 0.75rem', userSelect: 'none' }}
      onCopy={e => e.preventDefault()}
      onCut={e => e.preventDefault()}
      onPaste={e => e.preventDefault()}
      onContextMenu={e => e.preventDefault()}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
        <span style={{ background: 'rgba(99, 102, 241, 0.15)', color: 'var(--accent-primary)', padding: '0.2rem 0.65rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase' }}>
          {currentQ.section || 'Quiz'}
        </span>
        <div style={{ flex: 1, height: '5px', background: 'var(--surface-2)', borderRadius: '999px', overflow: 'hidden', border: '1px solid var(--border)' }} aria-hidden="true">
          <div style={{ width: `${Math.round(((currentQuestionIdx + 1) / tournament.quizQuestions.length) * 100)}%`, height: '100%', background: 'var(--disc-quiz)', transition: 'width 0.25s ease' }} />
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
          <div className="font-mono-numbers" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--glass-bg)', padding: '0.28rem 0.65rem', borderRadius: '8px', border: '1px solid var(--glass-border)', fontWeight: '700', fontSize: '0.82rem' }}>
            <Target size={14} color="var(--disc-quiz)" /> {currentQuestionIdx + 1}/{tournament.quizQuestions.length}
          </div>
          {timeLeft !== null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: timeLeft < 10 && timeLeft > 0 ? 'var(--danger-bg)' : 'var(--surface-2)', padding: '0.28rem 0.65rem', borderRadius: '8px', border: `1px solid ${timeLeft < 10 && timeLeft > 0 ? 'var(--danger-border)' : 'var(--border)'}`, color: timeLeft < 10 && timeLeft > 0 ? 'var(--danger)' : 'var(--text-primary)', fontSize: '0.82rem', fontWeight: '700' }}>
              <Clock size={14} /> <span className="font-mono-numbers">{timeLeft}s</span>
            </div>
          )}
        </div>
      </div>

      <Card style={{ padding: '1.15rem', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <h2 style={{ fontSize: 'clamp(1.08rem, 2vw, 1.32rem)', margin: 0, lineHeight: '1.38' }}>
          {currentQ.type === 'blank' ? 'Fill in the blanks:' : currentQ.question}
        </h2>
        {currentQ.imageUrl && (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <QuizQuestionImage imageUrl={currentQ.imageUrl} maxHeight="220px" />
          </div>
        )}

        <div style={{
          display: (currentQ.type === 'mcq' || currentQ.type === 'tf') ? 'grid' : 'block',
          gridTemplateColumns: (currentQ.type === 'mcq' || currentQ.type === 'tf') ? 'repeat(auto-fit, minmax(240px, 1fr))' : '1fr',
          gap: '0.65rem',
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          alignContent: 'start'
        }}>
          {currentQ.type === 'text' ? (
            <div style={{ marginTop: '0.35rem' }}>
              <input
                type="text"
                aria-label="Quiz text answer"
                placeholder="Type your answer..."
                value={answers[currentQuestionIdx] || ''}
                onChange={(e) => handleSelectOption(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleNext(false);
                  }
                }}
                className="input-ui"
                style={{ padding: '0.85rem', fontSize: '1rem' }}
                autoFocus
              />
            </div>
          ) : currentQ.type === 'tf' ? (
            [
              { label: 'True', val: true, letter: 'T' },
              { label: 'False', val: false, letter: 'F' }
            ].map((item) => {
              const chosen = answers[currentQuestionIdx];
              const hasAnswered = chosen === true || chosen === false;
              const isSelected = chosen === item.val;
              const expectedBool = typeof currentQ.correctAnswerBool === 'boolean'
                ? currentQ.correctAnswerBool
                : (currentQ.correctOptionIndex !== 1);
              const canShowInstantKey = Boolean(
                (id.startsWith('practice-') || tournament?.showQuizAnswers) &&
                (typeof currentQ.correctAnswerBool === 'boolean' || typeof currentQ.correctOptionIndex === 'number')
              );
              const isCorrectOption = canShowInstantKey && item.val === expectedBool;
              const isWrongSelected = canShowInstantKey && hasAnswered && isSelected && !isCorrectOption;
              const showRightHighlight = hasAnswered && isCorrectOption;

              const bg = showRightHighlight
                ? 'rgba(16, 185, 129, 0.14)'
                : isWrongSelected
                  ? 'rgba(244, 63, 94, 0.14)'
                  : isSelected
                    ? 'var(--primary-glow)'
                    : 'var(--surface-2)';
              const borderCol = showRightHighlight
                ? 'var(--success)'
                : isWrongSelected
                  ? 'var(--danger)'
                  : isSelected
                    ? 'var(--primary)'
                    : 'var(--border)';
              const badgeBg = showRightHighlight
                ? 'var(--success)'
                : isWrongSelected
                  ? 'var(--danger)'
                  : isSelected
                    ? 'var(--primary-solid)'
                    : 'var(--surface)';

              return (
                <button
                  key={item.label}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectOption(item.val)}
                  style={{
                    padding: '0.95rem 1.1rem',
                    borderRadius: '10px',
                    background: bg,
                    border: `1.5px solid ${borderCol}`,
                    cursor: (canShowInstantKey && hasAnswered) ? 'default' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    fontSize: '1.05rem',
                    textAlign: 'left',
                    width: '100%'
                  }}
                >
                  <div style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '6px',
                    background: badgeBg,
                    color: (isSelected || showRightHighlight || isWrongSelected) ? '#ffffff' : 'var(--text-secondary)',
                    border: `1px solid ${(isSelected || showRightHighlight || isWrongSelected) ? borderCol : 'var(--border)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.8rem',
                    fontWeight: '800',
                    flexShrink: 0
                  }}>
                    {item.letter}
                  </div>
                  <span style={{ fontWeight: '700', color: 'var(--text-primary)', flex: 1 }}>{item.label}</span>
                  {showRightHighlight && <CheckCircle2 size={18} color="var(--success)" />}
                  {isWrongSelected && <XCircle size={18} color="var(--danger)" />}
                </button>
              );
            })
          ) : currentQ.type === 'match' ? (
            <div style={{ display: 'grid', gap: '0.65rem' }}>
              {(currentQ.leftItems || []).map((leftLabel, pIdx) => {
                const currentArr = Array.isArray(answers[currentQuestionIdx])
                  ? answers[currentQuestionIdx]
                  : Array((currentQ.leftItems || []).length).fill('');
                return (
                  <div
                    key={pIdx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(120px, 1fr) auto minmax(150px, 1.1fr)',
                      alignItems: 'center',
                      gap: '0.65rem',
                      padding: '0.7rem 0.9rem',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)'
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{leftLabel}</span>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>=</span>
                    <select
                      className="select-ui"
                      aria-label={`Select match for ${leftLabel}`}
                      value={currentArr[pIdx] || ''}
                      onChange={(e) => {
                        const nextArr = [...currentArr];
                        nextArr[pIdx] = e.target.value;
                        handleSelectOption(nextArr);
                      }}
                    >
                      <option value="">Choose match...</option>
                      {(currentQ.rightOptions || []).map((opt, rIdx) => (
                        <option key={rIdx} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          ) : currentQ.type === 'blank' ? (
            <div style={{ display: 'grid', gap: '0.85rem' }}>
              <div style={{ fontSize: '1.08rem', lineHeight: 2.1, padding: '0.85rem 1rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                {(currentQ.parts || []).map((part, pIdx) => {
                  const currentBlanks = Array.isArray(answers[currentQuestionIdx])
                    ? answers[currentQuestionIdx]
                    : Array(currentQ.blankCount || 0).fill('');
                  return (
                    <React.Fragment key={pIdx}>
                      <span>{part}</span>
                      {pIdx < (currentQ.blankCount || 0) && (
                        <input
                          type="text"
                          aria-label={`Blank ${pIdx + 1}`}
                          placeholder={`Blank ${pIdx + 1}`}
                          value={currentBlanks[pIdx] || ''}
                          onChange={(e) => {
                            const nextBlanks = [...currentBlanks];
                            nextBlanks[pIdx] = e.target.value;
                            handleSelectOption(nextBlanks);
                          }}
                          className="input-ui"
                          style={{
                            display: 'inline-block',
                            width: '150px',
                            margin: '0 0.35rem',
                            padding: '0.32rem 0.6rem',
                            fontSize: '0.95rem',
                            verticalAlign: 'baseline'
                          }}
                          autoFocus={pIdx === 0}
                        />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ) : (
            currentQ.options.map((opt, idx) => {
              const chosen = answers[currentQuestionIdx];
              const hasAnswered = chosen !== null && chosen !== undefined;
              const isSelected = chosen === idx;
              const canShowInstantKey = Boolean((id.startsWith('practice-') || tournament?.showQuizAnswers) && typeof currentQ.correctOptionIndex === 'number');
              const isCorrectOption = canShowInstantKey && idx === currentQ.correctOptionIndex;
              const isWrongSelected = canShowInstantKey && hasAnswered && isSelected && !isCorrectOption;
              const showRightHighlight = hasAnswered && isCorrectOption;

              const bg = showRightHighlight
                ? 'rgba(16, 185, 129, 0.14)'
                : isWrongSelected
                  ? 'rgba(244, 63, 94, 0.14)'
                  : isSelected
                    ? 'var(--primary-glow)'
                    : 'var(--surface-2)';
              const borderCol = showRightHighlight
                ? 'var(--success)'
                : isWrongSelected
                  ? 'var(--danger)'
                  : isSelected
                    ? 'var(--primary)'
                    : 'var(--border)';
              const badgeBg = showRightHighlight
                ? 'var(--success)'
                : isWrongSelected
                  ? 'var(--danger)'
                  : isSelected
                    ? 'var(--primary-solid)'
                    : 'var(--surface)';

              const optionLetter = ['A', 'B', 'C', 'D'][idx] || idx + 1;
              return (
                <button
                  key={idx}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectOption(idx)}
                  style={{
                    padding: '0.75rem 0.95rem',
                    borderRadius: '10px',
                    background: bg,
                    border: `1.5px solid ${borderCol}`,
                    cursor: (canShowInstantKey && hasAnswered) ? 'default' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    fontSize: '0.94rem',
                    textAlign: 'left',
                    width: '100%'
                  }}
                >
                  <div style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '6px',
                    background: badgeBg,
                    color: (isSelected || showRightHighlight || isWrongSelected) ? '#ffffff' : 'var(--text-secondary)',
                    border: `1px solid ${(isSelected || showRightHighlight || isWrongSelected) ? borderCol : 'var(--border)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    flexShrink: 0
                  }}>
                    {optionLetter}
                  </div>
                  <span style={{ fontWeight: (isSelected || showRightHighlight) ? '600' : '500', color: 'var(--text-primary)', flex: 1 }}>{opt}</span>
                  {showRightHighlight && <CheckCircle2 size={17} color="var(--success)" style={{ flexShrink: 0 }} />}
                  {isWrongSelected && <XCircle size={17} color="var(--danger)" style={{ flexShrink: 0 }} />}
                </button>
              );
            })
          )}
        </div>
      </Card>

      <div style={{ display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
        <Button onClick={() => handleNext(false)} size="sm" style={{ padding: '0.6rem 1.45rem', fontSize: '0.92rem' }}>
          {currentQuestionIdx < tournament.quizQuestions.length - 1 ? 'Next' : 'Submit'}
        </Button>
      </div>
    </div>
  );
};

export default QuizArena;
