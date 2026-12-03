import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Crown } from 'lucide-react';

export const PLAYER_THEME = {
  indigo: { hex: '#6366f1', bg: 'rgba(99, 102, 241, 0.16)', short: 'S', label: 'Indigo' },
  rose:   { hex: '#f43f5e', bg: 'rgba(244, 63, 94, 0.16)', short: 'N', label: 'Rose' },
  red:    { hex: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)', short: 'R', label: 'Red' },
  blue:   { hex: '#3b82f6', bg: 'rgba(59, 130, 246, 0.16)', short: 'B', label: 'Blue' },
  yellow: { hex: '#eab308', bg: 'rgba(234, 179, 8, 0.18)', short: 'Y', label: 'Yellow' },
  green:  { hex: '#10b981', bg: 'rgba(16, 185, 129, 0.16)', short: 'G', label: 'Green' }
};

export const WallCountDots = ({ remaining = 0, total = 10 }) => (
  <span
    className="strategy-wall-dots"
    role="img"
    aria-label={`${Math.max(0, remaining)} of ${total} barricades remaining`}
    title={`${Math.max(0, remaining)} of ${total} walls remaining`}
  >
    {Array.from({ length: total }, (_, idx) => (
      <span
        key={idx}
        className={`strategy-wall-dot${idx < remaining ? '' : ' is-used'}`}
      />
    ))}
  </span>
);

function computeNearestGroove(clientX, clientY, rect, boardSize, dir) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  const margin = 16;
  if (
    clientX < rect.left - margin ||
    clientX > rect.right + margin ||
    clientY < rect.top - margin ||
    clientY > rect.bottom + margin
  ) {
    return null;
  }

  const maxAnchor = Math.max(0, boardSize - 2);
  const normX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  const normY = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
  const col = Math.max(0, Math.min(maxAnchor, Math.round(normX * boardSize - 1)));
  const row = Math.max(0, Math.min(maxAnchor, Math.round(normY * boardSize - 1)));
  return { row, col, dir };
}

