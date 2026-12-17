import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Cpu, Users, Globe, Copy, Check, Play, RotateCcw, Trophy, ArrowLeft,
  RefreshCw, LogIn
} from 'lucide-react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { ConfirmModal } from '../ui/Modal';
import { toast } from '../ui/Toast';
import { SkeletonCardGrid } from '../ui/Skeleton';
import StrategyBoard, { PLAYER_THEME } from './StrategyBoard';
import StrategyMatchHUD, { StrategyEdgePlayerBar } from './StrategyMatchHUD';
import { dbService, authService } from '../../services/db';
import { auth, getSafeAuth } from '../../services/firebase';
import { sessionService } from '../../services/session';
import { soundEngine } from '../../utils/soundEffects';
import { useAntiCheat } from '../../hooks/useAntiCheat';
import {
  PATHLOCK_CONFIG,
  createPathlockState,
  getLegalPathlockMoves,
  isLegalPathlockBarricade,
  applyPathlockAction,
  resignPathlockPlayer
} from '../../../api/_lib/strategy/pathlockEngine';
import {
  CROWNLOCK_CONFIG,
  createCrownlockState,
  getLegalCrownlockMoves,
  isLegalCrownlockBarricade,
  applyCrownlockAction,
  eliminateCrownlockPlayer
} from '../../../api/_lib/strategy/crownlockEngine';
import { chooseStrategyBotAction } from '../../../api/_lib/strategy/strategyBot';

function createInitialState(variant, turnTimeSec = 180) {
  const turnTimeMs = (Number(turnTimeSec) || 180) * 1000;
  return variant === 'crownlock'
    ? createCrownlockState({ turnTimeMs })
    : createPathlockState({ turnTimeMs });
}

function buildLocalSeats(variant, playMode, difficulty, playerName) {
  const cfg = variant === 'crownlock' ? CROWNLOCK_CONFIG : PATHLOCK_CONFIG;
  return Array.from({ length: cfg.playerCount }, (_, idx) => {
    const isBot = playMode === 'bot' && idx > 0;
    return {
      index: idx,
      color: cfg.colors[idx],
      label: cfg.labels[idx],
      uid: isBot ? `bot:${idx}` : `local:${idx}`,
      studentId: isBot ? `bot:${idx}` : `local:${idx}`,
      displayName: playMode === 'bot'
        ? (idx === 0 ? (playerName || 'You') : `Bot (${difficulty.toUpperCase()})`)
        : `${cfg.labels[idx]} (P${idx + 1})`,
      isBot
    };
  });
}

function extractEngineStateFromDoc(doc, variant) {
  const cfg = variant === 'crownlock' ? CROWNLOCK_CONFIG : PATHLOCK_CONFIG;
  return {
    variant,
    boardSize: doc.boardSize || cfg.boardSize,
    crownPos: doc.crownPos || cfg.crownPos || null,
    status: doc.status,
    currentTurn: doc.currentTurn ?? 0,
    turnNumber: doc.turnNumber ?? 1,
    winnerIndex: doc.winnerIdx ?? null,
    winReason: doc.winReason || null,
    barricades: Array.isArray(doc.barricades) ? doc.barricades : [],
    turnStartedAtMs: doc.turnStartedAtMs || Date.now(),
    players: Array.isArray(doc.players) ? doc.players : [],
    lastAction: doc.lastAction || null
  };
}

function formatNotation(action, boardSize) {
  if (!action) return '';
  if (action.type === 'move') {
    const file = String.fromCharCode(97 + (action.c || 0));
    const rank = boardSize - (action.r || 0);
    return `${file}${rank}`;
  }
  if (action.type === 'barricade') {
    const file = String.fromCharCode(97 + (action.col || 0));
    const rank = boardSize - 1 - (action.row || 0);
    return `${file}${rank}${String(action.dir || 'H').toLowerCase()}`;
  }
  return '';
}

function buildMoveHistoryFromState(moves) {
  const rows = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      num: Math.floor(i / 2) + 1,
      first: moves[i],
      second: moves[i + 1] || null
    });
  }
  return rows;
}

