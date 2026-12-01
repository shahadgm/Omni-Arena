import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { ConfirmModal } from '../components/ui/Modal';
import { SkeletonRows } from '../components/ui/Skeleton';
import { dbService, authService } from '../services/db';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { Sparkles, Clock } from 'lucide-react';

const CrosswordArena = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tournament, setTournament] = useState(null);
  
  const [grid, setGrid] = useState([]);
  const [clues, setClues] = useState({ across: [], down: [] });
  const [numbersMap, setNumbersMap] = useState({});
  const [userInputs, setUserInputs] = useState({}); // 'row,col' -> char
  
  const [activeWord, setActiveWord] = useState(null); // { orientation: 'across'|'down', position: 1 }
  const [activeCell, setActiveCell] = useState(null); // { r, c }
  
  const [startTime, setStartTime] = useState(Date.now());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [finalTime, setFinalTime] = useState(0);
  const [finalScoreWords, setFinalScoreWords] = useState(0);
  const [cellSize, setCellSize] = useState(36);
  const [pendingSubmitModal, setPendingSubmitModal] = useState(null);
  const [saveError, setSaveError] = useState('');

  const inputRefs = useRef({});
  const isSubmitting = useRef(false);

  const handleZoomIn = () => setCellSize(prev => Math.min(prev + 4, 52));
  const handleZoomOut = () => setCellSize(prev => Math.max(prev - 4, 22));
  const handleZoomReset = () => {
    if (!grid || grid.length === 0 || !grid[0]) return setCellSize(36);
    const cols = grid[0].length;
    if (cols > 24) setCellSize(28);
    else if (cols > 18) setCellSize(32);
    else if (cols > 12) setCellSize(36);
    else setCellSize(40);
  };

  useEffect(() => {
    const init = async () => {
      const studentId = localStorage.getItem('studentId');
      if (!studentId && !authService.isAdmin() && !id.startsWith('practice-')) {
        navigate('/');
        return;
      }
      
      let t;
      if (id.startsWith('practice-')) {
        t = {
          id: 'practice-crossword',
          name: 'Practice Crossword',
          crosswordLayout: {
            table: [
              ["a", "p", "p", "l", "e"],
              ["-", "l", "-", "-", "a"],
              ["-", "u", "-", "-", "r"],
              ["-", "m", "a", "p", "s"]
            ],
            result: [
              { answer: "apple", clue: "Crisp red or green orchard fruit", startx: 1, starty: 1, orientation: "across", position: 1 },
              { answer: "plum", clue: "Sweet purple stone fruit", startx: 2, starty: 1, orientation: "down", position: 2 },
              { answer: "ears", clue: "Organs used for hearing", startx: 5, starty: 1, orientation: "down", position: 3 },
              { answer: "maps", clue: "Charts showing countries and landmarks", startx: 2, starty: 4, orientation: "across", position: 4 }
            ],
            rows: 4,
            cols: 5
          }
        };
      } else {
        t = await dbService.getTournament(id);
      }
      
      if (!t || !t.crosswordLayout) {
        navigate('/dashboard');
        return;
      }
      
      setTournament(t);
      const layout = t.crosswordLayout;
      setGrid(layout.table);

      const cols = layout.cols || (layout.table[0] ? layout.table[0].length : 15);
      if (cols > 24) setCellSize(28);
      else if (cols > 18) setCellSize(32);
      else if (cols > 12) setCellSize(36);
      else setCellSize(40);
      
      const nums = {};
      const ac = [];
      const dw = [];
      
      layout.result.forEach(r => {
        const row = r.starty - 1;
        const col = r.startx - 1;
        nums[`${row},${col}`] = r.position;
        if (r.orientation === 'across') ac.push(r);
        else dw.push(r);
      });
      
      ac.sort((a,b) => a.position - b.position);
      dw.sort((a,b) => a.position - b.position);
      
      setNumbersMap(nums);
      setClues({ across: ac, down: dw });
      const now = Date.now();
      setStartTime(now);
      setElapsedSeconds(0);
      
      if (ac.length > 0) setActiveWord({ orientation: 'across', position: ac[0].position });
      else if (dw.length > 0) setActiveWord({ orientation: 'down', position: dw[0].position });
    };
    init();
  }, [id, navigate]);

  useEffect(() => {
    if (!tournament || isFinished || grid.length === 0) return undefined;
    const interval = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [tournament, isFinished, grid.length, startTime]);

  useEffect(() => {
    if (activeWord) {
      const wordObj = clues[activeWord.orientation].find(c => c.position === activeWord.position);
      if (wordObj && !activeCell) {
        setActiveCell({ r: wordObj.starty - 1, c: wordObj.startx - 1 });
      }
    }
  }, [activeWord]);

  const handleCellClick = (r, c) => {
    if (grid[r][c] === '-') return;
    
    // Find words that intersect this cell
    const intersectingWords = [];
    
    clues.across.forEach(w => {
      if (r === w.starty - 1 && c >= w.startx - 1 && c < w.startx - 1 + w.answer.length) intersectingWords.push({ ...w, orientation: 'across' });
    });
    
    clues.down.forEach(w => {
      if (c === w.startx - 1 && r >= w.starty - 1 && r < w.starty - 1 + w.answer.length) intersectingWords.push({ ...w, orientation: 'down' });
    });
    
    if (intersectingWords.length === 0) return;
    
    if (intersectingWords.length === 1) {
      setActiveWord({ orientation: intersectingWords[0].orientation, position: intersectingWords[0].position });
    } else {
      // Toggle orientation if already active in one
      if (activeWord && intersectingWords.some(w => w.orientation === activeWord.orientation && w.position === activeWord.position)) {
        const other = intersectingWords.find(w => !(w.orientation === activeWord.orientation && w.position === activeWord.position));
        setActiveWord({ orientation: other.orientation, position: other.position });
      } else {
        setActiveWord({ orientation: intersectingWords[0].orientation, position: intersectingWords[0].position });
      }
    }
    setActiveCell({ r, c });
    
    // Focus the input and scroll into view
    setTimeout(() => {
      if (inputRefs.current[`${r},${c}`]) {
        inputRefs.current[`${r},${c}`].focus();
        inputRefs.current[`${r},${c}`].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }, 10);
  };

  const handleClueClick = (orientation, position) => {
    const wordObj = clues[orientation].find(c => c.position === position);
    setActiveWord({ orientation, position });
    const targetR = wordObj.starty - 1;
    const targetC = wordObj.startx - 1;
    setActiveCell({ r: targetR, c: targetC });
    setTimeout(() => {
      if (inputRefs.current[`${targetR},${targetC}`]) {
        inputRefs.current[`${targetR},${targetC}`].focus();
        inputRefs.current[`${targetR},${targetC}`].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }, 10);
  };

  const findWordAtCell = (r, c, orientation) => {
    return clues[orientation].find(w => {
      if (orientation === 'across') {
        return r === w.starty - 1 && c >= w.startx - 1 && c < w.startx - 1 + w.answer.length;
      }
      return c === w.startx - 1 && r >= w.starty - 1 && r < w.starty - 1 + w.answer.length;
    });
  };

  const advanceCell = (r, c, offset = 1, overrideOrientation = null) => {
    const orientation = overrideOrientation || activeWord?.orientation;
    if (!orientation) return;
    const isAcross = orientation === 'across';
    const nextR = isAcross ? r : r + offset;
    const nextC = isAcross ? c + offset : c;
    
    if (nextR >= 0 && nextR < grid.length && nextC >= 0 && nextC < grid[0].length && grid[nextR][nextC] !== '-') {
      setActiveCell({ r: nextR, c: nextC });
      const matchingWord = findWordAtCell(nextR, nextC, orientation);
      if (matchingWord) {
        setActiveWord({ orientation, position: matchingWord.position });
      }
      setTimeout(() => {
        if (inputRefs.current[`${nextR},${nextC}`]) {
          inputRefs.current[`${nextR},${nextC}`].focus();
          inputRefs.current[`${nextR},${nextC}`].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      }, 10);
    }
  };

  const handleKeyDown = (e, r, c) => {
    if (e.key === 'Backspace') {
      if (!userInputs[`${r},${c}`]) {
        e.preventDefault();
        advanceCell(r, c, -1);
      } else {
        setUserInputs(prev => ({ ...prev, [`${r},${c}`]: '' }));
      }
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const w = findWordAtCell(r, c, 'across');
      if (w) setActiveWord({ orientation: 'across', position: w.position });
      advanceCell(r, c, 1, 'across');
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const w = findWordAtCell(r, c, 'across');
      if (w) setActiveWord({ orientation: 'across', position: w.position });
      advanceCell(r, c, -1, 'across');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const w = findWordAtCell(r, c, 'down');
      if (w) setActiveWord({ orientation: 'down', position: w.position });
      advanceCell(r, c, 1, 'down');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const w = findWordAtCell(r, c, 'down');
      if (w) setActiveWord({ orientation: 'down', position: w.position });
      advanceCell(r, c, -1, 'down');
    }
  };

  const handleChange = (e, r, c) => {
    const raw = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
    const val = raw.slice(-1);
    setUserInputs(prev => ({ ...prev, [`${r},${c}`]: val }));
    if (val) {
      advanceCell(r, c, 1);
    }
  };

  const isCellActive = (r, c) => {
    if (!activeWord) return false;
    const wordObj = clues[activeWord.orientation].find(w => w.position === activeWord.position);
    if (!wordObj) return false;
    
    if (activeWord.orientation === 'across') {
      return r === wordObj.starty - 1 && c >= wordObj.startx - 1 && c < wordObj.startx - 1 + wordObj.answer.length;
    } else {
      return c === wordObj.startx - 1 && r >= wordObj.starty - 1 && r < wordObj.starty - 1 + wordObj.answer.length;
    }
  };

  const handleSubmit = async (force = false) => {
    if (!tournament) return;
    
    let filled = 0;
    let total = 0;
    let correctLetters = 0;
    let hasClientKey = false;
    
    for (let r = 0; r < grid.length; r++) {
      for (let c = 0; c < grid[r].length; c++) {
        if (grid[r][c] !== '-') {
          total++;
          const expected = grid[r][c].toUpperCase();
          const actual = userInputs[`${r},${c}`];
          if (actual) filled++;
          if (expected !== '#') {
            hasClientKey = true;
            if (actual === expected) {
              correctLetters++;
            }
          }
        }
      }
    }
    
    // Check correct words locally when client key is present (practice mode)
    let correctWords = 0;
    const allWords = [...clues.across, ...clues.down];
    if (hasClientKey) {
      allWords.forEach(wordObj => {
        const { answer, startx, starty, orientation } = wordObj;
        if (!answer) return;
        let isWordCorrect = true;
        for (let i = 0; i < answer.length; i++) {
          const r = orientation === 'across' ? starty - 1 : starty - 1 + i;
          const c = orientation === 'across' ? startx - 1 + i : startx - 1;
          if (userInputs[`${r},${c}`] !== answer[i].toUpperCase()) {
            isWordCorrect = false;
            break;
          }
        }
        if (isWordCorrect) {
          correctWords++;
        }
      });
    }

    if (isSubmitting.current) return;

    if (!force && (filled < total || (hasClientKey && correctLetters < total))) {
      setPendingSubmitModal({
        message: `You have filled ${filled} out of ${total} letters.${(hasClientKey && correctLetters < total) ? ' Some answers might be incomplete or incorrect.' : ''} Are you sure you want to submit?`
      });
      return;
    }
    
    isSubmitting.current = true;
    const timeElapsed = Math.floor((Date.now() - startTime) / 1000);
    setFinalTime(timeElapsed);
    setFinalScoreWords(correctWords);
    setIsFinished(true);
    
    const studentId = localStorage.getItem('studentId');
    if (studentId) {
      try {
        localStorage.removeItem(`started_${id}_${studentId}`);
      } catch (e) {}
    }

    if (studentId && !id.startsWith('practice-')) {
      try {
        const saved = await dbService.saveResult(id, {
          studentId,
          timeElapsed,
          userInputs,
          timestamp: new Date().toISOString()
        });
        if (saved && typeof saved.displayScore === 'number') {
          setFinalScoreWords(saved.displayScore);
        }
      } catch (err) {
        console.error('Failed to save crossword result:', err);
        setSaveError(err?.message || 'Unable to save your crossword submission. Please check your connection or contact an organizer.');
      }
    }
  };

  useAntiCheat(() => {
    if (!isFinished && !isSubmitting.current) handleSubmit(true); // Call with force = true
  }, id.startsWith('practice-'));

  if (!tournament || grid.length === 0) {
    return (
      <div className="container" style={{ maxWidth: '820px', padding: '3rem 1rem' }}>
        <Card padding="0"><SkeletonRows count={4} /></Card>
      </div>
    );
  }

  const activeClueObj = activeWord ? clues[activeWord.orientation]?.find(w => w.position === activeWord.position) : null;
  const isPracticeMode = id.startsWith('practice-');
  const formatElapsed = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div 
      className="container" 
      style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 100px)', paddingBottom: '4rem', userSelect: 'none', maxWidth: '1600px' }}
      onCopy={e => e.preventDefault()}
      onCut={e => e.preventDefault()}
      onPaste={e => e.preventDefault()}
      onContextMenu={e => e.preventDefault()}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <h1 style={{ fontSize: '1.65rem', margin: 0, fontFamily: 'var(--font-display)' }}>{tournament.name}</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {!isFinished && (
            <div className="font-mono-numbers" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', backgroundColor: 'var(--surface-2)', padding: '0.4rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border)', fontWeight: '700', fontSize: '0.9rem' }}>
              <Clock size={15} color="var(--primary-text)" /> {formatElapsed(elapsedSeconds)}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', backgroundColor: 'var(--surface-2)', padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Zoom:</span>
            <Button onClick={handleZoomOut} variant="secondary" style={{ padding: '0.2rem 0.55rem', fontSize: '1rem', minWidth: '30px' }} title="Zoom Out" aria-label="Zoom out grid">−</Button>
            <span className="font-mono-numbers" style={{ fontSize: '0.82rem', minWidth: '38px', textAlign: 'center', fontWeight: '700' }}>{cellSize}px</span>
            <Button onClick={handleZoomIn} variant="secondary" style={{ padding: '0.2rem 0.55rem', fontSize: '1rem', minWidth: '30px' }} title="Zoom In" aria-label="Zoom in grid">+</Button>
            <Button onClick={handleZoomReset} variant="secondary" style={{ padding: '0.2rem 0.55rem', fontSize: '0.78rem' }} title="Fit to Grid">Fit</Button>
          </div>
        </div>
      </div>

      {isFinished ? (
        <Card style={{ padding: '2.5rem 1.5rem', textAlign: 'center', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', maxWidth: '560px', margin: '1rem auto', width: '100%' }}>
          <h2 style={{ fontSize: '2rem', color: 'var(--success)', marginBottom: '0.75rem', fontFamily: 'var(--font-display)' }}>Puzzle Finished!</h2>
          <p style={{ fontSize: '1.1rem', marginBottom: '1.75rem', color: 'var(--text-secondary)' }}>
            You solved <strong style={{ color: 'var(--text-primary)' }}>{finalScoreWords} of {clues.across.length + clues.down.length} words</strong> in <strong style={{ color: 'var(--text-primary)' }}>{finalTime}s</strong>.
          </p>
          {saveError && (
            <div role="alert" style={{ padding: '0.85rem 1rem', marginBottom: '1.25rem', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.12)', border: '1px solid rgba(244, 63, 94, 0.35)', color: 'var(--danger)', fontSize: '0.9rem' }}>
              {saveError}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Button onClick={() => navigate('/dashboard')} variant="secondary">Back to Dashboard</Button>
            {isPracticeMode ? (
              <Button onClick={() => window.location.reload()}>Play Again</Button>
            ) : (
              <Button onClick={() => navigate(`/leaderboard/${id}`)}>View Leaderboard</Button>
            )}
          </div>
        </Card>
      ) : (
        <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <Card style={{ flex: '2 1 560px', padding: '1.15rem', minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {activeClueObj && (
              <div
                aria-live="polite"
                style={{
                  padding: '0.65rem 0.9rem',
                  borderRadius: '8px',
                  background: 'var(--primary-glow)',
                  border: '1px solid var(--border-focus)',
                  fontSize: '0.88rem',
                  color: 'var(--text-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}
              >
                <span style={{ fontWeight: '800', color: 'var(--primary-text)', textTransform: 'uppercase', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                  {activeClueObj.position} {activeWord.orientation}:
                </span>
                <span>{activeClueObj.clue}</span>
              </div>
            )}
            <div 
              style={{ 
                width: '100%', 
                maxHeight: '68vh', 
                overflow: 'auto', 
                backgroundColor: 'var(--surface-2)', 
                borderRadius: '8px', 
                padding: '1rem',
                border: '1px solid var(--border)',
                display: 'flex'
              }}
            >
              <div style={{ 
                margin: 'auto',
                display: 'grid', 
                gridTemplateColumns: `repeat(${grid[0].length}, ${cellSize}px)`, 
                gridTemplateRows: `repeat(${grid.length}, ${cellSize}px)`,
                gap: '0',
                border: '2px solid var(--glass-border)',
                backgroundColor: 'var(--text-primary)',
                boxShadow: '0 4px 20px rgba(0,0,0,0.25)'
              }}>
                {grid.map((row, r) => (
                  Array.from(row).map((cell, c) => {
                    if (cell === '-') {
                      return <div key={`${r},${c}`} style={{ backgroundColor: 'var(--bg-tertiary)', width: `${cellSize}px`, height: `${cellSize}px` }} />;
                    }
                    
                    const active = isCellActive(r, c);
                    const selected = activeCell?.r === r && activeCell?.c === c;
                    const num = numbersMap[`${r},${c}`];
                    
                    return (
                      <div 
                        key={`${r},${c}`} 
                        style={{ 
                          width: `${cellSize}px`, 
                          height: `${cellSize}px`, 
                          backgroundColor: selected ? '#ffeb3b' : active ? '#a5d6a7' : '#fff',
                          border: '1px solid #333',
                          position: 'relative',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer'
                        }}
                        onClick={() => handleCellClick(r, c)}
                      >
                        {num && (
                          <span 
                            style={{ 
                              position: 'absolute', 
                              top: '1px', 
                              left: '2px', 
                              fontSize: `${Math.max(8, Math.round(cellSize * 0.25))}px`, 
                              lineHeight: 1, 
                              color: '#000', 
                              fontWeight: 'bold',
                              pointerEvents: 'none'
                            }}
                          >
                            {num}
                          </span>
                        )}
                        <input
                          ref={el => inputRefs.current[`${r},${c}`] = el}
                          aria-label={`Row ${r + 1}, Column ${c + 1}${num ? `, Clue ${num}` : ''}`}
                          value={userInputs[`${r},${c}`] || ''}
                          onChange={(e) => handleChange(e, r, c)}
                          onKeyDown={(e) => handleKeyDown(e, r, c)}
                          onFocus={() => {
                            if (!active) handleCellClick(r, c);
                          }}
                          style={{
                            width: '100%',
                            height: '100%',
                            background: 'transparent',
                            border: 'none',
                            textAlign: 'center',
                            fontSize: `${Math.max(16, Math.round(cellSize * 0.48))}px`,
                            fontWeight: 'bold',
                            color: '#000',
                            textTransform: 'uppercase',
                            outline: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            caretColor: 'transparent'
                          }}
                        />
                      </div>
                    );
                  })
                ))}
              </div>
            </div>
            <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-tertiary)', textAlign: 'center' }}>
              Tip: Click clues or cells to navigate. Arrow keys move cursor. Use Zoom buttons or scrollbars if board extends.
            </div>
          </Card>
          
          <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: '280px' }}>
            <Card style={{ padding: '1.25rem', maxHeight: '36vh', overflowY: 'auto' }}>
              <h2 style={{ fontSize: '1.15rem', marginBottom: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>Across</h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {clues.across.map(c => {
                  const isActive = activeWord?.orientation === 'across' && activeWord?.position === c.position;
                  return (
                    <li key={c.position}>
                      <button
                        type="button"
                        onClick={() => handleClueClick('across', c.position)}
                        style={{ 
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.5rem', 
                          backgroundColor: isActive ? 'rgba(16, 185, 129, 0.16)' : 'transparent',
                          border: isActive ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid transparent',
                          borderRadius: '6px',
                          color: 'var(--text-primary)',
                          cursor: 'pointer',
                          display: 'flex',
                          gap: '0.5rem',
                          fontSize: '0.9rem'
                        }}
                      >
                        <strong style={{ minWidth: '24px' }}>{c.position}.</strong>
                        <span>{c.clue}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
            
            <Card style={{ padding: '1.25rem', maxHeight: '36vh', overflowY: 'auto' }}>
              <h2 style={{ fontSize: '1.15rem', marginBottom: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>Down</h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {clues.down.map(c => {
                  const isActive = activeWord?.orientation === 'down' && activeWord?.position === c.position;
                  return (
                    <li key={c.position}>
                      <button
                        type="button"
                        onClick={() => handleClueClick('down', c.position)}
                        style={{ 
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.5rem', 
                          backgroundColor: isActive ? 'rgba(16, 185, 129, 0.16)' : 'transparent',
                          border: isActive ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid transparent',
                          borderRadius: '6px',
                          color: 'var(--text-primary)',
                          cursor: 'pointer',
                          display: 'flex',
                          gap: '0.5rem',
                          fontSize: '0.9rem'
                        }}
                      >
                        <strong style={{ minWidth: '24px' }}>{c.position}.</strong>
                        <span>{c.clue}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
            
            <Button onClick={() => handleSubmit(false)} style={{ width: '100%', padding: '1rem', fontSize: '1.05rem' }}>
              Submit Puzzle
            </Button>
          </div>
        </div>
      )}

      {/* Themed In-Built Submission Confirmation Dialog */}
      <ConfirmModal
        isOpen={!!pendingSubmitModal}
        onClose={() => setPendingSubmitModal(null)}
        onConfirm={() => {
          setPendingSubmitModal(null);
          handleSubmit(true);
        }}
        title="Submit Incomplete Crossword?"
        message={pendingSubmitModal?.message}
        confirmText="Confirm & Submit"
        cancelText="Keep Solving"
        variant="warning"
        icon={<Sparkles size={26} />}
      />
    </div>
  );
};

export default CrosswordArena;
