import React, { useEffect, useState, lazy, Suspense } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { dbService, authService } from '../services/db';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import { AlertModal } from '../components/ui/Modal';
import { SkeletonCardGrid } from '../components/ui/Skeleton';
import { Lock, Clock, Maximize2, Minimize2, ShieldAlert, Info } from 'lucide-react';
import { TYPING_DRILL_PRESETS, parseDrillParams } from '../utils/typingDrills';

const CompetitionArena = lazy(() => import('./CompetitionArena'));
const BlindTypingArena = lazy(() => import('./BlindTypingArena'));
const QuizArena = lazy(() => import('./QuizArena'));
const MultiPuzzleArena = lazy(() => import('./MultiPuzzleArena'));
const MapArena = lazy(() => import('./MapArena'));
const CrosswordArena = lazy(() => import('./CrosswordArena'));
const PathlockArena = lazy(() => import('./PathlockArena'));
const CrownlockArena = lazy(() => import('./CrownlockArena'));

const ArenaRouter = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [drillMinutes, setDrillMinutes] = useState(() => parseDrillParams(id, searchParams));
  const [gameType, setGameType] = useState(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [tournamentName, setTournamentName] = useState('Tournament');
  const [tournamentObj, setTournamentObj] = useState(null);
  const [isCodeLocked, setIsCodeLocked] = useState(false);
  const [unlockTick, setUnlockTick] = useState(0);
  const [isRetakeEntry, setIsRetakeEntry] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [accessCodeError, setAccessCodeError] = useState('');
  const [routeModal, setRouteModal] = useState(null);
  const [isStarting, setIsStarting] = useState(false);
  const [attemptInfo, setAttemptInfo] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(() => {
    return !!(
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement
    );
  });
  const [everEnteredFullscreen, setEverEnteredFullscreen] = useState(false);
  
  const studentId = localStorage.getItem('studentId');
  const antiCheatKey = `started_${id}_${studentId}`;
  const isPractice = id?.startsWith('practice-');
  const isMobileDevice = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  const togglePracticeFullscreen = async () => {
    try {
      if (!isFullscreen) {
        const el = document.documentElement;
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
        else if (el.msRequestFullscreen) await el.msRequestFullscreen();
      } else {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
        else if (document.msExitFullscreen) await document.msExitFullscreen();
      }
    } catch (e) {
      console.warn("Fullscreen toggle error", e);
    }
  };

  useEffect(() => {
    if (!isPractice && hasStarted && attemptInfo?.attemptId) {
      try {
        sessionStorage.setItem('omni_active_attempt', JSON.stringify({
          competitionId: id,
          attemptId: attemptInfo.attemptId
        }));
      } catch (_e) {}
    } else {
      try {
        sessionStorage.removeItem('omni_active_attempt');
      } catch (_e) {}
    }
    return () => {
      try {
        sessionStorage.removeItem('omni_active_attempt');
      } catch (_e) {}
    };
  }, [id, isPractice, hasStarted, attemptInfo?.attemptId]);

  useEffect(() => {
    if (!isPractice && !isMobileDevice && everEnteredFullscreen && !isFullscreen && hasStarted && attemptInfo?.attemptId) {
      dbService.logTournamentEvent(id, attemptInfo.attemptId, 'fullscreen_exit').catch(() => {});
    }
  }, [id, isPractice, isMobileDevice, everEnteredFullscreen, isFullscreen, hasStarted, attemptInfo?.attemptId]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFs = !!(
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.mozFullScreenElement ||
        document.msFullscreenElement
      );
      
      setIsFullscreen(isFs);
      if (isFs) setEverEnteredFullscreen(true);
    };
    
    const events = ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'];
    events.forEach(event => document.addEventListener(event, handleFullscreenChange));
    
    // Set initial state
    handleFullscreenChange();
    
    return () => {
      events.forEach(event => document.removeEventListener(event, handleFullscreenChange));
    };
  }, []);

  useEffect(() => {
    if (!isPractice && hasStarted && attemptInfo?.attemptId) {
      try {
        sessionStorage.setItem('omni_active_attempt', JSON.stringify({
          competitionId: id,
          attemptId: attemptInfo.attemptId
        }));
      } catch (_e) {}
    } else {
      try {
        sessionStorage.removeItem('omni_active_attempt');
      } catch (_e) {}
    }
    return () => {
      try {
        sessionStorage.removeItem('omni_active_attempt');
      } catch (_e) {}
    };
  }, [id, isPractice, hasStarted, attemptInfo?.attemptId]);

  useEffect(() => {
    if (!isPractice && !isMobileDevice && everEnteredFullscreen && !isFullscreen && hasStarted && attemptInfo?.attemptId) {
      dbService.logTournamentEvent(id, attemptInfo.attemptId, 'fullscreen_exit').catch(() => {});
    }
  }, [id, isPractice, isMobileDevice, everEnteredFullscreen, isFullscreen, hasStarted, attemptInfo?.attemptId]);

  useEffect(() => {
    const fetchTournament = async () => {
      if (id.startsWith('practice-')) {
        if (id.startsWith('practice-quiz')) {
          setTournamentName('General Knowledge Quiz');
          setGameType('quiz');
        } else if (id.startsWith('practice-nonogram')) {
          setTournamentName('Nonogram Logic Puzzle');
          setGameType('nonogram');
        } else if (id.startsWith('practice-shikaku')) {
          setTournamentName('Shikaku Area Division');
          setGameType('shikaku');
        } else if (id.startsWith('practice-sudoku')) {
          setTournamentName('Sudoku Number Grid');
          setGameType('sudoku');
        } else if (id.startsWith('practice-map')) {
          setTournamentName('World Geography Study Arena');
          setGameType('map');
        } else if (id.startsWith('practice-crossword')) {
          setTournamentName('Crossword Word Discovery');
          setGameType('crossword');
        } else if (id.startsWith('practice-pathlock')) {
          setTournamentName('PATHLOCK Strategy Duel (9×9)');
          setGameType('pathlock');
        } else if (id.startsWith('practice-crownlock')) {
          setTournamentName('CROWNLOCK 4-Player Crown (11×11)');
          setGameType('crownlock');
        } else {
          const lang = id.replace('practice-', '').replace(/-[0-9]+m$/, '').replace(/-free$/, '');
          const langTitle = lang.charAt(0).toUpperCase() + lang.slice(1);
          setTournamentName(`${langTitle} Typing Practice Drill`);
          setGameType('typing');
        }
        setHasStarted(true);
        return;
      }
      
      const t = await dbService.getTournament(id);
      if (t) {
        setTournamentObj(t);
        setGameType(t.gameType || 'typing');
        setTournamentName(t.name);

        if (t.isPrivate) {
          const isAdmin = await authService.refreshAdminClaim();
          const hasAccess = isAdmin || await dbService.checkPrivateAccess(id);

          if (!hasAccess) {
            setIsCodeLocked(true);
            return;
          }
        }

        // S-14 fix: Enforce tournament time window
        if (!id.startsWith('practice-') && t.startTime && t.endTime) {
          const now = new Date();
          const start = new Date(t.startTime);
          const end = new Date(t.endTime);
          if (now < start) {
            setRouteModal({
              title: "Tournament Not Started",
              message: `This tournament has not started yet. Starts on: ${start.toLocaleString()}`,
              buttonText: "Back to Dashboard",
              onConfirm: () => navigate('/dashboard')
            });
            return;
          }
          if (now > end) {
            setRouteModal({
              title: "Tournament Concluded",
              message: `This tournament has already ended on: ${end.toLocaleString()}`,
              buttonText: "View Leaderboard",
              onConfirm: () => navigate(`/leaderboard/${id}`)
            });
            return;
          }
        }
      } else {
        navigate('/dashboard');
        return;
      }

      if (!isPractice && !studentId) {
        setRouteModal({
          title: "Entry Required",
          message: "Please enter your contestant name or sign in on the homepage before joining a live tournament.",
          buttonText: "Go to Home",
          onConfirm: () => navigate('/')
        });
        return;
      }

      if (studentId && !id.startsWith('practice-')) {
        const isRetakeAllowed = t.allowedRetakes && Array.isArray(t.allowedRetakes) && t.allowedRetakes.includes(studentId);
        
        if (isRetakeAllowed) {
          // Admin granted candidate another chance: clear local lockout and defer consume until match start
          localStorage.removeItem(antiCheatKey);
          setIsRetakeEntry(true);
        } else {
          setIsRetakeEntry(false);
          const participated = await dbService.hasParticipated(id, studentId, {
            skipLeaderboard: Boolean(t.hideLeaderboard || t.typingMode === 'blind')
          });
          if (participated) {
            localStorage.removeItem(antiCheatKey);
            const isBlind = t.typingMode === 'blind';
            setRouteModal({
              title: "Already Participated",
              message: "You have already participated in this tournament! You can only play once.",
              buttonText: isBlind ? "Return to Dashboard" : "View Leaderboard",
              onConfirm: () => navigate(isBlind ? '/dashboard' : `/leaderboard/${id}`)
            });
            return;
          }
          
          if (localStorage.getItem(antiCheatKey)) {
            localStorage.removeItem(antiCheatKey);
            const isBlind = t.typingMode === 'blind';
            // Auto-submit 0 score so hasParticipated becomes true for future
            await dbService.saveResult(id, {
              studentId,
              score: 0,
              displayScore: 0,
              accuracy: 0,
              progress: 0,
              wpm: 0,
              abandoned: true,
              timestamp: new Date().toISOString()
            });
            setRouteModal({
              title: "Attempt Voided",
              message: isBlind
                ? "You left the examination before finishing. Your attempt has been voided."
                : "You left the tournament before finishing. Your attempt is void and has been submitted with a score of 0.",
              buttonText: isBlind ? "Return to Dashboard" : "View Leaderboard",
              onConfirm: () => navigate(isBlind ? '/dashboard' : `/leaderboard/${id}`)
            });
            return;
          }
        }
      }
    };
    fetchTournament();
  }, [id, navigate, studentId, antiCheatKey, isPractice, unlockTick]);
  
  const handleUnlockCode = async (e) => {
    e.preventDefault();
    setAccessCodeError('');
    try {
      await dbService.joinTournamentByCode(accessCodeInput, id);
      setIsCodeLocked(false);
      setAccessCodeError('');
      setUnlockTick(t => t + 1);
    } catch (err) {
      setAccessCodeError(err?.message || 'Incorrect tournament code. Please check and try again.');
    }
  };

  const handleStart = async () => {
    if (isStarting) return;
    if (studentId && !isPractice) {
      setIsStarting(true);
      try {
        const started = await dbService.startTournamentAttempt(id);
        setAttemptInfo(started);
        setIsRetakeEntry(false);
        localStorage.setItem(antiCheatKey, 'true');
      } catch (err) {
        setIsStarting(false);
        setRouteModal({
          title: "Cannot Enter Match",
          message: err?.message || "Unable to start this tournament attempt.",
          buttonText: "Back to Dashboard",
          onConfirm: () => navigate('/dashboard')
        });
        return;
      }
      setIsStarting(false);
    }

    setHasStarted(true);

    // Request full screen asynchronously on desktop tournaments without blocking arena mount
    if (!isPractice) {
      try {
        const el = document.documentElement;
        if (el.requestFullscreen) {
          el.requestFullscreen().catch(() => {});
        } else if (el.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        } else if (el.msRequestFullscreen) {
          el.msRequestFullscreen();
        }
      } catch (_err) {
        // Non-blocking fallback when browser restricts fullscreen
      }
    }
  };

  if (isCodeLocked) {
    return (
      <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '70vh' }}>
        <Card style={{ padding: '2.5rem', textAlign: 'center', maxWidth: '480px', width: '100%' }}>
          <div style={{ display: 'inline-flex', padding: '1rem', background: 'rgba(99, 102, 241, 0.1)', borderRadius: '50%', marginBottom: '1.25rem' }}>
            <Lock size={32} color="var(--accent-primary)" />
          </div>
          <h2 style={{ fontSize: '1.75rem', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>Private Tournament</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.75rem', fontSize: '0.95rem' }}>
            <strong>{tournamentName}</strong> is private. Please enter the tournament code to proceed.
          </p>

          <form onSubmit={handleUnlockCode} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <Input 
              id="private-tournament-code"
              aria-label="Private tournament code"
              placeholder="ENTER TOURNAMENT CODE"
              value={accessCodeInput}
              onChange={e => { setAccessCodeInput(e.target.value.toUpperCase()); setAccessCodeError(''); }}
              style={{ fontFamily: 'monospace', fontSize: '1.2rem', textAlign: 'center', letterSpacing: '2px', textTransform: 'uppercase' }}
              error={accessCodeError}
              autoFocus
              required
            />
            <Button type="submit" style={{ width: '100%', padding: '0.85rem', fontSize: '1.1rem' }}>
              Unlock Tournament
            </Button>
            <button 
              type="button"
              onClick={() => navigate('/dashboard')}
              style={{ background: 'none', border: 'none', color: 'var(--text-tertiary)', marginTop: '0.5rem', cursor: 'pointer', textDecoration: 'underline' }}
            >
              Back to Dashboard
            </button>
          </form>
        </Card>
      </div>
    );
  }

  if (!gameType) {
    return (
      <div className="container" style={{ maxWidth: '520px', padding: '3rem 1rem' }}>
        <SkeletonCardGrid count={1} minWidth="280px" />
      </div>
    );
  }
  
  if (!hasStarted) {
    const isPractice = id.startsWith('practice-');
    const instructionsMap = {
      typing: 'Type the displayed passage accurately. Speed (Net WPM) and accuracy update in real time.',
      quiz: 'Answer each timed question before moving to the next. Once submitted, answers lock automatically.',
      map: 'Click directly on the interactive vector map or choose the matching region name for each prompt.',
      crossword: 'Select any cell or clue in the Across / Down list to navigate and fill intersecting words.',
      'logic-puzzle': 'Solve each grid using deduction rules. Completed puzzles auto-advance cleanly to the final round.',
      nonogram: 'Shade cells matching each row and column clue count.',
      shikaku: 'Divide the grid into non-overlapping rectangles matching each numbered area.',
      sudoku: 'Fill every row, column, and 3x3 box with digits 1–9 without repeating.',
      pathlock: 'Navigate your pawn to the opposite edge while using 10 tactical barricades. Every barricade must keep both paths open.',
      crownlock: 'Race 3 opponents to reach the central Crown first on an 11×11 board while blocking rival corridors legally.'
    };
    const arenaGuide = (gameType === 'typing' && tournamentObj?.typingMode === 'blind')
      ? 'This is a Blind Typing examination using your printed reference passage. Type accurately in the blank editor; no passage text or live speed feedback is shown on screen.'
      : (instructionsMap[gameType] || instructionsMap.typing);
    return (
      <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '72vh', padding: '1.5rem 1rem' }}>
        <Card style={{ padding: '2.25rem 1.75rem', textAlign: 'center', maxWidth: '520px', width: '100%', boxShadow: 'var(--shadow-md)' }}>
          <div style={{ marginBottom: '0.25rem' }}>
            <span className="badge-disc badge-disc-typing" style={{ marginBottom: '0.65rem' }}>
              {gameType === 'typing' && tournamentObj?.typingMode === 'blind' ? 'BLIND TYPING' : (gameType || 'competition').toUpperCase()}
            </span>
            <h1 className="page-title" style={{ fontSize: 'clamp(1.45rem, 3vw, 1.85rem)', marginTop: '0.35rem' }}>
              {tournamentName}
            </h1>
          </div>

          <div style={{
            padding: '0.95rem 1.1rem',
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            textAlign: 'left',
            fontSize: '0.88rem',
            color: 'var(--text-secondary)',
            display: 'flex',
            gap: '0.65rem',
            alignItems: 'flex-start',
            lineHeight: 1.5
          }}>
            <Info size={18} color="var(--primary-text)" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong style={{ color: 'var(--text-primary)', display: 'block', marginBottom: '0.2rem' }}>How to Play</strong>
              {arenaGuide}
              {!isPractice && tournamentObj?.timeLimit > 0 && (
                <div style={{ marginTop: '0.35rem', color: 'var(--primary-text)', fontWeight: '600' }}>
                  Time Limit: {tournamentObj.timeLimit} minutes
                </div>
              )}
            </div>
          </div>

          {isPractice && gameType === 'typing' && (
            <div style={{ textAlign: 'left', background: 'var(--surface-2)', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Clock size={15} color="var(--primary)" /> Drill Duration:
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {TYPING_DRILL_PRESETS.map(preset => {
                  const isCurrent = drillMinutes === preset.durationMinutes;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isCurrent}
                      onClick={() => {
                        setDrillMinutes(preset.durationMinutes);
                        setSearchParams({ duration: preset.durationMinutes.toString() });
                      }}
                      style={{
                        padding: '0.38rem 0.68rem',
                        borderRadius: '8px',
                        fontSize: '0.8rem',
                        fontWeight: isCurrent ? '700' : '500',
                        background: isCurrent ? 'var(--primary-solid)' : 'var(--surface)',
                        color: isCurrent ? '#ffffff' : 'var(--text-secondary)',
                        border: isCurrent ? '1px solid var(--primary-solid)' : '1px solid var(--border)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem'
                      }}
                    >
                      <span>{preset.icon}</span> {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isPractice ? (
            <div style={{ padding: '0.85rem 1rem', background: 'color-mix(in srgb, var(--success) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--success) 28%, transparent)', borderRadius: '8px', color: 'var(--success)', fontSize: '0.86rem', textAlign: 'left', fontWeight: '500' }}>
              <strong>Practice Mode:</strong> No anti-cheat lockout applies. Experiment and train freely.
            </div>
          ) : (
            <div style={{ padding: '0.85rem 1rem', background: 'var(--warning-bg)', border: '1px solid var(--warning-border)', borderRadius: '8px', color: 'var(--warning)', fontSize: '0.85rem', textAlign: 'left', display: 'flex', gap: '0.55rem', alignItems: 'flex-start' }}>
              <ShieldAlert size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span><strong>Proctored Rules:</strong> Full screen is required on desktop. Clipboard actions, right-click, and DevTools shortcuts are blocked and logged; 3 tab/focus exits auto-submit your attempt.</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginTop: '0.25rem' }}>
            <Button onClick={handleStart} disabled={isStarting} size="lg" style={{ width: '100%' }}>
              {isStarting ? 'Starting Match...' : (isPractice ? 'Start Practice' : 'Enter Full Screen & Start')}
            </Button>
            <Button variant="secondary" onClick={() => navigate('/dashboard')} style={{ width: '100%' }}>
              Return to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const renderArena = () => {
    switch(gameType) {
      case 'quiz': return <QuizArena />;
      case 'map': return <MapArena />;
      case 'crossword': return <CrosswordArena />;
      case 'logic-puzzle':
      case 'nonogram': 
      case 'shikaku':
      case 'sudoku': return <MultiPuzzleArena />;
      case 'pathlock': return <PathlockArena />;
      case 'crownlock': return <CrownlockArena />;
      case 'typing':
      default:
        return tournamentObj?.typingMode === 'blind' && !isPractice
          ? <BlindTypingArena tournament={tournamentObj} attemptInfo={attemptInfo} />
          : <CompetitionArena attemptInfo={attemptInfo} />;
    }
  };

  return (
    <>
      {/* Full screen enforcement ONLY after browser has entered full screen on desktop */}
      {!isPractice && !isMobileDevice && everEnteredFullscreen && !isFullscreen && hasStarted && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'var(--bg-primary)',
          zIndex: 9999,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '2rem',
          textAlign: 'center'
        }}>
          <h2 style={{ color: 'var(--error)', fontSize: '2.5rem', marginBottom: '1rem' }}>WARNING!</h2>
          <p style={{ fontSize: '1.25rem', marginBottom: '2rem' }}>You have exited Full Screen mode. You must return to Full Screen to continue your test.</p>
          <Button onClick={async () => {
            try {
              const el = document.documentElement;
              if (el.requestFullscreen) {
                await el.requestFullscreen();
              } else if (el.webkitRequestFullscreen) {
                await el.webkitRequestFullscreen();
              } else if (el.msRequestFullscreen) {
                await el.msRequestFullscreen();
              }
            } catch (err) {}
          }} style={{ fontSize: '1.25rem', padding: '1rem 2rem' }}>
            Return to Full Screen
          </Button>
        </div>
      )}
      
      {/* Render the arena - hide only if user exited full screen after entering it */}
      <div
        className={!isPractice && hasStarted ? 'arena-proctored' : undefined}
        style={{ display: !isPractice && !isMobileDevice && everEnteredFullscreen && !isFullscreen && hasStarted ? 'none' : 'flex', width: '100%', flex: 1, flexDirection: 'column' }}
      >
        <Suspense fallback={<div className="container" style={{ maxWidth: '820px', padding: '3rem 1rem' }}><SkeletonCardGrid count={1} minWidth="280px" /></div>}>
          {renderArena()}
        </Suspense>
      </div>

      {/* Optional Full Screen Toggle for Practice Mode on desktop */}
      {isPractice && hasStarted && !isMobileDevice && !['pathlock', 'crownlock'].includes(gameType) && (
        <button
          onClick={togglePracticeFullscreen}
          className="arena-fullscreen-fab"
          style={{
            position: 'fixed',
            bottom: '1.25rem',
            right: '1.25rem',
            zIndex: 90,
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            color: 'var(--text-secondary)',
            borderRadius: '24px',
            padding: '0.45rem 0.85rem',
            fontSize: '0.8rem',
            fontWeight: '600',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            cursor: 'pointer',
            boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={e => {
            e.currentTarget.style.color = 'var(--text-primary)';
            e.currentTarget.style.borderColor = 'var(--primary)';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = 'var(--text-secondary)';
            e.currentTarget.style.borderColor = 'var(--border)';
          }}
          title={isFullscreen ? "Exit Full Screen" : "Enter Full Screen"}
          aria-label={isFullscreen ? "Exit Full Screen" : "Enter Full Screen"}
        >
          {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          <span>{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
        </button>
      )}

      {routeModal && (
        <AlertModal
          isOpen={true}
          title={routeModal.title}
          message={routeModal.message}
          buttonText={routeModal.buttonText || "Return to Dashboard"}
          onClose={() => {
            const cb = routeModal.onConfirm;
            setRouteModal(null);
            if (cb) cb();
          }}
        />
      )}
    </>
  );
};

export default ArenaRouter;