const StrategyMatchController = ({ variant = 'pathlock' }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isPractice = !id || id.startsWith('practice-');
  const studentId = localStorage.getItem('studentId');
  const displayName = sessionService.getDisplayName?.() || localStorage.getItem('displayName') || studentId || 'You';
  const cfg = variant === 'crownlock' ? CROWNLOCK_CONFIG : PATHLOCK_CONFIG;

  const requestedMode = useMemo(() => {
    const m = searchParams.get('mode');
    if (['bot', 'local', 'online'].includes(m) && isPractice) return m;
    return isPractice ? 'bot' : 'tournament';
  }, [searchParams, isPractice]);

  const requestedRoomCode = useMemo(() => (searchParams.get('room') || '').trim().toUpperCase(), [searchParams]);

  // Mode & settings
  const [playMode, setPlayMode] = useState(requestedMode); // 'bot' | 'local' | 'online' | 'tournament'
  const [difficulty, setDifficulty] = useState('medium');
  const [turnTimeSec, setTurnTimeSec] = useState(180);
  const [loading, setLoading] = useState(!isPractice);
  const [tournament, setTournament] = useState(null);

  // Local engine state
  const [localState, setLocalState] = useState(() => createInitialState(variant, 180));
  const [moveLog, setMoveLog] = useState([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showResignConfirm, setShowResignConfirm] = useState(false);

  // Online / Tournament server-backed match state
  const [onlineMatch, setOnlineMatch] = useState(null);
  const [openRooms, setOpenRooms] = useState([]);
  const [myActiveMatches, setMyActiveMatches] = useState([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState(requestedRoomCode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [actionPending, setActionPending] = useState(false);
  const [resultSaved, setResultSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [matchError, setMatchError] = useState('');
  const [bootTick, setBootTick] = useState(0);

  const matchStartMsRef = useRef(Date.now());
  const resignModalOpenedAtRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const botTimerRef = useRef(null);

  const isServerBacked = playMode === 'online' || playMode === 'tournament';

  // Active engine state + seats derived cleanly
  const engineState = useMemo(() => {
    if (isServerBacked && onlineMatch) {
      return extractEngineStateFromDoc(onlineMatch, variant);
    }
    return localState;
  }, [isServerBacked, onlineMatch, localState, variant]);

  const seats = useMemo(() => {
    if (isServerBacked && onlineMatch?.seats) {
      return onlineMatch.seats;
    }
    return buildLocalSeats(variant, playMode, difficulty, displayName);
  }, [isServerBacked, onlineMatch, variant, playMode, difficulty, displayName]);

  const activeAuth = getSafeAuth() || auth;
  const myUid = activeAuth?.currentUser?.uid || sessionService.getFirebaseUid?.() || null;

  const mySeatIndex = useMemo(() => {
    if (!isServerBacked) {
      if (playMode === 'local') return engineState.currentTurn;
      return 0;
    }
    if (!onlineMatch?.seats) return -1;
    const byUid = myUid ? onlineMatch.seats.findIndex((s) => s.uid === myUid) : -1;
    if (byUid !== -1) return byUid;
    return studentId ? onlineMatch.seats.findIndex((s) => s.studentId === studentId) : -1;
  }, [isServerBacked, playMode, engineState.currentTurn, onlineMatch, myUid, studentId]);

  const canInteract = useMemo(() => {
    if (actionPending) return false;
    if (engineState.status !== 'active') return false;
    if (playMode === 'local') return true;
    if (playMode === 'bot') return engineState.currentTurn === 0;
    return mySeatIndex !== -1 && engineState.currentTurn === mySeatIndex;
  }, [actionPending, engineState.status, engineState.currentTurn, playMode, mySeatIndex]);

  const legalMoves = useMemo(() => {
    if (engineState.status !== 'active') return [];
    return variant === 'crownlock'
      ? getLegalCrownlockMoves(engineState, engineState.currentTurn)
      : getLegalPathlockMoves(engineState, engineState.currentTurn);
  }, [engineState, variant]);

  const validateBarricadeFn = useCallback((candidate) => {
    if (engineState.status !== 'active') return false;
    return variant === 'crownlock'
      ? isLegalCrownlockBarricade(engineState, candidate, engineState.currentTurn)
      : isLegalPathlockBarricade(engineState, candidate, engineState.currentTurn);
  }, [engineState, variant]);

  const ensureAuthSession = useCallback(async () => {
    if (sessionService.isAuthenticated()) return true;
    const guestName = `Strategist-${Math.floor(1000 + Math.random() * 9000)}`;
    await authService.setGuestContestant(guestName);
    return true;
  }, []);

  // Load tournament details and start server-backed tournament AI match
  useEffect(() => {
    if (isPractice) {
      setLoading(false);
      return;
    }
    if (!studentId) {
      navigate('/dashboard');
      return;
    }

    let cancelled = false;
    const bootTournamentMatch = async () => {
      setLoading(true);
      setMatchError('');
      try {
        await ensureAuthSession();
        const t = await dbService.getTournament(id);
        if (cancelled) return;
        if (!t) {
          navigate('/dashboard');
          return;
        }
        setTournament(t);
        const tDiff = ['easy', 'medium', 'hard'].includes(t.strategyDifficulty) ? t.strategyDifficulty : 'medium';
        const tTurnSec = Math.max(30, Math.min(600, Number(t.turnTimeSec) || 180));
        setDifficulty(tDiff);
        setTurnTimeSec(tTurnSec);
        setPlayMode('tournament');

        const created = await dbService.createStrategyMatch({
          gameType: variant,
          mode: 'tournament',
          fillWithBots: true,
          botDifficulty: tDiff,
          turnTimeSec: tTurnSec,
          tournamentId: id
        });
        if (cancelled) return;
        setOnlineMatch(created);
        matchStartMsRef.current = Date.now();
      } catch (err) {
        if (!cancelled) {
          const msg = err?.message || 'Unable to start tournament strategy match.';
          setMatchError(msg);
          toast.error(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    bootTournamentMatch();
    return () => {
      cancelled = true;
    };
  }, [isPractice, id, studentId, navigate, variant, ensureAuthSession, bootTick]);

  // Real-time Firestore listener for online/tournament matches
  useEffect(() => {
    if (!isServerBacked || !onlineMatch?.matchId) return undefined;
    const unsub = dbService.subscribeStrategyMatch(
      onlineMatch.matchId,
      (doc) => {
        if (doc) setOnlineMatch(doc);
      },
      (err) => {
        console.warn('Strategy match listener error:', err);
      }
    );
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [isServerBacked, onlineMatch?.matchId]);

  // Live clock tick (500ms) while active and not paused by confirm dialog
  useEffect(() => {
    if (engineState.status !== 'active' || showResignConfirm) return undefined;
    const iv = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(iv);
  }, [engineState.status, showResignConfirm]);

  // 30s presence heartbeat for online multiplayer rooms
  useEffect(() => {
    if (playMode !== 'online' || !onlineMatch?.matchId) return undefined;
    if (!['waiting', 'active'].includes(onlineMatch.status)) return undefined;
    const iv = setInterval(() => {
      dbService.heartbeatStrategyMatch(onlineMatch.matchId).catch(() => {});
    }, 30000);
    return () => clearInterval(iv);
  }, [playMode, onlineMatch?.matchId, onlineMatch?.status]);

  // Move / Wall handlers (actionMode no longer gates pawn clicks)

  const onlineSessionKey = `omni_strategy_match_${variant}`;

  const persistOnlineSession = useCallback((doc) => {
    try {
      if (doc?.matchId && ['waiting', 'active'].includes(doc.status)) {
        sessionStorage.setItem(onlineSessionKey, JSON.stringify({ matchId: doc.matchId, roomCode: doc.roomCode }));
      } else {
        sessionStorage.removeItem(onlineSessionKey);
      }
    } catch (_e) {}
  }, [onlineSessionKey]);

  // Persist active online room across accidental page refreshes
  useEffect(() => {
    if (playMode !== 'online' || !onlineMatch) return;
    persistOnlineSession(onlineMatch);
  }, [playMode, onlineMatch, persistOnlineSession]);

  // Load waiting & rejoinable rooms when entering online lobby
  const fetchOpenRooms = useCallback(async () => {
    if (!isPractice || playMode !== 'online') return;
    setRoomsLoading(true);
    try {
      await ensureAuthSession();
      const res = await dbService.listStrategyMatches(variant);
      setOpenRooms(res?.openRooms || []);
      setMyActiveMatches((res?.myMatches || []).filter((m) => m.status === 'waiting' || m.status === 'active'));
    } catch (err) {
      toast.error(err?.message || 'Could not load rooms.');
    } finally {
      setRoomsLoading(false);
    }
  }, [isPractice, playMode, variant, ensureAuthSession]);

  useEffect(() => {
    if (isPractice && playMode === 'online' && !onlineMatch) {
      fetchOpenRooms();
    }
  }, [isPractice, playMode, onlineMatch, fetchOpenRooms]);

  // Auto-rejoin via ?room=CODE or saved sessionStorage matchId after refresh
  useEffect(() => {
    if (!isPractice || playMode !== 'online' || onlineMatch) return;
    let savedSession = null;
    try {
      const raw = sessionStorage.getItem(onlineSessionKey);
      savedSession = raw ? JSON.parse(raw) : null;
    } catch (_e) {}

    const joinPayload = requestedRoomCode
      ? { roomCode: requestedRoomCode }
      : (savedSession?.matchId ? { matchId: savedSession.matchId } : null);
    if (!joinPayload) return;

    let active = true;
    const autoJoin = async () => {
      try {
        await ensureAuthSession();
        const joined = await dbService.joinStrategyMatch(joinPayload);
        if (active && joined) {
          if (joined.status === 'finished') {
            try { sessionStorage.removeItem(onlineSessionKey); } catch (_e) {}
          }
          setOnlineMatch(joined);
        }
      } catch (err) {
        if (!requestedRoomCode) {
          try { sessionStorage.removeItem(onlineSessionKey); } catch (_e) {}
        } else if (active) {
          toast.error(err?.message || 'Unable to join room.');
        }
      }
    };
    autoJoin();
    return () => { active = false; };
  }, [isPractice, playMode, requestedRoomCode, onlineMatch, onlineSessionKey, ensureAuthSession]);

  // Local AI turn execution
  useEffect(() => {
    if (playMode !== 'bot') return undefined;
    if (localState.status !== 'active' || localState.currentTurn === 0) return undefined;

    botTimerRef.current = setTimeout(() => {
      setLocalState((prev) => {
        if (prev.status !== 'active' || prev.currentTurn === 0) return prev;
        const botAction = chooseStrategyBotAction(prev, prev.currentTurn, difficulty);
        if (!botAction) return prev;
        try {
          const actorIdx = prev.currentTurn;
          const actorColor = prev.players[actorIdx]?.color;
          const next = variant === 'crownlock'
            ? applyCrownlockAction(prev, actorIdx, botAction, Date.now())
            : applyPathlockAction(prev, actorIdx, botAction, Date.now());
          setMoveLog((logs) => [
            ...logs,
            { color: actorColor, notation: formatNotation(botAction, prev.boardSize || cfg.boardSize) }
          ]);
          if (botAction.type === 'barricade') soundEngine.playPlaceDigit();
          else soundEngine.playClick();
          if (next.status === 'finished') soundEngine.playBoxComplete();
          return next;
        } catch (_err) {
          return prev;
        }
      });
    }, 360);

    return () => {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
    };
  }, [playMode, localState, difficulty, variant]);

  // Submit final match result on completion (Tournament auto-submit, Practice optional save)
  useEffect(() => {
    if (engineState.status !== 'finished' || isSubmittingRef.current || resultSaved) return;
    if (!isPractice && (!onlineMatch || !studentId)) return;

    if (!isPractice) {
      isSubmittingRef.current = true;
      try {
        localStorage.removeItem(`started_${id}_${studentId}`);
      } catch (_e) {}

      // Submit only authoritative match identifier; server computes winner, outcome, walls & score.
      dbService.saveResult(id, {
        studentId,
        matchId: onlineMatch.matchId
      }).then(() => {
        setResultSaved(true);
        setTimeout(() => navigate(`/leaderboard/${id}`), 2500);
      }).catch((err) => {
        setSaveError(err?.message || 'Failed to record tournament result.');
      });
    }
  }, [
    engineState.status, resultSaved, isPractice, onlineMatch, studentId, id, navigate
  ]);

  // Anti-cheat for graded tournament matches
  useAntiCheat(() => {
    if (!isPractice && engineState.status !== 'finished' && !isSubmittingRef.current && studentId) {
      isSubmittingRef.current = true;
      try {
        localStorage.removeItem(`started_${id}_${studentId}`);
      } catch (_e) {}
      const elapsedSec = Math.max(1, Math.round((Date.now() - matchStartMsRef.current) / 1000));
      dbService.saveResult(id, {
        studentId,
        matchId: onlineMatch?.matchId,
        abandoned: true,
        score: 0,
        displayScore: 0,
        accuracy: 0,
        progress: 0,
        timeElapsed: elapsedSec,
        wpm: 0
      }).finally(() => {
        navigate(`/leaderboard/${id}`);
      });
    }
  }, isPractice);

  // Move / Wall handlers
  const handleAction = async (action) => {
    if (!canInteract) return;

    if (!isServerBacked) {
      try {
        const actorIdx = localState.currentTurn;
        const actorColor = localState.players[actorIdx]?.color;
        const next = variant === 'crownlock'
          ? applyCrownlockAction(localState, actorIdx, action, Date.now())
          : applyPathlockAction(localState, actorIdx, action, Date.now());
        setLocalState(next);
        setMoveLog((logs) => [
          ...logs,
          { color: actorColor, notation: formatNotation(action, localState.boardSize || cfg.boardSize) }
        ]);
        if (action.type === 'barricade') soundEngine.playPlaceDigit();
        else soundEngine.playClick();
        if (next.status === 'finished') soundEngine.playBoxComplete();
      } catch (err) {
        toast.error(err?.message || 'Illegal move.');
      }
      return;
    }

    if (!onlineMatch?.matchId) return;
    setActionPending(true);
    try {
      const updated = await dbService.submitStrategyMove(onlineMatch.matchId, action);
      setOnlineMatch(updated);
      if (updated?.lastAction) {
        setMoveLog((logs) => [
          ...logs,
          {
            color: engineState.players[engineState.currentTurn]?.color,
            notation: formatNotation(action, engineState.boardSize || cfg.boardSize)
          }
        ]);
      }
      if (action.type === 'barricade') soundEngine.playPlaceDigit();
      else soundEngine.playClick();
      if (updated.status === 'finished') soundEngine.playBoxComplete();
    } catch (err) {
      toast.error(err?.message || 'Move rejected by server.');
    } finally {
      setActionPending(false);
    }
  };

  const handleRestartLocal = (nextMode = playMode, nextTimeSec = turnTimeSec) => {
    if (botTimerRef.current) clearTimeout(botTimerRef.current);
    try { sessionStorage.removeItem(onlineSessionKey); } catch (_e) {}
    setOnlineMatch(null);
    setResultSaved(false);
    setSaveError('');
    setMoveLog([]);
    matchStartMsRef.current = Date.now();
    setLocalState(createInitialState(variant, nextTimeSec));
    setPlayMode(nextMode);
  };

  const handleModeSwitch = (targetMode) => {
    if (!isPractice) return;
    if (targetMode === 'online') {
      if (botTimerRef.current) clearTimeout(botTimerRef.current);
      setPlayMode('online');
      setOnlineMatch(null);
    } else {
      handleRestartLocal(targetMode, turnTimeSec);
    }
  };

  const handleCreateOnlineRoom = async () => {
    setActionPending(true);
    try {
      await ensureAuthSession();
      const created = await dbService.createStrategyMatch({
        gameType: variant,
        mode: 'online',
        fillWithBots: false,
        botDifficulty: difficulty,
        turnTimeSec
      });
      setOnlineMatch(created);
      toast.success(`Room ${created.roomCode} created!`);
    } catch (err) {
      toast.error(err?.message || 'Failed to create online room.');
    } finally {
      setActionPending(false);
    }
  };

  const handleJoinRoom = async ({ matchId, roomCode }) => {
    const code = roomCode ? String(roomCode).trim().toUpperCase() : undefined;
    if (!matchId && !code) {
      toast.error('Enter a room code first.');
      return;
    }
    setActionPending(true);
    try {
      await ensureAuthSession();
      const joined = await dbService.joinStrategyMatch({ matchId, roomCode: code });
      setOnlineMatch(joined);
      setRoomCodeInput('');
    } catch (err) {
      toast.error(err?.message || 'Could not join room.');
    } finally {
      setActionPending(false);
    }
  };

  const handleStartWithBots = async () => {
    if (!onlineMatch?.matchId) return;
    setActionPending(true);
    try {
      const started = await dbService.startStrategyMatch(onlineMatch.matchId);
      setOnlineMatch(started);
      matchStartMsRef.current = Date.now();
    } catch (err) {
      toast.error(err?.message || 'Unable to start match.');
    } finally {
      setActionPending(false);
    }
  };

  const handleOpenResign = () => {
    resignModalOpenedAtRef.current = Date.now();
    setShowResignConfirm(true);
  };

  const handleCloseResign = () => {
    const openedAt = resignModalOpenedAtRef.current;
    resignModalOpenedAtRef.current = null;
    if (!isServerBacked && openedAt && localState.status === 'active') {
      const pausedDelta = Math.max(0, Date.now() - openedAt);
      setLocalState((prev) => ({
        ...prev,
        turnStartedAtMs: (Number(prev.turnStartedAtMs) || Date.now()) + pausedDelta
      }));
      setNowMs(Date.now());
    }
    setShowResignConfirm(false);
  };

  const handleResignConfirm = async () => {
    resignModalOpenedAtRef.current = null;
    setShowResignConfirm(false);
    if (!isServerBacked) {
      setLocalState((prev) => {
        if (prev.status !== 'active') return prev;
        const targetSeat = playMode === 'bot' ? 0 : prev.currentTurn;
        return variant === 'crownlock'
          ? eliminateCrownlockPlayer(prev, targetSeat, 'resigned', Date.now())
          : resignPathlockPlayer(prev, targetSeat, Date.now());
      });
      return;
    }
    if (!onlineMatch?.matchId) return;
    setActionPending(true);
    try {
      const updated = await dbService.resignStrategyMatch(onlineMatch.matchId);
      setOnlineMatch(updated);
    } catch (err) {
      toast.error(err?.message || 'Unable to resign.');
    } finally {
      setActionPending(false);
    }
  };

  const handleClaimTimeout = async () => {
    if (!onlineMatch?.matchId) return;
    setActionPending(true);
    try {
      const updated = await dbService.claimStrategyTimeout(onlineMatch.matchId);
      setOnlineMatch(updated);
    } catch (err) {
      toast.error(err?.message || 'Timeout could not be claimed yet.');
    } finally {
      setActionPending(false);
    }
  };

  const handleSavePracticeResult = async () => {
    if (!isPractice || resultSaved) return;
    try {
      await ensureAuthSession();
      const seatIdx = mySeatIndex >= 0 ? mySeatIndex : 0;
      const won = engineState.winnerIndex === seatIdx;
      const myPlayer = engineState.players[seatIdx];
      const usedWalls = cfg.barricadesPerPlayer - (myPlayer?.barricadesRemaining ?? cfg.barricadesPerPlayer);
      const elapsedSec = Math.max(1, Math.round((Date.now() - matchStartMsRef.current) / 1000));
      const base = variant === 'crownlock' ? 1400 : 1000;
      const diffB = difficulty === 'hard' ? 200 : difficulty === 'medium' ? 100 : 0;
      const score = won ? base + diffB + ((cfg.barricadesPerPlayer - usedWalls) * 15) + Math.max(0, 300 - elapsedSec) : 120;

      await dbService.saveResult(`practice-${variant}`, {
        studentId: localStorage.getItem('studentId'),
        score,
        displayScore: score,
        accuracy: won ? Math.min(100, 80 + ((cfg.barricadesPerPlayer - usedWalls) * 2)) : 50,
        progress: won ? 100 : 50,
        timeElapsed: elapsedSec,
        won,
        barricadesUsed: usedWalls,
        difficulty,
        wpm: 0
      });
      setResultSaved(true);
      toast.success('Practice score recorded to your history!');
    } catch (err) {
      toast.error(err?.message || 'Could not save practice score.');
    }
  };

  const copyRoomCode = () => {
    if (!onlineMatch?.roomCode) return;
    navigator.clipboard?.writeText(onlineMatch.roomCode).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }).catch(() => {});
  };

  const effectiveMoves = useMemo(() => {
    if (isServerBacked && Array.isArray(onlineMatch?.moveHistory) && onlineMatch.moveHistory.length > 0) {
      return onlineMatch.moveHistory;
    }
    return moveLog;
  }, [isServerBacked, onlineMatch?.moveHistory, moveLog]);

  const moveRows = useMemo(() => buildMoveHistoryFromState(effectiveMoves), [effectiveMoves]);

  if (loading) {
    return (
      <div className="container" style={{ maxWidth: '980px', padding: '3rem 1rem' }}>
        <SkeletonCardGrid count={2} minWidth="280px" />
      </div>
    );
  }

  if (!isPractice && !onlineMatch) {
    return (
      <div className="container" style={{ maxWidth: '540px', padding: '3rem 1rem' }}>
        <Card className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.6rem', color: 'var(--danger)' }}>
            Could Not Start Strategy Match
          </h2>
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1.25rem', lineHeight: 1.55 }}>
            {matchError || 'The server-backed tournament session did not initialize. Please try again or return to your dashboard.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Button type="button" variant="primary" onClick={() => setBootTick((n) => n + 1)}>
              <RefreshCw size={15} /> Retry Match
            </Button>
            <Button type="button" variant="secondary" onClick={() => navigate('/dashboard')}>
              Back to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const winnerSeat = engineState.winnerIndex !== null && engineState.winnerIndex !== undefined
    ? seats[engineState.winnerIndex]
    : null;
  const elapsedThisTurn = engineState.status === 'active'
    ? Math.max(0, nowMs - (Number(engineState.turnStartedAtMs) || nowMs))
    : 0;
  const isLobbyView = playMode === 'online' && (!onlineMatch || onlineMatch.status === 'waiting');

  return (
    <div className="container" style={{ maxWidth: '1060px', margin: '0 auto', padding: isLobbyView ? '0.75rem 1rem' : '0.25rem 0.75rem' }}>
      {/* Slim Top Mode Strip ONLY when browsing/waiting in Online Lobby */}
      {isLobbyView && (
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.45rem',
          marginBottom: '0.75rem',
          padding: '0.35rem 0.55rem',
          borderRadius: '10px',
          background: 'var(--surface)',
          border: '1px solid var(--border-subtle)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Back to Strategy Hub"
              onClick={() => navigate('/strategy')}
              style={{ padding: '0.35rem 0.5rem' }}
            >
              <ArrowLeft size={15} />
            </Button>
            {[
              { id: 'bot', label: 'AI', icon: Cpu },
              { id: 'local', label: variant === 'crownlock' ? '4P' : '2P', icon: Users },
              { id: 'online', label: 'Online', icon: Globe }
            ].map((m) => {
              const Icon = m.icon;
              return (
                <Button
                  key={m.id}
                  type="button"
                  size="sm"
                  variant={playMode === m.id ? 'primary' : 'secondary'}
                  onClick={() => handleModeSwitch(m.id)}
                  style={{ padding: '0.32rem 0.6rem' }}
                >
                  <Icon size={13} /> {m.label}
                </Button>
              );
            })}
          </div>
        </div>
      )}

      {/* Online Multiplayer Lobby View */}
      {playMode === 'online' && !onlineMatch && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.25rem', marginBottom: '1.5rem' }}>
          <Card className="glass-panel" style={{ padding: '1.5rem' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: '800', marginBottom: '0.5rem' }}>
              Host Online Match
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '1rem', lineHeight: 1.55 }}>
              Create a server-validated {variant === 'crownlock' ? '4-player CROWNLOCK' : '2-player PATHLOCK'} room and share the 6-character code, or start early with AI bots filling empty seats.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <label htmlFor="strategy-clock-select" style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
                Clock per player:
              </label>
              <select
                id="strategy-clock-select"
                value={turnTimeSec}
                onChange={(e) => setTurnTimeSec(Number(e.target.value))}
                className="input-field"
                style={{ width: 'auto', minWidth: '120px', padding: '0.4rem 0.65rem' }}
              >
                <option value={90}>1m 30s</option>
                <option value={180}>3m 00s</option>
                <option value={300}>5m 00s</option>
              </select>
            </div>
            <Button type="button" variant="primary" disabled={actionPending} onClick={handleCreateOnlineRoom} style={{ width: '100%' }}>
              <Globe size={16} /> Create Online Room
            </Button>
          </Card>

          <Card className="glass-panel" style={{ padding: '1.5rem' }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: '800', marginBottom: '0.5rem' }}>
              Join by Room Code
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleJoinRoom({ roomCode: roomCodeInput });
              }}
              style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}
            >
              <Input
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="e.g. X7K9P2"
                maxLength={8}
                aria-label="Room Code"
                style={{ fontFamily: 'var(--font-mono)', fontWeight: '700', letterSpacing: '0.1em' }}
              />
              <Button type="submit" variant="primary" disabled={actionPending}>
                <LogIn size={15} /> Join
              </Button>
            </form>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                Open {variant.toUpperCase()} Rooms
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={fetchOpenRooms} disabled={roomsLoading}>
                <RefreshCw size={13} /> Refresh
              </Button>
            </div>

            {myActiveMatches.length > 0 && (
              <div style={{ marginBottom: '0.9rem' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--brand-primary)', marginBottom: '0.45rem' }}>
                  Reconnect to Your Active Match
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {myActiveMatches.map((m) => (
                    <div
                      key={m.matchId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '10px',
                        border: '1px solid var(--brand-primary)',
                        background: 'var(--brand-primary-subtle)'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '0.86rem' }}>Room {m.roomCode}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                          {m.status === 'active' ? `In Progress · Turn ${(m.turnNumber || 1)}` : 'Waiting for players'}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={actionPending}
                        onClick={() => handleJoinRoom({ matchId: m.matchId })}
                      >
                        Rejoin
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {openRooms.length === 0 ? (
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '0.75rem', borderRadius: '10px', background: 'var(--surface-muted)' }}>
                {roomsLoading ? 'Loading open rooms...' : 'No waiting rooms right now. Create one or invite friends!'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '220px', overflowY: 'auto' }}>
                {openRooms.map((room) => {
                  const filled = (room.seats || []).filter((s) => s.uid).length;
                  return (
                    <div
                      key={room.matchId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '10px',
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--surface-raised)'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: '700', fontSize: '0.88rem' }}>{room.hostName || 'Player'}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                          Code: {room.roomCode} · {filled}/{room.maxPlayers} joined
                        </div>
                      </div>
                      <Button type="button" size="sm" variant="primary" disabled={actionPending} onClick={() => handleJoinRoom({ matchId: room.matchId })}>
                        Join
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Waiting Room Staging Banner */}
      {playMode === 'online' && onlineMatch && onlineMatch.status === 'waiting' && (
        <Card className="glass-panel" style={{ padding: '1.5rem', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--primary-text)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Waiting for Players ({onlineMatch.seats.filter((s) => s.uid).length}/{onlineMatch.maxPlayers})
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.4rem', fontWeight: '800', fontFamily: 'var(--font-mono)', letterSpacing: '0.12em' }}>
                  {onlineMatch.roomCode}
                </span>
                <Button type="button" size="sm" variant="secondary" onClick={copyRoomCode}>
                  {copiedCode ? <Check size={14} /> : <Copy size={14} />} {copiedCode ? 'Copied' : 'Copy Code'}
                </Button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {onlineMatch.hostUid === myUid && (
                <Button type="button" variant="primary" disabled={actionPending} onClick={handleStartWithBots}>
                  <Play size={15} /> Start Now (Fill Empty Seats with AI)
                </Button>
              )}
              <Button type="button" variant="secondary" onClick={() => setOnlineMatch(null)}>
                Leave Lobby
              </Button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem', marginTop: '1rem' }}>
            {onlineMatch.seats.map((seat) => {
              const t = PLAYER_THEME[seat.color] || PLAYER_THEME.indigo;
              return (
                <div
                  key={seat.index}
                  style={{
                    padding: '0.65rem 0.75rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-subtle)',
                    background: seat.uid ? t.bg : 'var(--surface-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.55rem'
                  }}
                >
                  <span style={{ width: 14, height: 14, borderRadius: '50%', background: t.hex, flexShrink: 0 }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {seat.displayName || 'Open Seat...'}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{seat.label}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Active / Finished Strategy Arena Layout (Pure Board Stage + Right Sidebar) */}
      {!isLobbyView && (
        <StrategyBoard
          state={engineState}
          legalMoves={legalMoves}
          canInteract={canInteract}
          topEdgeStrip={variant === 'pathlock' ? (
            <StrategyEdgePlayerBar
              player={engineState.players[1]}
              seat={seats[1]}
              isTurn={engineState.status === 'active' && engineState.currentTurn === 1}
              isWinner={engineState.status === 'finished' && engineState.winnerIndex === 1}
              isMe={mySeatIndex === 1}
              elapsedThisTurn={elapsedThisTurn}
            />
          ) : null}
          bottomEdgeStrip={variant === 'pathlock' ? (
            <StrategyEdgePlayerBar
              player={engineState.players[0]}
              seat={seats[0]}
              isTurn={engineState.status === 'active' && engineState.currentTurn === 0}
              isWinner={engineState.status === 'finished' && engineState.winnerIndex === 0}
              isMe={mySeatIndex === 0}
              elapsedThisTurn={elapsedThisTurn}
            />
          ) : null}
          validateBarricadeFn={validateBarricadeFn}
          onSelectMove={(r, c) => handleAction({ type: 'move', r, c })}
          onSelectBarricade={(cand) => handleAction({ type: 'barricade', ...cand })}
          onInvalidDrop={() => toast.error('Blocked or cuts off path')}
          renderSidebar={({ wallRack }) => (
            <>
              {/* Top Mini Toolbar inside Sidebar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={isPractice ? 'Back' : 'Dashboard'}
                    onClick={() => navigate(isPractice ? '/strategy' : '/dashboard')}
                    style={{ padding: '0.28rem 0.45rem' }}
                  >
                    <ArrowLeft size={14} />
                  </Button>
                  {isPractice && playMode !== 'online' && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="Reset"
                      onClick={() => handleRestartLocal(playMode, turnTimeSec)}
                      style={{ padding: '0.28rem 0.45rem' }}
                    >
                      <RotateCcw size={14} />
                    </Button>
                  )}
                </div>

                {isPractice && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                    {[
                      { id: 'bot', label: 'AI', icon: Cpu },
                      { id: 'local', label: variant === 'crownlock' ? '4P' : '2P', icon: Users },
                      { id: 'online', label: 'Online', icon: Globe }
                    ].map((m) => {
                      const Icon = m.icon;
                      return (
                        <Button
                          key={m.id}
                          type="button"
                          size="sm"
                          variant={playMode === m.id ? 'primary' : 'secondary'}
                          onClick={() => handleModeSwitch(m.id)}
                          style={{ padding: '0.25rem 0.45rem', fontSize: '0.72rem' }}
                        >
                          <Icon size={12} /> {m.label}
                        </Button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Difficulty pills row when Vs AI */}
              {isPractice && playMode === 'bot' && (
                <div style={{ display: 'flex', gap: '0.25rem' }}>
                  {['easy', 'medium', 'hard'].map((lvl) => (
                    <Button
                      key={lvl}
                      type="button"
                      size="sm"
                      variant={difficulty === lvl ? 'primary' : 'secondary'}
                      onClick={() => {
                        setDifficulty(lvl);
                        handleRestartLocal('bot', turnTimeSec);
                      }}
                      style={{ flex: 1, padding: '0.22rem 0.35rem', fontSize: '0.72rem', textTransform: 'capitalize' }}
                    >
                      {lvl === 'medium' ? 'Med' : lvl}
                    </Button>
                  ))}
                </div>
              )}

              {/* Wall Lines Rack (10 fading dots + line-only handles) */}
              {wallRack && (
                <div style={{
                  padding: '0.4rem 0.55rem',
                  borderRadius: '10px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)'
                }}>
                  {wallRack}
                </div>
              )}

              {/* Compact Move History (Desktop) */}
              <div className="strategy-moves-box" aria-label="Moves">
                {moveRows.length === 0 ? (
                  <div style={{ color: 'var(--text-tertiary)', textAlign: 'center', padding: '0.35rem 0' }}>
                    —
                  </div>
                ) : (
                  moveRows.map((row) => (
                    <div key={row.num} style={{ display: 'grid', gridTemplateColumns: '26px 1fr 1fr', gap: '0.35rem', padding: '0.15rem 0.25rem' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>{row.num}.</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--text-primary)' }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: (PLAYER_THEME[row.first.color] || PLAYER_THEME.indigo).hex }} />
                        {row.first.notation}
                      </span>
                      {row.second ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: 'var(--text-primary)' }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: (PLAYER_THEME[row.second.color] || PLAYER_THEME.indigo).hex }} />
                          {row.second.notation}
                        </span>
                      ) : <span />}
                    </div>
                  ))
                )}
              </div>

              {/* Finished Match Compact Banner */}
              {engineState.status === 'finished' && (
                <div style={{
                  padding: '0.6rem',
                  borderRadius: '10px',
                  background: 'var(--primary-subtle)',
                  border: '1px solid var(--primary-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: '800', fontSize: '0.88rem' }}>
                    <Trophy size={16} color="var(--gold)" />
                    <span>{winnerSeat?.displayName || winnerSeat?.label || 'Winner'}</span>
                  </div>
                  {saveError && <div style={{ fontSize: '0.72rem', color: 'var(--danger)' }}>{saveError}</div>}
                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    {isPractice && playMode !== 'local' && !resultSaved && (
                      <Button type="button" variant="primary" size="sm" onClick={handleSavePracticeResult} style={{ flex: 1 }}>
                        Save Score
                      </Button>
                    )}
                    {isPractice && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleRestartLocal(playMode === 'online' ? 'online' : playMode, turnTimeSec)}
                        style={{ flex: 1 }}
                      >
                        <RotateCcw size={13} /> {playMode === 'online' ? 'Lobby' : 'Rematch'}
                      </Button>
                    )}
                    {!isPractice && (
                      <Button type="button" variant="primary" size="sm" onClick={() => navigate(`/leaderboard/${id}`)} style={{ flex: 1 }}>
                        Standings
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {/* Bottom Player Cards (CROWNLOCK 4P) + Pinned Resign */}
              <div style={{ marginTop: 'auto' }}>
                <StrategyMatchHUD
                  state={engineState}
                  seats={seats}
                  mySeatIndex={mySeatIndex}
                  nowMs={nowMs}
                  isOnline={playMode === 'online'}
                  disconnectGraceMs={onlineMatch?.disconnectGraceMs || 90000}
                  actionPending={actionPending}
                  showPlayerGrid={variant === 'crownlock'}
                  onResign={handleOpenResign}
                  onClaimTimeout={handleClaimTimeout}
                />
              </div>
            </>
          )}
        />
      )}

      <ConfirmModal
        isOpen={showResignConfirm}
        onClose={handleCloseResign}
        onConfirm={handleResignConfirm}
        title="Resign Strategy Match?"
        message={
          variant === 'crownlock'
            ? 'Your pawn will be removed from the board and the remaining players will continue competing for the Crown.'
            : 'Your opponent will immediately win this match.'
        }
        confirmText="Resign Match"
        cancelText="Continue Playing"
        variant="danger"
      />
    </div>
  );
};

export default StrategyMatchController;
