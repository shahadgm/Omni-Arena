import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Card from '../ui/Card';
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

const NonogramBoard = ({ puzzle, onSolve, timeElapsed, onSurrender, title = "Nonogram Tournament" }) => {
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

  const cellPx = puzzle.size === 15 ? 24 : puzzle.size === 10 ? 32 : 44;
  const cellSize = `${cellPx}px`;
  const rowClueWidth = puzzle.size >= 10 ? '74px' : '64px';

  return (
    <div className="container" style={{ maxWidth: '820px', paddingBottom: '2.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', gap: '0.75rem', flexWrap: 'wrap' }}>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setSurrenderModal(true)}
          style={{ padding: '0.5rem 0.85rem', fontSize: '0.9rem' }}
        >
          <ArrowLeft size={16} /> Surrender
        </Button>

        <div className="font-mono-numbers" style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          background: 'var(--surface)',
          padding: '0.4rem 1rem',
          borderRadius: '20px',
          border: '1px solid var(--border)',
          color: 'var(--primary-text)',
          fontSize: '1.1rem',
          fontWeight: 'bold',
          letterSpacing: '1px',
          boxShadow: 'var(--shadow-sm)'
        }}>
          {String(Math.floor(timeElapsed / 60)).padStart(2, '0')}:{String(timeElapsed % 60).padStart(2, '0')}
        </div>
      </div>

      <Card style={{ marginBottom: '2rem', padding: '1.75rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', userSelect: 'none' }}>
        <h1 style={{ fontSize: '1.45rem', fontWeight: 'bold', marginBottom: '0.35rem', textAlign: 'center', color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
          {title}
        </h1>
        <p style={{ color: 'var(--text-secondary)', textAlign: 'center', marginBottom: '1.25rem', maxWidth: '480px', fontSize: '0.88rem', lineHeight: 1.5 }}>
          Select Fill or Mark X below (or right-click on desktop) to match the numeric row and column clues.
        </p>

        {/* Touch-Friendly Fill vs Mark-X Mode Switcher */}
        <div role="group" aria-label="Cell input mode" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', background: 'var(--surface-2)', padding: '0.3rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
          <button
            type="button"
            aria-pressed={inputMode === 'fill'}
            onClick={() => setInputMode('fill')}
            style={{
              padding: '0.45rem 0.9rem',
              borderRadius: '7px',
              border: 'none',
              background: inputMode === 'fill' ? 'var(--primary-solid)' : 'transparent',
              color: inputMode === 'fill' ? '#fff' : 'var(--text-secondary)',
              fontWeight: '700',
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <Square size={14} fill={inputMode === 'fill' ? '#fff' : 'none'} /> Fill Tile
          </button>
          <button
            type="button"
            aria-pressed={inputMode === 'mark'}
            onClick={() => setInputMode('mark')}
            style={{
              padding: '0.45rem 0.9rem',
              borderRadius: '7px',
              border: 'none',
              background: inputMode === 'mark' ? 'var(--primary-solid)' : 'transparent',
              color: inputMode === 'mark' ? '#fff' : 'var(--text-secondary)',
              fontWeight: '700',
              fontSize: '0.85rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem'
            }}
          >
            <X size={15} /> Mark Empty (X)
          </button>
        </div>

        {/* Scrollable Board Container for narrow phones */}
        <div style={{ width: '100%', overflowX: 'auto', display: 'flex', justifyContent: 'center', padding: '0.25rem' }}>
          <div style={{ display: 'inline-flex', flexDirection: 'column', margin: '0 auto' }}>
            <div style={{ display: 'flex', marginLeft: rowClueWidth }}>
              {puzzle.colClues.map((clueArr, c) => (
                <div key={`col-${c}`} style={{
                  width: cellSize, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center',
                  paddingBottom: '0.4rem', flexShrink: 0
                }}>
                  {clueArr.map((clue, idx) => (
                    <div key={idx} className="font-mono-numbers" style={{ fontSize: puzzle.size === 15 ? '0.68rem' : '0.82rem', fontWeight: 'bold', color: 'var(--text-primary)' }}>{clue}</div>
                  ))}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex' }}>
              <div style={{ display: 'flex', flexDirection: 'column', width: rowClueWidth, flexShrink: 0 }}>
                {puzzle.rowClues.map((clueArr, r) => (
                  <div key={`row-${r}`} style={{
                    height: cellSize, display: 'flex', justifyContent: 'flex-end', alignItems: 'center',
                    paddingRight: '0.45rem', flexWrap: 'nowrap'
                  }}>
                    {clueArr.map((clue, idx) => (
                      <span key={idx} className="font-mono-numbers" style={{ fontSize: puzzle.size === 15 ? '0.68rem' : '0.82rem', fontWeight: 'bold', marginLeft: '0.3rem', color: 'var(--text-primary)' }}>{clue}</span>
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
                        {val === 2 && <span style={{ color: 'var(--text-secondary)', fontSize: puzzle.size === 15 ? '0.85rem' : '1.1rem', fontWeight: 'bold' }}>×</span>}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={{ marginTop: '1.75rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center', width: '100%', maxWidth: '420px' }}>
          <Button variant="secondary" onClick={() => setResetModal(true)} style={{ flex: 1, padding: '0.75rem 1.25rem' }}>
            Clear All
          </Button>
          <Button onClick={handleSubmitClick} style={{ flex: 1, padding: '0.75rem 1.25rem', fontWeight: 'bold' }}>
            Submit Solution
          </Button>
        </div>
      </Card>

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