const StrategyBoard = ({
  state,
  legalMoves = [],
  canInteract = true,
  topEdgeStrip = null,
  bottomEdgeStrip = null,
  renderSidebar,
  validateBarricadeFn,
  onSelectMove,
  onSelectBarricade,
  onInvalidDrop
}) => {
  const [armedDir, setArmedDir] = useState(null); // null | 'H' | 'V'
  const [hoverAnchor, setHoverAnchor] = useState(null); // { row, col, dir }
  const [dragInfo, setDragInfo] = useState(null);

  const gridRef = useRef(null);
  const dragRef = useRef(null);

  const boardSize = state.boardSize || 9;
  const groovePx = boardSize >= 11 ? '8px' : '10px';
  const activePlayer = state.players[state.currentTurn];
  const wallsRemaining = activePlayer?.barricadesRemaining ?? 0;
  const canPlaceWallNow = canInteract && state.status === 'active' && activePlayer && !activePlayer.eliminated && wallsRemaining > 0;

  useEffect(() => {
    setArmedDir(null);
    setHoverAnchor(null);
    setDragInfo(null);
    dragRef.current = null;
  }, [state.currentTurn, state.status]);

  // Keyboard shortcuts: H / V arm tap placement, R rotates drag/hover/armed, Escape cancels
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        setArmedDir(null);
        setHoverAnchor(null);
        setDragInfo(null);
        dragRef.current = null;
        return;
      }
      if (!canPlaceWallNow) return;
      if (k === 'h') setArmedDir((prev) => (prev === 'H' ? null : 'H'));
      else if (k === 'v') setArmedDir((prev) => (prev === 'V' ? null : 'V'));
      else if (k === 'r') {
        if (dragRef.current) {
          const flipped = dragRef.current.dir === 'H' ? 'V' : 'H';
          const rect = gridRef.current?.getBoundingClientRect();
          const snapAnchor = computeNearestGroove(dragRef.current.clientX, dragRef.current.clientY, rect, boardSize, flipped);
          const next = { ...dragRef.current, dir: flipped, snapAnchor };
          dragRef.current = next;
          setDragInfo(next);
        } else {
          setHoverAnchor((prev) => (prev ? { ...prev, dir: prev.dir === 'H' ? 'V' : 'H' } : null));
          setArmedDir((prev) => (prev ? (prev === 'H' ? 'V' : 'H') : 'V'));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canPlaceWallNow, boardSize]);

  // Unified mouse + touch drag listeners for dragging a wall line onto a board groove
  useEffect(() => {
    const handlePointerMove = (e) => {
      const current = dragRef.current;
      if (!current) return;
      const dist = Math.hypot(e.clientX - current.startX, e.clientY - current.startY);
      const moved = current.moved || dist >= 6;
      const rect = gridRef.current?.getBoundingClientRect();
      const snapAnchor = moved
        ? computeNearestGroove(e.clientX, e.clientY, rect, boardSize, current.dir)
        : null;
      const next = {
        ...current,
        clientX: e.clientX,
        clientY: e.clientY,
        moved,
        snapAnchor
      };
      dragRef.current = next;
      setDragInfo(next);
    };

    const handlePointerUp = () => {
      const current = dragRef.current;
      if (!current) return;
      dragRef.current = null;
      setDragInfo(null);

      if (!current.moved) {
        setArmedDir((prev) => (prev === current.dir ? null : current.dir));
        return;
      }

      if (current.snapAnchor && validateBarricadeFn) {
        if (validateBarricadeFn(current.snapAnchor)) {
          setArmedDir(null);
          if (onSelectBarricade) onSelectBarricade(current.snapAnchor);
        } else if (onInvalidDrop) {
          onInvalidDrop();
        }
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [boardSize, validateBarricadeFn, onSelectBarricade, onInvalidDrop]);

  const startWallDrag = useCallback((dir, e) => {
    if (!canPlaceWallNow) return;
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    const initial = {
      dir,
      clientX: e.clientX,
      clientY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      snapAnchor: null
    };
    dragRef.current = initial;
    setDragInfo(initial);
  }, [canPlaceWallNow]);

  const legalMoveSet = useMemo(() => {
    const s = new Set();
    legalMoves.forEach((m) => s.add(`${m.r},${m.c}`));
    return s;
  }, [legalMoves]);

  const activePreviewAnchor = (dragInfo?.moved ? dragInfo.snapAnchor : null) || hoverAnchor;
  const previewValidity = useMemo(() => {
    if (!activePreviewAnchor || !canPlaceWallNow || !validateBarricadeFn) return null;
    return validateBarricadeFn(activePreviewAnchor);
  }, [activePreviewAnchor, canPlaceWallNow, validateBarricadeFn]);

  const templateTracks = useMemo(() => {
    const parts = [];
    for (let i = 0; i < boardSize; i++) {
      parts.push('minmax(0, 1fr)');
      if (i < boardSize - 1) parts.push(groovePx);
    }
    return parts.join(' ');
  }, [boardSize, groovePx]);

  // Square board cells
  const cells = [];
  for (let r = 0; r < boardSize; r++) {
    for (let c = 0; c < boardSize; c++) {
      const occupier = state.players.find((p) => !p.eliminated && p.pos && p.pos.r === r && p.pos.c === c);
      const isCrownCell = state.variant === 'crownlock' && r === 5 && c === 5;
      const isGoalTop = state.variant === 'pathlock' && r === 0;
      const isGoalBottom = state.variant === 'pathlock' && r === boardSize - 1;
      const isLegal = canInteract && state.status === 'active' && legalMoveSet.has(`${r},${c}`);
      const isLastMoved = state.lastAction?.type === 'move' && state.lastAction.r === r && state.lastAction.c === c;
      const pawnStyle = occupier ? (PLAYER_THEME[occupier.color] || PLAYER_THEME.indigo) : null;

      cells.push(
        <button
          key={`cell-${r}-${c}`}
          type="button"
          disabled={!isLegal}
          onClick={() => isLegal && onSelectMove && onSelectMove(r, c)}
          aria-label={`Row ${r + 1} Column ${c + 1}${isCrownCell ? ' Crown' : ''}${occupier ? ` occupied by ${occupier.label}` : ''}${isLegal ? ' (Legal move)' : ''}`}
          className={[
            'strategy-cell',
            isCrownCell ? 'is-crown' : '',
            isGoalTop ? 'is-goal-top' : '',
            isGoalBottom ? 'is-goal-bottom' : '',
            isLegal ? 'is-legal-move' : '',
            isLastMoved ? 'is-last-moved' : ''
          ].filter(Boolean).join(' ')}
          style={{
            gridRow: r * 2 + 1,
            gridColumn: c * 2 + 1,
            cursor: isLegal ? 'pointer' : 'default'
          }}
        >
          {isCrownCell && !occupier && (
            <Crown size={boardSize >= 11 ? 15 : 19} color="var(--gold)" strokeWidth={2.4} />
          )}
          {occupier && (
            <div
              className={`strategy-pawn${occupier.index === state.currentTurn && state.status === 'active' ? ' is-active-turn' : ''}`}
              style={{
                background: pawnStyle.hex,
                color: occupier.color === 'yellow' ? '#111827' : '#ffffff'
              }}
              title={occupier.label}
            >
              {isCrownCell ? <Crown size={13} /> : pawnStyle.short}
            </div>
          )}
        </button>
      );
    }
  }

  // Interactive groove targets strictly inside narrow groove gaps (never overlapping cells)
  const grooveTargets = [];
  if (canPlaceWallNow && !dragInfo?.moved) {
    if (armedDir) {
      for (let row = 0; row <= boardSize - 2; row++) {
        for (let col = 0; col <= boardSize - 2; col++) {
          const cand = { row, col, dir: armedDir };
          const gridRow = armedDir === 'H' ? row * 2 + 2 : `${row * 2 + 1} / span 3`;
          const gridColumn = armedDir === 'H' ? `${col * 2 + 1} / span 3` : col * 2 + 2;
          grooveTargets.push(
            <button
              key={`groove-${armedDir}-${row}-${col}`}
              type="button"
              className="strategy-groove-target"
              aria-label={`Place ${armedDir === 'H' ? 'horizontal' : 'vertical'} barricade at row ${row + 1} column ${col + 1}`}
              style={{ gridRow, gridColumn }}
              onMouseEnter={() => setHoverAnchor(cand)}
              onMouseLeave={() => setHoverAnchor(null)}
              onClick={() => {
                if (validateBarricadeFn && !validateBarricadeFn(cand)) {
                  if (onInvalidDrop) onInvalidDrop();
                  return;
                }
                if (onSelectBarricade) onSelectBarricade(cand);
                setHoverAnchor(null);
                setArmedDir(null);
              }}
            />
          );
        }
      }
    } else {
      // Hovering grid seam directly aims H or V wall cleanly without obstructing square clicks
      for (let row = 0; row <= boardSize - 2; row++) {
        for (let col = 0; col <= boardSize - 2; col++) {
          const candH = { row, col, dir: 'H' };
          grooveTargets.push(
            <button
              key={`seam-H-${row}-${col}`}
              type="button"
              tabIndex={-1}
              className="strategy-groove-target"
              aria-label={`Aim horizontal barricade at row ${row + 1} column ${col + 1}`}
              style={{ gridRow: row * 2 + 2, gridColumn: col * 2 + 1 }}
              onMouseEnter={() => setHoverAnchor(candH)}
              onMouseLeave={() => setHoverAnchor(null)}
              onClick={() => {
                if (validateBarricadeFn && !validateBarricadeFn(candH)) {
                  if (onInvalidDrop) onInvalidDrop();
                  return;
                }
                if (onSelectBarricade) onSelectBarricade(candH);
                setHoverAnchor(null);
              }}
            />
          );
          const candV = { row, col, dir: 'V' };
          grooveTargets.push(
            <button
              key={`seam-V-${row}-${col}`}
              type="button"
              tabIndex={-1}
              className="strategy-groove-target"
              aria-label={`Aim vertical barricade at row ${row + 1} column ${col + 1}`}
              style={{ gridRow: row * 2 + 1, gridColumn: col * 2 + 2 }}
              onMouseEnter={() => setHoverAnchor(candV)}
              onMouseLeave={() => setHoverAnchor(null)}
              onClick={() => {
                if (validateBarricadeFn && !validateBarricadeFn(candV)) {
                  if (onInvalidDrop) onInvalidDrop();
                  return;
                }
                if (onSelectBarricade) onSelectBarricade(candV);
                setHoverAnchor(null);
              }}
            />
          );
        }
      }
    }
  }

  // Placed barricades
  const placedWalls = (state.barricades || []).map((w, idx) => {
    const gridRow = w.dir === 'H' ? w.row * 2 + 2 : `${w.row * 2 + 1} / span 3`;
    const gridColumn = w.dir === 'H' ? `${w.col * 2 + 1} / span 3` : w.col * 2 + 2;
    return (
      <div
        key={`wall-${idx}-${w.row}-${w.col}-${w.dir}`}
        className="strategy-wall-bar"
        style={{ gridRow, gridColumn }}
      />
    );
  });

  // Live snap preview directly in board grooves
  const previewBar = activePreviewAnchor && canPlaceWallNow ? (
    <div
      key="wall-preview"
      className={`strategy-wall-bar ${previewValidity ? 'is-preview-valid' : 'is-preview-invalid'}`}
      style={{
        gridRow: activePreviewAnchor.dir === 'H' ? activePreviewAnchor.row * 2 + 2 : `${activePreviewAnchor.row * 2 + 1} / span 3`,
        gridColumn: activePreviewAnchor.dir === 'H' ? `${activePreviewAnchor.col * 2 + 1} / span 3` : activePreviewAnchor.col * 2 + 2
      }}
    />
  ) : null;

  const wallRack = state.status === 'active' ? (
    <div className="strategy-wall-rack" role="group" aria-label="Draggable barricade wall lines" style={{ justifyContent: 'space-between', width: '100%' }}>
      <WallCountDots remaining={wallsRemaining} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
        <div
          role="button"
          tabIndex={canPlaceWallNow ? 0 : -1}
          aria-disabled={!canPlaceWallNow}
          aria-pressed={armedDir === 'H'}
          aria-label="Drag horizontal wall line onto board"
          title="Drag horizontal wall onto board (or click + click groove / press H)"
          draggable={false}
          onPointerDown={(e) => startWallDrag('H', e)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && canPlaceWallNow) {
              e.preventDefault();
              setArmedDir((prev) => (prev === 'H' ? null : 'H'));
            }
          }}
          className={[
            'strategy-wall-piece',
            !canPlaceWallNow ? 'is-disabled' : '',
            armedDir === 'H' ? 'is-armed' : '',
            dragInfo?.moved && dragInfo?.dir === 'H' ? 'is-dragging' : ''
          ].filter(Boolean).join(' ')}
        >
          <span className="strategy-wall-line-h" aria-hidden="true" />
        </div>

        <div
          role="button"
          tabIndex={canPlaceWallNow ? 0 : -1}
          aria-disabled={!canPlaceWallNow}
          aria-pressed={armedDir === 'V'}
          aria-label="Drag vertical wall line onto board"
          title="Drag vertical wall onto board (or click + click groove / press V)"
          draggable={false}
          onPointerDown={(e) => startWallDrag('V', e)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && canPlaceWallNow) {
              e.preventDefault();
              setArmedDir((prev) => (prev === 'V' ? null : 'V'));
            }
          }}
          className={[
            'strategy-wall-piece',
            !canPlaceWallNow ? 'is-disabled' : '',
            armedDir === 'V' ? 'is-armed' : '',
            dragInfo?.moved && dragInfo?.dir === 'V' ? 'is-dragging' : ''
          ].filter(Boolean).join(' ')}
        >
          <span className="strategy-wall-line-v" aria-hidden="true" />
        </div>
      </div>
    </div>
  ) : null;

  const showFloatingGhost = Boolean(dragInfo?.moved && !dragInfo?.snapAnchor);
  const ghostWidth = dragInfo?.dir === 'H' ? 68 : 10;
  const ghostHeight = dragInfo?.dir === 'H' ? 10 : 68;
  const hasEdgeStrips = Boolean(topEdgeStrip || bottomEdgeStrip);

  return (
    <div className="strategy-arena-grid">
      {/* Center/Left Stage: Edge Bars + Square Board */}
      <div className="strategy-board-stage">
        {topEdgeStrip}

        <div className={`strategy-board-frame${!hasEdgeStrips ? ' is-compact-height' : ''}`}>
          <div
            ref={gridRef}
            className="strategy-board-grid"
            role="grid"
            aria-label={`${state.variant === 'crownlock' ? 'CROWNLOCK 11 by 11' : 'PATHLOCK 9 by 9'} game board`}
            style={{
              gridTemplateColumns: templateTracks,
              gridTemplateRows: templateTracks
            }}
          >
            {cells}
            {placedWalls}
            {previewBar}
            {grooveTargets}
          </div>
        </div>

        {bottomEdgeStrip}
      </div>

      {/* Right Control Panel */}
      <aside className="strategy-sidebar">
        {renderSidebar ? renderSidebar({ wallRack }) : wallRack}
      </aside>

      {showFloatingGhost && (
        <div
          aria-hidden="true"
          className="strategy-wall-ghost"
          style={{
            left: dragInfo.clientX,
            top: dragInfo.clientY,
            width: `${ghostWidth}px`,
            height: `${ghostHeight}px`
          }}
        />
      )}
    </div>
  );
};

export default StrategyBoard;
