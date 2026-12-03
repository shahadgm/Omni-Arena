import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Button from '../ui/Button';
import { Modal, ConfirmModal } from '../ui/Modal';
import { ArrowLeft, RotateCcw, Flag, Sparkles } from 'lucide-react';

const RECT_PALETTE = [
  { border: '#6366F1', bg: 'rgba(99, 102, 241, 0.22)' },
  { border: '#10B981', bg: 'rgba(16, 185, 129, 0.22)' },
  { border: '#06B6D4', bg: 'rgba(6, 182, 212, 0.22)' },
  { border: '#F59E0B', bg: 'rgba(245, 158, 11, 0.22)' },
  { border: '#EC4899', bg: 'rgba(236, 72, 153, 0.22)' }
];

const ShikakuBoard = ({ puzzle, onSolve, timeElapsed, onSurrender }) => {
  const [rects, setRects] = useState([]);
  const [drawing, setDrawing] = useState(null);
  const [confirmModal, setConfirmModal] = useState(false);
  const [resetModal, setResetModal] = useState(false);
  const [surrenderModal, setSurrenderModal] = useState(false);
  const hasSubmittedRef = useRef(false);

  useEffect(() => {
    if (puzzle) {
      setRects([]);
      setDrawing(null);
    }
  }, [puzzle]);

  const finishDrawing = useCallback(() => {
    if (!drawing) return;

    const rStart = Math.min(drawing.r1, drawing.r2);
    const rEnd = Math.max(drawing.r1, drawing.r2);
    const cStart = Math.min(drawing.c1, drawing.c2);
    const cEnd = Math.max(drawing.c1, drawing.c2);
    const newRect = { r1: rStart, c1: cStart, r2: rEnd, c2: cEnd };

    const isOverlapping = (rectA, rectB) => {
      return !(rectA.r2 < rectB.r1 || rectA.r1 > rectB.r2 || rectA.c2 < rectB.c1 || rectA.c1 > rectB.c2);
    };

    const isSingleCell = rStart === rEnd && cStart === cEnd;
    setRects(prev => {
      const intersecting = prev.filter(r => isOverlapping(r, newRect));
      if (isSingleCell && intersecting.length > 0) {
        return prev.filter(r => !isOverlapping(r, newRect));
      }
      return [...prev.filter(r => !isOverlapping(r, newRect)), newRect];
    });

    setDrawing(null);
  }, [drawing]);

  useEffect(() => {
    window.addEventListener('pointerup', finishDrawing);
    window.addEventListener('pointercancel', finishDrawing);
    return () => {
      window.removeEventListener('pointerup', finishDrawing);
      window.removeEventListener('pointercancel', finishDrawing);
    };
  }, [finishDrawing]);

  const handlePointerDown = (r, c, e) => {
    if (e.button && e.button !== 0) return;
    setDrawing({ r1: r, c1: c, r2: r, c2: c });
  };

  const handleGridPointerMove = (e) => {
    if (!drawing) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const cellEl = target?.closest?.('[data-shikaku-cell]');
    if (!cellEl) return;
    const r = parseInt(cellEl.getAttribute('data-r'), 10);
    const c = parseInt(cellEl.getAttribute('data-c'), 10);
    if (!Number.isNaN(r) && !Number.isNaN(c) && (drawing.r2 !== r || drawing.c2 !== c)) {
      setDrawing(prev => (prev ? { ...prev, r2: r, c2: c } : null));
    }
  };

  const calculateScore = useCallback(() => {
    if (!puzzle || !puzzle.grid) return { isComplete: false, points: 0, accuracy: 0, validRects: 0, totalClues: 0 };

    let totalClues = 0;
    for (let r = 0; r < puzzle.size; r++) {
      if (!puzzle.grid[r]) continue;
      for (let c = 0; c < puzzle.size; c++) {
        if (puzzle.grid[r][c] !== null && puzzle.grid[r][c] !== undefined) {
          totalClues++;
        }
      }
    }

    let validRects = 0;
    let coveredCount = 0;

    for (const r of rects) {
      const area = (r.r2 - r.r1 + 1) * (r.c2 - r.c1 + 1);
      coveredCount += area;

      const numsInRect = [];
      for (let i = r.r1; i <= r.r2; i++) {
        if (!puzzle.grid[i]) continue;
        for (let j = r.c1; j <= r.c2; j++) {
          if (puzzle.grid[i][j] !== null && puzzle.grid[i][j] !== undefined) {
            numsInRect.push(puzzle.grid[i][j]);
          }
        }
      }

      if (numsInRect.length === 1 && numsInRect[0] === area) {
        validRects++;
      }
    }

    const isFullCovered = coveredCount === puzzle.size * puzzle.size;
    const isComplete = validRects === totalClues && isFullCovered;

    let accuracy = 0;
    if (isComplete) {
      accuracy = 100;
    } else if (totalClues > 0) {
      accuracy = Math.round((validRects / totalClues) * 100);
      accuracy = Math.min(99, Math.max(0, accuracy));
    }

    return {
      isComplete,
      accuracy,
      points: accuracy,
      validRects,
      totalClues
    };
  }, [puzzle, rects]);

  const currentScore = useMemo(() => calculateScore(), [calculateScore]);

  useEffect(() => {
    if (!puzzle || hasSubmittedRef.current) return;
    if (currentScore.isComplete) {
      hasSubmittedRef.current = true;
      onSolve(currentScore);
    }
  }, [currentScore, puzzle, onSolve]);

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

  if (!puzzle) return <div className="page-wrapper">Loading Shikaku...</div>;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const maxBoardH = vh >= 720 ? vh - 120 : vh - 105;
  const maxBoardW = vw <= 940 ? vw - 36 : Math.min(540, vw - 370);
  const cellPx = Math.max(20, Math.min(56, Math.floor(Math.min(maxBoardH, maxBoardW) / puzzle.grid.length)));
  const cellSize = `${cellPx}px`;

  const isDrawingCell = (r, c) => {
    if (!drawing) return false;
    const rStart = Math.min(drawing.r1, drawing.r2);
    const rEnd = Math.max(drawing.r1, drawing.r2);
    const cStart = Math.min(drawing.c1, drawing.c2);
    const cEnd = Math.max(drawing.c1, drawing.c2);
    return r >= rStart && r <= rEnd && c >= cStart && c <= cEnd;
  };

  const getCellRectIndex = (r, c) => {
    return rects.findIndex(rect => r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2);
  };

  return (
    <div className="container" style={{ maxWidth: '1040px', padding: '0 0.75rem' }}>
      <div className="arena-viewport-grid">
        <div className="arena-stage-card" style={{ userSelect: 'none' }}>
          <div style={{ width: '100%', overflow: 'auto', display: 'flex', justifyContent: 'center' }}>
            <div
              onPointerMove={handleGridPointerMove}
              style={{ position: 'relative', display: 'inline-block', touchAction: 'none' }}
            >
              {puzzle.grid.map((row, r) => (
                <div key={`sr-${r}`} style={{ display: 'flex' }}>
                  {row.map((val, c) => {
                    const rectIdx = getCellRectIndex(r, c);
                    const isDrawing = isDrawingCell(r, c);
                    const palette = rectIdx >= 0 ? RECT_PALETTE[rectIdx % RECT_PALETTE.length] : null;
                    const bgColor = isDrawing ? 'rgba(59, 130, 246, 0.35)' : (palette ? palette.bg : 'var(--surface-2)');

                    return (
                      <div
                        key={`sc-${c}`}
                        data-shikaku-cell="true"
                        data-r={r}
                        data-c={c}
                        role="gridcell"
                        aria-label={`Row ${r + 1} Column ${c + 1}${val !== null ? `, Clue ${val}` : ''}`}
                        onPointerDown={(e) => handlePointerDown(r, c, e)}
                        style={{
                          width: cellSize,
                          height: cellSize,
                          borderRight: '1px solid var(--border)',
                          borderBottom: '1px solid var(--border)',
                          borderTop: r === 0 ? '1px solid var(--border)' : 'none',
                          borderLeft: c === 0 ? '1px solid var(--border)' : 'none',
                          backgroundColor: bgColor,
                          display: 'flex',
                          justifyContent: 'center',
                          alignItems: 'center',
                          cursor: 'crosshair',
                          fontSize: cellPx < 36 ? '0.9rem' : '1.1rem',
                          fontWeight: 'bold',
                          color: 'var(--text-primary)',
                          fontFamily: 'var(--font-mono)'
                        }}
                      >
                        {val !== null ? val : ''}
                      </div>
                    );
                  })}
                </div>
              ))}

              {rects.map((rect, idx) => {
                const palette = RECT_PALETTE[idx % RECT_PALETTE.length];
                return (
                  <div
                    key={`rect-${idx}`}
                    style={{
                      position: 'absolute',
                      top: `${rect.r1 * cellPx}px`,
                      left: `${rect.c1 * cellPx}px`,
                      width: `${(rect.c2 - rect.c1 + 1) * cellPx}px`,
                      height: `${(rect.r2 - rect.r1 + 1) * cellPx}px`,
                      border: `2.5px solid ${palette.border}`,
                      pointerEvents: 'none',
                      zIndex: 10
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <aside className="arena-sidebar">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <Button type="button" variant="ghost" size="sm" aria-label="Surrender" onClick={() => setSurrenderModal(true)} style={{ padding: '0.3rem 0.45rem' }}>
              <ArrowLeft size={15} />
            </Button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <span className="font-mono-numbers" style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--success)' }}>
                {currentScore.validRects}/{currentScore.totalClues}
              </span>
              <span className="font-mono-numbers" style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--primary-text)', padding: '0.22rem 0.55rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                {String(Math.floor(timeElapsed / 60)).padStart(2, '0')}:{String(timeElapsed % 60).padStart(2, '0')}
              </span>
            </div>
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
          setRects([]);
          setResetModal(false);
        }}
        title="Clear All Rectangles?"
        message="Are you sure you want to clear all rectangles from the Shikaku grid?"
        confirmText="Clear Rectangles"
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
          Your puzzle is not fully solved yet. If you submit now, you will be awarded partial marks based on your correctly formed rectangles.
        </p>

        <div style={{ background: 'var(--surface-2)', padding: '1.25rem', borderRadius: '12px', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
            <span>Valid Rectangles:</span>
            <strong style={{ color: 'var(--text-primary)' }}>{currentScore.validRects} / {currentScore.totalClues}</strong>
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

export default ShikakuBoard;
