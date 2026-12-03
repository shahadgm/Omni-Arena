import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Button from '../ui/Button';
import { Modal, ConfirmModal } from '../ui/Modal';
import { ArrowLeft, RotateCcw, Flag, Sparkles, Square, X } from 'lucide-react';

const getClues = (line) => {
  const clues = [];
  let count = 0;
  for (const val of line) {
    if (val) {
      count++;
    } else if (count > 0) {
      clues.push(count);
      count = 0;
    }
  }
  if (count > 0) clues.push(count);
  if (clues.length === 0) clues.push(0);
  return clues;
};

const NonogramBoard = ({ puzzle, onSolve, timeElapsed, onSurrender }) => {
  const [userGrid, setUserGrid] = useState(null);
  const [inputMode, setInputMode] = useState('fill'); // 'fill' (1) | 'mark' (2)

  useEffect(() => {
    if (puzzle) {
      setUserGrid(Array(puzzle.size).fill(null).map(() => Array(puzzle.size).fill(0)));
    }
  }, [puzzle]);

  const handleCellClick = (r, c, e) => {
    e.preventDefault();
    setUserGrid(prev => {
      const next = prev.map(row => [...row]);
      if (e.type === 'contextmenu' || inputMode === 'mark') {
        next[r][c] = next[r][c] === 2 ? 0 : 2;
      } else {
        next[r][c] = next[r][c] === 1 ? 0 : 1;
      }
      return next;
    });
  };

  const [confirmModal, setConfirmModal] = useState(false);
  const [resetModal, setResetModal] = useState(false);
  const [surrenderModal, setSurrenderModal] = useState(false);
  const hasSubmittedRef = useRef(false);

  const calculateScore = useCallback(() => {
    if (!puzzle || !userGrid) return { isComplete: false, points: 0, accuracy: 0, satisfiedClues: 0, totalClueLines: 0 };

    let satisfiedRows = 0;
    let satisfiedCols = 0;

    for (let r = 0; r < puzzle.size; r++) {
      if (!userGrid[r] || !Array.isArray(userGrid[r])) continue;
      const userRow = userGrid[r].map(cell => cell === 1);
      const userClues = getClues(userRow);
      if (puzzle.rowClues && puzzle.rowClues[r] && JSON.stringify(userClues) === JSON.stringify(puzzle.rowClues[r])) {
        satisfiedRows++;
      }
    }

    for (let c = 0; c < puzzle.size; c++) {
      const userCol = [];
      for (let r = 0; r < puzzle.size; r++) {
        if (userGrid[r]) userCol.push(userGrid[r][c] === 1);
      }
      const userClues = getClues(userCol);
      if (puzzle.colClues && puzzle.colClues[c] && JSON.stringify(userClues) === JSON.stringify(puzzle.colClues[c])) {
        satisfiedCols++;
      }
    }

    const totalClueLines = puzzle.size * 2;
    const satisfiedClues = satisfiedRows + satisfiedCols;
    const isComplete = satisfiedClues === totalClueLines;

    let correctFilled = 0;
    let wrongFilled = 0;
    let totalTargetFilled = 0;

    if (puzzle.grid) {
      for (let r = 0; r < puzzle.size; r++) {
        for (let c = 0; c < puzzle.size; c++) {
          const isTarget = !!(puzzle.grid[r] && puzzle.grid[r][c]);
          const isMarked = !!(userGrid[r] && userGrid[r][c] === 1);
          if (isTarget) totalTargetFilled++;
          if (isMarked && isTarget) correctFilled++;
          if (isMarked && !isTarget) wrongFilled++;
        }
      }
    }

    let accuracy = 0;
    if (isComplete) {
      accuracy = 100;
    } else if (totalTargetFilled > 0) {
      const netCells = Math.max(0, correctFilled - (wrongFilled * 0.5));
      const cellPct = (netCells / totalTargetFilled) * 100;
      const cluePct = (satisfiedClues / totalClueLines) * 100;
      accuracy = Math.round((cellPct * 0.7) + (cluePct * 0.3));
      accuracy = Math.min(99, Math.max(0, accuracy));
    } else {
      accuracy = Math.round((satisfiedClues / totalClueLines) * 100);
    }

    return {
      isComplete,
      accuracy,
      points: accuracy,
      satisfiedClues,
      totalClueLines
    };
  }, [puzzle, userGrid]);

  const currentScore = useMemo(() => calculateScore(), [calculateScore]);

  useEffect(() => {
    if (!puzzle || !userGrid || hasSubmittedRef.current) return;
    if (currentScore.isComplete) {
      hasSubmittedRef.current = true;
      onSolve(currentScore);
    }
  }, [currentScore, puzzle, userGrid, onSolve]);

  const handleSubmitClick = () => {
    if (hasSubmittedRef.current) return;
    if (currentScore.isComplete) {
      hasSubmittedRef.current = true;
      onSolve(currentScore);
    } else {
      setConfirmModal(true);
    }
  };

  const handleConfirmSubmit = () => {
    if (hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    setConfirmModal(false);
    onSolve(currentScore);
  };

  if (!puzzle || !userGrid) return <div className="page-wrapper">Loading Nonogram...</div>;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const maxBoardH = vh >= 720 ? vh - 170 : vh - 135;
  const maxBoardW = vw <= 940 ? vw - 110 : Math.min(540, vw - 440);
  const cellPx = Math.max(18, Math.min(44, Math.floor(Math.min(maxBoardH, maxBoardW) / (puzzle.size + 2))));
  const cellSize = `${cellPx}px`;
  const rowClueWidth = puzzle.size >= 10 ? '68px' : '54px';

  return (
    <div className="container" style={{ maxWidth: '1040px', padding: '0 0.75rem' }}>
      <div className="arena-viewport-grid">
        <div className="arena-stage-card" style={{ userSelect: 'none' }}>
          <div style={{ width: '100%', overflow: 'auto', display: 'flex', justifyContent: 'center', padding: '0.15rem' }}>
            <div style={{ display: 'inline-flex', flexDirection: 'column', margin: '0 auto' }}>
              <div style={{ display: 'flex', marginLeft: rowClueWidth }}>
                {puzzle.colClues.map((clueArr, c) => (
                  <div key={`col-${c}`} style={{
                    width: cellSize, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center',
                    paddingBottom: '0.3rem', flexShrink: 0
                  }}>
                    {clueArr.map((clue, idx) => (
                      <div key={idx} className="font-mono-numbers" style={{ fontSize: puzzle.size >= 15 ? '0.65rem' : '0.78rem', fontWeight: 'bold', color: 'var(--text-primary)' }}>{clue}</div>
                    ))}
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex' }}>
                <div style={{ display: 'flex', flexDirection: 'column', width: rowClueWidth, flexShrink: 0 }}>
                  {puzzle.rowClues.map((clueArr, r) => (
                    <div key={`row-${r}`} style={{
                      height: cellSize, display: 'flex', justifyContent: 'flex-end', alignItems: 'center',
                      paddingRight: '0.4rem', flexWrap: 'nowrap'
                    }}>
                      {clueArr.map((clue, idx) => (
                        <span key={idx} className="font-mono-numbers" style={{ fontSize: puzzle.size >= 15 ? '0.65rem' : '0.78rem', fontWeight: 'bold', marginLeft: '0.25rem', color: 'var(--text-primary)' }}>{clue}</span>
                      ))}
                    </div>
                  ))}
                </div>

                <div style={{ borderTop: '1.5px solid var(--border-focus)', borderLeft: '1.5px solid var(--border-focus)' }}>
                  {userGrid.map((row, r) => (
                    <div key={`gr-${r}`} style={{ display: 'flex' }}>
                      {row.map((val, c) => (
                        <button
                          type="button"
                          key={`gc-${c}`}
                          aria-label={`Row ${r + 1} Column ${c + 1}: ${val === 1 ? 'Filled' : val === 2 ? 'Marked empty' : 'Blank'}`}
                          onClick={(e) => handleCellClick(r, c, e)}
                          onContextMenu={(e) => handleCellClick(r, c, e)}
                          style={{
                            width: cellSize,
                            height: cellSize,
                            padding: 0,
                            border: 'none',
                            borderRight: '1px solid var(--border)',
                            borderBottom: '1px solid var(--border)',
                            background: val === 1 ? 'var(--primary-solid)' : 'var(--surface-2)',
                            display: 'flex',
                            justifyContent: 'center',
                            alignItems: 'center',
                            cursor: 'pointer',
                            flexShrink: 0
                          }}
                        >
                          {val === 2 && <span style={{ color: 'var(--text-secondary)', fontSize: puzzle.size >= 15 ? '0.8rem' : '1.05rem', fontWeight: 'bold' }}>×</span>}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <aside className="arena-sidebar">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <Button type="button" variant="ghost" size="sm" aria-label="Surrender" onClick={() => setSurrenderModal(true)} style={{ padding: '0.3rem 0.45rem' }}>
              <ArrowLeft size={15} />
            </Button>
            <span className="font-mono-numbers" style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--primary-text)', padding: '0.22rem 0.55rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              {String(Math.floor(timeElapsed / 60)).padStart(2, '0')}:{String(timeElapsed % 60).padStart(2, '0')}
            </span>
          </div>

          <div role="group" aria-label="Cell input mode" style={{ display: 'flex', gap: '0.35rem', background: 'var(--surface-2)', padding: '0.25rem', borderRadius: '9px', border: '1px solid var(--border)' }}>
            <button
              type="button"
              aria-pressed={inputMode === 'fill'}
              onClick={() => setInputMode('fill')}
              style={{
                flex: 1,
                padding: '0.45rem 0.6rem',
                borderRadius: '7px',
                border: 'none',
                background: inputMode === 'fill' ? 'var(--primary-solid)' : 'transparent',
                color: inputMode === 'fill' ? '#fff' : 'var(--text-secondary)',
                fontWeight: '700',
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem'
              }}
            >
              <Square size={13} fill={inputMode === 'fill' ? '#fff' : 'none'} /> Fill
            </button>
            <button
              type="button"
              aria-pressed={inputMode === 'mark'}
              onClick={() => setInputMode('mark')}
              style={{
                flex: 1,
                padding: '0.45rem 0.6rem',
                borderRadius: '7px',
                border: 'none',
                background: inputMode === 'mark' ? 'var(--primary-solid)' : 'transparent',
                color: inputMode === 'mark' ? '#fff' : 'var(--text-secondary)',
                fontWeight: '700',
                fontSize: '0.8rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.35rem'
              }}
            >
              <X size={14} /> Mark ×
            </button>
          </div>

          <div style={{ marginTop: 'auto', display: 'flex', gap: '0.45rem' }}>
            <Button type="button" variant="secondary" size="sm" onClick={() => setResetModal(true)} style={{ flex: 1 }}>
              Clear
            </Button>
            <Button type="button" size="sm" onClick={handleSubmitClick} style={{ flex: 1.4, fontWeight: '700' }}>
              Submit
            </Button>
          </div>
        </aside>
      </div>

      <ConfirmModal
        isOpen={resetModal}
        onClose={() => setResetModal(false)}
        onConfirm={() => {
          setUserGrid(Array(puzzle.size).fill(null).map(() => Array(puzzle.size).fill(0)));
          setResetModal(false);
        }}
        title="Clear Puzzle Grid?"
        message="Are you sure you want to clear all your painted cells on this Nonogram?"
        confirmText="Clear Grid"
        cancelText="Cancel"
        variant="danger"
        icon={<RotateCcw size={26} />}
      />

      <ConfirmModal
        isOpen={surrenderModal}
        onClose={() => setSurrenderModal(false)}
        onConfirm={() => {
          setSurrenderModal(false);
          onSurrender();
        }}
        title="Surrender Match?"
        message="Are you sure you want to surrender and exit to the dashboard? Your puzzle attempt will end."
        confirmText="Surrender & Exit"
        cancelText="Keep Playing"
        variant="danger"
        icon={<Flag size={26} />}
      />

      <Modal
        isOpen={confirmModal}
        onClose={() => setConfirmModal(false)}
        title="Submit Solution?"
        icon={<Sparkles size={28} />}
        maxWidth="480px"
      >
        <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.95rem', lineHeight: '1.5', textAlign: 'center' }}>
          Your puzzle is not fully solved yet. If you submit now, you will be awarded partial marks based on your correct clues and cells.
        </p>

        <div style={{ background: 'var(--surface-2)', padding: '1.25rem', borderRadius: '12px', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
            <span>Satisfied Clues:</span>
            <strong style={{ color: 'var(--text-primary)' }}>{currentScore.satisfiedClues} / {currentScore.totalClueLines}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
            <span>Calculated Score:</span>
            <strong style={{ color: 'var(--success)', fontSize: '1.15rem' }}>{currentScore.points} / 100 pts ({currentScore.accuracy}%)</strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <Button variant="secondary" onClick={() => setConfirmModal(false)} style={{ flex: 1, padding: '0.75rem 1rem' }}>
            Keep Solving
          </Button>
          <Button onClick={handleConfirmSubmit} style={{ flex: 1, padding: '0.75rem 1rem', fontWeight: 'bold' }}>
            Submit Now
          </Button>
        </div>
      </Modal>
    </div>
  );
};

export default NonogramBoard;
