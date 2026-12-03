import React from 'react';
import Button from '../ui/Button';
import { PLAYER_THEME, WallCountDots } from './StrategyBoard';
import { Clock, Flag, Crown, AlertTriangle } from 'lucide-react';

export function formatClockMs(ms) {
  const safe = Math.max(0, Math.floor((ms || 0) / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const StrategyEdgePlayerBar = ({ player, seat, isTurn, isWinner, isMe, elapsedThisTurn }) => {
  if (!player) return null;
  const theme = PLAYER_THEME[player.color] || PLAYER_THEME.indigo;
  const liveMs = isTurn ? Math.max(0, (player.remainingMs || 0) - elapsedThisTurn) : (player.remainingMs || 0);
  const isLowClock = isTurn && liveMs <= 15000;

  return (
    <div className={`strategy-edge-bar${isTurn ? ' is-active-turn' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0 }}>
        <span style={{
          width: 14,
          height: 14,
          borderRadius: '50%',
          background: theme.hex,
          border: '2px solid rgba(255,255,255,0.75)',
          flexShrink: 0
        }} />
        <span style={{ fontWeight: '700', fontSize: '0.84rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {seat?.displayName || player.label}
        </span>
        {isWinner && <Crown size={13} color="var(--gold)" />}
        {isTurn && !isWinner && (
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--success)', flexShrink: 0 }} title="Active turn" />
        )}
        {isMe && !isWinner && (
          <span style={{ fontSize: '0.6rem', fontWeight: '800', padding: '0.05rem 0.3rem', borderRadius: '4px', background: 'var(--primary-glow)', color: 'var(--primary-text)' }}>
            YOU
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexShrink: 0 }}>
        <WallCountDots remaining={player.barricadesRemaining} />
        <span
          className="font-mono-numbers"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.2rem',
            fontSize: '0.78rem',
            fontWeight: '700',
            color: isLowClock ? 'var(--danger)' : isTurn ? 'var(--primary-text)' : 'var(--text-secondary)'
          }}
        >
          <Clock size={12} /> {formatClockMs(liveMs)}
        </span>
      </div>
    </div>
  );
};

const StrategyMatchHUD = ({
  state,
  seats = [],
  mySeatIndex = 0,
  nowMs,
  isOnline = false,
  disconnectGraceMs = 90000,
  actionPending = false,
  showPlayerGrid = true,
  onResign,
  onClaimTimeout
}) => {
  const turnIdx = state.currentTurn;
  const elapsedThisTurn = state.status === 'active'
    ? Math.max(0, nowMs - (Number(state.turnStartedAtMs) || nowMs))
    : 0;

  const activePlayer = state.players[turnIdx];
  const activeSeat = seats[turnIdx];
  const activeRemainingMs = activePlayer
    ? Math.max(0, (activePlayer.remainingMs || 0) - elapsedThisTurn)
    : 0;

  const canClaimTimeout =
    isOnline &&
    state.status === 'active' &&
    turnIdx !== mySeatIndex &&
    !seats[mySeatIndex]?.isBot &&
    (
      activeRemainingMs <= 0 ||
      Boolean(
        activeSeat &&
        !activeSeat.isBot &&
        activeSeat.lastSeenAtMs &&
        (nowMs - activeSeat.lastSeenAtMs > disconnectGraceMs) &&
        elapsedThisTurn >= 30000
      )
    );

  const canSelfResign =
    state.status === 'active' &&
    mySeatIndex >= 0 &&
    !state.players[mySeatIndex]?.eliminated;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      {canClaimTimeout && (
        <Button type="button" variant="secondary" size="sm" disabled={actionPending} onClick={onClaimTimeout} style={{ width: '100%' }}>
          <AlertTriangle size={13} /> Advance Match
        </Button>
      )}

      {showPlayerGrid && (
        <div className="strategy-hud-list">
          {state.players.map((p, idx) => {
            const seat = seats[idx] || {};
            const theme = PLAYER_THEME[p.color] || PLAYER_THEME.indigo;
            const isTurn = state.status === 'active' && turnIdx === idx && !p.eliminated;
            const isWinner = state.status === 'finished' && state.winnerIndex === idx;
            const liveMs = isTurn ? Math.max(0, (p.remainingMs || 0) - elapsedThisTurn) : (p.remainingMs || 0);
            const isLowClock = isTurn && liveMs <= 15000;

            return (
              <div
                key={p.index}
                className={`strategy-player-card${isTurn ? ' is-turn' : ''}${p.eliminated ? ' is-eliminated' : ''}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minWidth: 0 }}>
                    <span style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: theme.hex,
                      flexShrink: 0
                    }} />
                    <span style={{ fontWeight: '700', fontSize: '0.75rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {seat.displayName || p.label}
                    </span>
                    {isWinner && <Crown size={11} color="var(--gold)" style={{ flexShrink: 0 }} />}
                  </div>

                  <span
                    className="font-mono-numbers"
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: '700',
                      flexShrink: 0,
                      color: p.eliminated ? 'var(--danger)' : isLowClock ? 'var(--danger)' : isTurn ? 'var(--primary-text)' : 'var(--text-secondary)'
                    }}
                  >
                    {p.eliminated ? 'OUT' : formatClockMs(liveMs)}
                  </span>
                </div>

                <WallCountDots remaining={p.barricadesRemaining} />
              </div>
            );
          })}
        </div>
      )}

      {state.status === 'active' && canSelfResign && (
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={actionPending}
          onClick={onResign}
          style={{ width: '100%' }}
        >
          <Flag size={13} /> Resign
        </Button>
      )}
    </div>
  );
};

export default StrategyMatchHUD;
