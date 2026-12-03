import React from 'react';
import Button from '../ui/Button';
import { PLAYER_THEME } from './StrategyBoard';
import { Clock, Shield, Flag, Crown, AlertTriangle } from 'lucide-react';

export function formatClockMs(ms) {
  const safe = Math.max(0, Math.floor((ms || 0) / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const StrategyMatchHUD = ({
  state,
  seats = [],
  mySeatIndex = 0,
  nowMs,
  isOnline = false,
  disconnectGraceMs = 90000,
  actionPending = false,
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <span style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
          Players &amp; Timers (Turn {state.turnNumber || 1})
        </span>
        {state.status === 'active' && canSelfResign && (
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={actionPending}
            onClick={onResign}
          >
            <Flag size={13} /> Resign
          </Button>
        )}
      </div>

      {canClaimTimeout && (
        <div style={{
          padding: '0.75rem 0.9rem',
          borderRadius: '10px',
          background: 'var(--warning-bg)',
          border: '1px solid var(--warning-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.5rem'
        }}>
          <div style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--warning)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertTriangle size={14} /> Active player timed out or disconnected
          </div>
          <Button type="button" variant="secondary" size="sm" disabled={actionPending} onClick={onClaimTimeout}>
            Claim Timeout / Advance Match
          </Button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {state.players.map((p, idx) => {
          const seat = seats[idx] || {};
          const theme = PLAYER_THEME[p.color] || PLAYER_THEME.indigo;
          const isTurn = state.status === 'active' && turnIdx === idx && !p.eliminated;
          const isWinner = state.status === 'finished' && state.winnerIndex === idx;
          const isMe = idx === mySeatIndex;
          const liveMs = isTurn ? Math.max(0, (p.remainingMs || 0) - elapsedThisTurn) : (p.remainingMs || 0);
          const isLowClock = isTurn && liveMs <= 15000;
          const seatTitle = seat.displayName || p.label;

          return (
            <div
              key={p.index}
              className={`strategy-player-card${isTurn ? ' is-turn' : ''}${p.eliminated ? ' is-eliminated' : ''}`}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                  <span style={{
                    width: '14px',
                    height: '14px',
                    borderRadius: '50%',
                    background: theme.hex,
                    flexShrink: 0,
                    border: '2px solid rgba(255,255,255,0.7)'
                  }} />
                  <span style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {seatTitle}
                  </span>
                  {isMe && (
                    <span style={{ fontSize: '0.65rem', fontWeight: '800', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'var(--primary-glow)', color: 'var(--primary-text)' }}>
                      YOU
                    </span>
                  )}
                  {seat.isBot && (
                    <span style={{ fontSize: '0.65rem', fontWeight: '700', padding: '0.1rem 0.4rem', borderRadius: '4px', background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-tertiary)' }}>
                      AI
                    </span>
                  )}
                </div>

                {isWinner ? (
                  <span className="status-pill status-pill-live">
                    <Crown size={11} /> WINNER
                  </span>
                ) : p.eliminated ? (
                  <span className="status-pill status-pill-danger">
                    {(p.eliminateReason || 'OUT').toUpperCase()}
                  </span>
                ) : isTurn ? (
                  <span className="status-pill status-pill-upcoming">TURN</span>
                ) : null}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Shield size={13} color="#f59e0b" />
                  Barricades: <strong className="font-mono-numbers" style={{ color: 'var(--text-primary)' }}>{p.barricadesRemaining}</strong> / 10
                </span>

                <span
                  className="font-mono-numbers"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontWeight: '700',
                    color: isLowClock ? 'var(--danger)' : isTurn ? 'var(--primary-text)' : 'var(--text-secondary)'
                  }}
                >
                  <Clock size={13} /> {formatClockMs(liveMs)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default StrategyMatchHUD;
