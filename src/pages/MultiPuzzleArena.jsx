import React, { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { dbService } from '../services/db';
import { generateNonogram, generateShikaku, generateSudoku, solveSudoku, generateClues } from '../utils/puzzleGenerators';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { SkeletonCardGrid } from '../components/ui/Skeleton';
import { Trophy, RotateCcw, Home, Award } from 'lucide-react';
import { useAntiCheat } from '../hooks/useAntiCheat';

const NonogramBoard = lazy(() => import('../components/puzzles/NonogramBoard'));
const ShikakuBoard = lazy(() => import('../components/puzzles/ShikakuBoard'));
const SudokuBoard = lazy(() => import('../components/puzzles/SudokuBoard'));

const MultiPuzzleArena = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const studentId = localStorage.getItem('studentId');
  const isPractice = id.startsWith('practice-');

  const [puzzles, setPuzzles] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeElapsed, setTimeElapsed] = useState(0);
  const [timerPaused, setTimerPaused] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [puzzleScores, setPuzzleScores] = useState([]);
  const [finalStats, setFinalStats] = useState(null);
  const [saveError, setSaveError] = useState('');

  const solvedIndicesRef = useRef(new Set());
  const isSubmitting = useRef(false);

  useEffect(() => {
    if (!studentId && !isPractice) {
      navigate('/dashboard');
      return;
    }

    // Reset state cleanly if :id changes
    setCurrentIdx(0);
    setTimeElapsed(0);
    setTimerPaused(false);
    setCompleted(false);
    setPuzzleScores([]);
    setFinalStats(null);
    solvedIndicesRef.current = new Set();
    isSubmitting.current = false;

    const parseGridSafe = (val) => (Array.isArray(val) ? val : typeof val === 'string' ? JSON.parse(val) : null);

    const initPuzzles = async () => {
      setLoading(true);
      if (isPractice) {
        let puz = null;
        let type = '';
        if (id.startsWith('practice-nonogram')) {
          type = 'nonogram';
          puz = generateNonogram(id);
        } else if (id.startsWith('practice-sudoku')) {
          type = 'sudoku';
          puz = { ...generateSudoku(id), id, isPractice: true };
        } else {
          type = 'shikaku';
          puz = generateShikaku(id);
        }
        setPuzzles([{ type, data: puz }]);
      } else {
        const t = await dbService.getTournament(id);
        if (!t) {
          navigate('/dashboard');
          return;
        }

        if (t.puzzles && Array.isArray(t.puzzles) && t.puzzles.length > 0) {
          const loadedPuzzles = t.puzzles.map((pConfig, index) => {
            if (pConfig.type === 'nonogram') {
              const grid = parseGridSafe(pConfig.customGrid);
              if (grid) return { type: 'nonogram', data: generateClues(grid) };
              return { type: 'nonogram', data: generateNonogram(id + index, pConfig.size) };
            } else if (pConfig.type === 'sudoku') {
              const initialGrid = parseGridSafe(pConfig.customGrid);
              if (initialGrid) {
                const solution = solveSudoku(initialGrid) || initialGrid;
                return { type: 'sudoku', data: { size: 9, initialGrid, solution, difficulty: pConfig.size || 'medium', isPractice: false } };
              }
              return { type: 'sudoku', data: { ...generateSudoku(id + index, pConfig.size), isPractice: false } };
            } else {
              const grid = parseGridSafe(pConfig.customGrid);
              if (grid) return { type: 'shikaku', data: { size: grid.length, grid } };
              return { type: 'shikaku', data: generateShikaku(id + index, pConfig.size) };
            }
          });
          setPuzzles(loadedPuzzles);
        } else {
          let puz = null;
          if (t.gameType === 'nonogram') {
            const grid = parseGridSafe(t.customPuzzle);
            puz = grid ? generateClues(grid) : generateNonogram(id, t.puzzleSize);
            setPuzzles([{ type: 'nonogram', data: puz }]);
          } else if (t.gameType === 'sudoku') {
            const initialGrid = parseGridSafe(t.customPuzzle);
            if (initialGrid) {
              const solution = solveSudoku(initialGrid) || initialGrid;
              puz = { size: 9, initialGrid, solution, difficulty: t.difficulty || 'medium', isPractice: false };
            } else {
              puz = { ...generateSudoku(id, t.difficulty || t.puzzleSize), isPractice: false };
            }
            setPuzzles([{ type: 'sudoku', data: puz }]);
          } else if (t.gameType === 'shikaku') {
            const grid = parseGridSafe(t.customPuzzle);
            puz = grid ? { size: grid.length, grid } : generateShikaku(id, t.puzzleSize);
            setPuzzles([{ type: 'shikaku', data: puz }]);
          } else {
            navigate('/dashboard');
            return;
          }
        }
      }
      setLoading(false);
    };
    initPuzzles();
  }, [id, navigate, studentId, isPractice]);

  useEffect(() => {
    let timer;
    if (puzzles.length > 0 && !completed && !loading && !timerPaused) {
      timer = setInterval(() => {
        setTimeElapsed(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [completed, puzzles.length, loading, timerPaused]);

  const handleSolve = async (puzzleScore) => {
    if (solvedIndicesRef.current.has(currentIdx)) return;
    solvedIndicesRef.current.add(currentIdx);

    const currentScore = puzzleScore || { points: 100, accuracy: 100, isComplete: true };
    const updatedScores = [...puzzleScores, currentScore];
    setPuzzleScores(updatedScores);

    if (currentIdx < puzzles.length - 1) {
      setCurrentIdx(prev => prev + 1);
    } else {
      if (isSubmitting.current) return;
      isSubmitting.current = true;
      if (studentId) {
        try {
          localStorage.removeItem(`started_${id}_${studentId}`);
        } catch (_e) {}
      }

      setCompleted(true);
      const avgPoints = Math.round(updatedScores.reduce((sum, p) => sum + (p.points ?? 100), 0) / puzzles.length);
      const avgAccuracy = Math.round(updatedScores.reduce((sum, p) => sum + (p.accuracy ?? 100), 0) / puzzles.length);
      const score = (avgPoints * 100000) - timeElapsed;
      const displayScore = avgPoints;

      setFinalStats({ points: avgPoints, accuracy: avgAccuracy, time: timeElapsed });

      let savedSuccessfully = true;
      if (studentId) {
        try {
          const saved = await dbService.saveResult(id, {
            studentId,
            score,
            displayScore,
            accuracy: avgAccuracy,
            timeElapsed,
            progress: Math.min(100, Math.round((updatedScores.length / Math.max(puzzles.length, 1)) * 100)),
            puzzleDetails: updatedScores,
            wpm: 0
          });
          if (saved && typeof saved === 'object') {
            setFinalStats({
              points: saved.displayScore !== undefined ? saved.displayScore : avgPoints,
              accuracy: saved.accuracy !== undefined ? saved.accuracy : avgAccuracy,
              time: saved.timeElapsed !== undefined ? saved.timeElapsed : timeElapsed
            });
          }
        } catch (err) {
          savedSuccessfully = false;
          console.error('Failed to save puzzle result:', err);
          setSaveError(err?.message || 'Failed to record submission on the server.');
        }
      }

      if (!isPractice && savedSuccessfully) {
        setTimeout(() => navigate(`/leaderboard/${id}`), 2500);
      }
    }
  };

  const handleSurrender = async () => {
    if (isPractice) {
      navigate('/dashboard');
      return;
    }
    if (!isSubmitting.current && studentId) {
      isSubmitting.current = true;
      try {
        localStorage.removeItem(`started_${id}_${studentId}`);
      } catch (_e) {}

      const solvedCount = puzzleScores.length;
      const totalPuzzles = puzzles.length || 1;
      const earnedPoints = solvedCount > 0
        ? Math.round(puzzleScores.reduce((sum, p) => sum + (p.points ?? 100), 0) / totalPuzzles)
        : 0;
      const earnedAccuracy = solvedCount > 0
        ? Math.round(puzzleScores.reduce((sum, p) => sum + (p.accuracy ?? 100), 0) / totalPuzzles)
        : 0;
      const earnedScore = earnedPoints > 0 ? Math.max(1, (earnedPoints * 100000) - timeElapsed) : 0;

      try {
        await dbService.saveResult(id, {
          studentId,
          score: earnedScore,
          displayScore: earnedPoints,
          accuracy: earnedAccuracy,
          timeElapsed,
          progress: Math.round((solvedCount / totalPuzzles) * 100),
          puzzleDetails: puzzleScores,
          abandoned: solvedCount === 0,
          wpm: 0
        });
      } catch (_e) {}
    }
    navigate(`/leaderboard/${id}`);
  };

  useAntiCheat(() => {
    if (!completed && !isSubmitting.current) {
      isSubmitting.current = true;
      try {
        localStorage.removeItem(`started_${id}_${studentId}`);
      } catch (_e) {}

      setCompleted(true);
      const earnedPoints = puzzleScores.length > 0
        ? Math.round(puzzleScores.reduce((sum, p) => sum + (p.points ?? 100), 0) / (puzzles.length || 1))
        : 0;
      const earnedScore = earnedPoints > 0 ? Math.max(1, (earnedPoints * 100000) - timeElapsed) : 0;

      dbService.saveResult(id, {
        studentId,
        score: earnedScore,
        displayScore: earnedPoints,
        accuracy: earnedPoints,
        timeElapsed,
        progress: Math.round((currentIdx / (puzzles.length || 1)) * 100),
        puzzleDetails: puzzleScores,
        abandoned: earnedPoints === 0,
        wpm: 0
      }).then(() => {
        navigate(`/leaderboard/${id}`);
      }).catch(err => {
        console.error('Failed to save puzzle anti-cheat result:', err);
        navigate(`/leaderboard/${id}`);
      });
    }
  }, isPractice);

  if (loading) {
    return (
      <div className="container" style={{ maxWidth: '720px', padding: '3rem 1rem' }}>
        <SkeletonCardGrid count={1} minWidth="280px" />
      </div>
    );
  }

  if (completed) {
    return (
      <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <Card style={{ textAlign: 'center', padding: '2.75rem 1.75rem', maxWidth: '500px', width: '100%' }}>
          <Trophy size={60} color="var(--primary-text)" style={{ margin: '0 auto 1rem' }} />
          <h2 style={{ fontSize: '1.85rem', marginBottom: '0.4rem', fontFamily: 'var(--font-display)' }}>
            {isPractice ? 'Practice Complete!' : 'Tournament Complete!'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
            {saveError ? 'Score could not be recorded automatically.' : (isPractice ? 'Well solved!' : 'Submission recorded.')}
          </p>
          {saveError && (
            <div role="alert" style={{ padding: '0.85rem 1rem', marginBottom: '1.25rem', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.12)', border: '1px solid rgba(244, 63, 94, 0.35)', color: 'var(--danger)', fontSize: '0.9rem' }}>
              {saveError}
            </div>
          )}
          <div style={{ background: 'var(--surface-2)', padding: '1.35rem', borderRadius: '12px', marginBottom: '1.5rem', border: '1px solid var(--border)' }}>
            <div className="font-mono-numbers" style={{ fontSize: '2.4rem', fontWeight: 'bold', color: 'var(--primary-text)', marginBottom: '0.25rem' }}>
              {finalStats?.points ?? 100} <span style={{ fontSize: '1.1rem', color: 'var(--text-secondary)' }}>/ 100 pts</span>
            </div>
            <div style={{ color: 'var(--success)', fontWeight: '600', fontSize: '1.05rem', marginBottom: '0.4rem' }}>
              {finalStats?.accuracy ?? 100}% Accuracy
            </div>
            <div className="font-mono-numbers" style={{ color: 'var(--text-tertiary)', fontSize: '0.92rem' }}>
              Time Taken: <strong>{timeElapsed}s</strong>
            </div>
          </div>
          {isPractice ? (
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Button onClick={() => window.location.reload()}>
                <RotateCcw size={16} /> Play Again
              </Button>
              <Button variant="secondary" onClick={() => navigate(`/leaderboard/${id}`)}>
                <Award size={16} /> Standings
              </Button>
              <Button variant="secondary" onClick={() => navigate('/dashboard')}>
                <Home size={16} /> Dashboard
              </Button>
            </div>
          ) : (
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem' }}>Redirecting to leaderboard...</p>
          )}
        </Card>
      </div>
    );
  }

  const currentPuzzle = puzzles[currentIdx];
  if (!currentPuzzle) {
    return (
      <div className="container" style={{ maxWidth: '820px', padding: '3rem 1rem' }}>
        <SkeletonCardGrid count={1} minWidth="280px" />
      </div>
    );
  }

  const typeName = currentPuzzle.type === 'nonogram' ? 'Nonogram' : currentPuzzle.type === 'sudoku' ? 'Sudoku' : 'Shikaku';
  const title = puzzles.length > 1 ? `Puzzle ${currentIdx + 1} of ${puzzles.length} - ${typeName}` : typeName;

  return (
    <Suspense fallback={<div className="container" style={{ maxWidth: '820px', padding: '3rem 1rem' }}><SkeletonCardGrid count={1} minWidth="280px" /></div>}>
      {currentPuzzle.type === 'nonogram' ? (
        <NonogramBoard key={`nonogram-${currentIdx}`} puzzle={currentPuzzle.data} onSolve={handleSolve} timeElapsed={timeElapsed} onSurrender={handleSurrender} title={title} />
      ) : currentPuzzle.type === 'sudoku' ? (
        <SudokuBoard key={`sudoku-${currentIdx}`} puzzle={currentPuzzle.data} onSolve={handleSolve} timeElapsed={timeElapsed} onSurrender={handleSurrender} onPauseChange={setTimerPaused} title={title} />
      ) : (
        <ShikakuBoard key={`shikaku-${currentIdx}`} puzzle={currentPuzzle.data} onSolve={handleSolve} timeElapsed={timeElapsed} onSurrender={handleSurrender} title={title} />
      )}
    </Suspense>
  );
};

export default MultiPuzzleArena;
