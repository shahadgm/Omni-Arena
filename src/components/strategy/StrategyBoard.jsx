import React, { useState, useMemo } from 'react';
import { Crown } from 'lucide-react';

export const PLAYER_THEME = {
  indigo: { hex: '#6366f1', bg: 'rgba(99, 102, 241, 0.16)', short: 'S', label: 'Indigo' },
  rose:   { hex: '#f43f5e', bg: 'rgba(244, 63, 94, 0.16)', short: 'N', label: 'Rose' },
  red:    { hex: '#ef4444', bg: 'rgba(239, 68, 68, 0.16)', short: 'R', label: 'Red' },
  blue:   { hex: '#3b82f6', bg: 'rgba(59, 130, 246, 0.16)', short: 'B', label: 'Blue' },
  yellow: { hex: '#eab308', bg: 'rgba(234, 179, 8, 0.18)', short: 'Y', label: 'Yellow' },
  green:  { hex: '#10b981', bg: 'rgba(16, 185, 129, 0.16)', short: 'G', label: 'Green' }
};

const StrategyBoard = ({
  state,
  legalMoves = [],
  actionMode = 'move', // 'move' | 'wall-H' | 'wall-V'
  canInteract = true,
  validateBarricadeFn,
  onSelectMove,
  onSelectBarricade
}) => {
  const [hoverAnchor, setHoverAnchor] = useState(null); // { row, col, dir }
  const boardSize = state.boardSize || 9;
  const wallModeDir = actionMode === 'wall-H' ? 'H' : actionMode === 'wall-V' ? 'V' : null;
  const groovePx = boardSize >= 11 ? '8px' : '10px';

  const legalMoveSet = useMemo(() => {
    const s = new Set();
    legalMoves.forEach((m) => s.add(`${m.r},${m.c}`));
    return s;
  }, [legalMoves]);

  const activePlayer = state.players[state.currentTurn];
  const canPlaceWallNow = canInteract && wallModeDir && activePlayer && !activePlayer.eliminated && activePlayer.barricadesRemaining > 0;

  const previewValidity = useMemo(() => {
    if (!hoverAnchor || !canPlaceWallNow || !validateBarricadeFn) return null;
    return validateBarricadeFn(hoverAnchor);
  }, [hoverAnchor, canPlaceWallNow, validateBarricadeFn]);

  const templateTracks = useMemo(() => {
    const parts = [];
    for (let i = 0; i < boardSize; i++) {
      parts.push('minmax(0, 1fr)');
      if (i < boardSize - 1) parts.push(groovePx);
    }
    return parts.join(' ');
  }, [boardSize, groovePx]);

  // Build square cells
  const cells = [];
  for (let r = 0; r < boardSize; r++) {
    for (let c = 0; c < boardSize; c++) {
      const occupier = state.players.find((p) => !p.eliminated && p.pos && p.pos.r === r && p.pos.c === c);
      const isCrownCell = state.variant === 'crownlock' && r === 5 && c === 5;
      const isGoalTop = state.variant === 'pathlock' && r === 0;
      const isGoalBottom = state.variant === 'pathlock' && r === boardSize - 1;
      const isLegal = canInteract && actionMode === 'move' && legalMoveSet.has(`${r},${c}`);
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
            <Crown size={boardSize >= 11 ? 16 : 20} color="var(--gold)" strokeWidth={2.4} />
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
              {isCrownCell ? <Crown size={14} /> : pawnStyle.short}
            </div>
          )}
        </button>
      );
    }
  }

  // Interactive barricade groove anchors (0..boardSize-2, 0..boardSize-2)
  const grooveTargets = [];
  if (canPlaceWallNow) {
    for (let row = 0; row <= boardSize - 2; row++) {
      for (let col = 0; col <= boardSize - 2; col++) {
        const cand = { row, col, dir: wallModeDir };
        const gridRow = wallModeDir === 'H' ? row * 2 + 2 : `${row * 2 + 1} / span 3`;
        const gridColumn = wallModeDir === 'H' ? `${col * 2 + 1} / span 3` : col * 2 + 2;

        grooveTargets.push(
          <button
            key={`groove-${wallModeDir}-${row}-${col}`}
            type="button"
            className="strategy-groove-target"
            aria-label={`Place ${wallModeDir === 'H' ? 'horizontal' : 'vertical'} barricade at row ${row + 1} column ${col + 1}`}
            style={{ gridRow, gridColumn }}
            onMouseEnter={() => setHoverAnchor(cand)}
            onMouseLeave={() => setHoverAnchor(null)}
            onFocus={() => setHoverAnchor(cand)}
            onBlur={() => setHoverAnchor(null)}
            onClick={() => {
              if (onSelectBarricade) onSelectBarricade(cand);
              setHoverAnchor(null);
            }}
          />
        );
      }
    }
  }

  // Placed barricades + hover preview bar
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

  const previewBar = hoverAnchor && canPlaceWallNow ? (
    <div
      key="wall-preview"
      className={`strategy-wall-bar ${previewValidity ? 'is-preview-valid' : 'is-preview-invalid'}`}
      style={{
        gridRow: hoverAnchor.dir === 'H' ? hoverAnchor.row * 2 + 2 : `${hoverAnchor.row * 2 + 1} / span 3`,
        gridColumn: hoverAnchor.dir === 'H' ? `${hoverAnchor.col * 2 + 1} / span 3` : hoverAnchor.col * 2 + 2
      }}
    />
  ) : null;

  return (
    <div className="strategy-board-frame">
      <div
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
  );
};

export default StrategyBoard;
