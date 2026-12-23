import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { ConfirmModal } from '../components/ui/Modal';
import { SkeletonRows } from '../components/ui/Skeleton';
import { dbService } from '../services/db';
import { 
  generateCompetitionText, 
  getDrillInitialSections, 
  getNextDrillParagraph 
} from '../utils/textGenerator';
import { 
  TYPING_DRILL_PRESETS, 
  getDrillPreset, 
  parseDrillParams 
} from '../utils/typingDrills';
import { 
  Trophy, Clock, Target, Zap, Activity, CheckCircle2, 
  RotateCcw, ArrowRight, Sparkles, Flame, Award, Home 
} from 'lucide-react';
import { useAntiCheat } from '../hooks/useAntiCheat';
import soundEngine from '../utils/soundEffects';

const CompetitionArena = ({ attemptInfo = null }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const studentId = localStorage.getItem('studentId');
  const isPractice = id.startsWith('practice-');
  
  // Drill duration in minutes (1, 2, 5, 10, 15, 30, or 0 for untimed)
  const [drillMinutes, setDrillMinutes] = useState(() => parseDrillParams(id, searchParams));
  
  const [sections, setSections] = useState([]);
  const [currentSectionIdx, setCurrentSectionIdx] = useState(0);
  const [inputs, setInputs] = useState([]);
  const [timeLeft, setTimeLeft] = useState(null);
  const [totalTimeSecs, setTotalTimeSecs] = useState(null);
  const [isFocused, setIsFocused] = useState(true);
  
  // Stats
  const [startTime, setStartTime] = useState(null);
  const [endTime, setEndTime] = useState(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [completed, setCompleted] = useState(false);
  const [serverStats, setServerStats] = useState(null);
  const [saveError, setSaveError] = useState('');
  const [pendingLeavePath, setPendingLeavePath] = useState(null);
  const allowNavRef = useRef(false);
  
  const inputRef = useRef(null);
  const containerRef = useRef(null);
  const activeCharRef = useRef(null);
  const isSubmitting = useRef(false);
  const inputsRef = useRef([]);
  const startTimeRef = useRef(null);

  // Extract base language for practice mode
  const getPracticeLanguage = () => {
    if (!isPractice) return 'English';
    const clean = id.replace('practice-', '').replace(/-[0-9]+m$/, '').replace(/-free$/, '');
    if (clean.toLowerCase().includes('arabic')) return 'Arabic';
    if (clean.toLowerCase().includes('urdu')) return 'Urdu';
    return 'English';
  };

  const loadDrill = (mins) => {
    const lang = getPracticeLanguage();
    const duration = mins !== undefined ? mins : drillMinutes;
    setDrillMinutes(duration);

    // Initial sections buffer
    const initialSections = getDrillInitialSections(lang, duration);
    const blankInputs = Array(initialSections.length).fill('');
    setSections(initialSections);
    setInputs(blankInputs);
    inputsRef.current = blankInputs;
    setCurrentSectionIdx(0);

    const initialSecs = duration > 0 ? duration * 60 : null;
    setTimeLeft(initialSecs);
    setTotalTimeSecs(initialSecs);
    setStartTime(null);
    startTimeRef.current = null;
    setEndTime(null);
    setCompleted(false);
    setServerStats(null);
    isSubmitting.current = false;

    // Update URL query param cleanly without reloading
    if (duration > 0) {
      setSearchParams({ duration: duration.toString() });
    } else {
      setSearchParams({ duration: 'free' });
    }

    setTimeout(() => {
      inputRef.current?.focus();
      setIsFocused(true);
    }, 50);
  };

  useEffect(() => {
    if (!studentId && !isPractice) {
      navigate('/');
      return;
    }
    
    const initializeArena = async () => {
      if (isPractice) {
        const initialMins = parseDrillParams(id, searchParams);
        loadDrill(initialMins);
      } else {
        const tournament = await dbService.getTournament(id);
        let textSections = [];
        if (tournament && tournament.customText) {
          textSections = tournament.customText;
        } else if (tournament) {
          textSections = generateCompetitionText(tournament.type);
        } else {
          navigate('/dashboard');
          return;
        }
        
        if (tournament && tournament.timeLimit > 0) {
          const limitSecs = tournament.timeLimit * 60;
          setTimeLeft(limitSecs);
          setTotalTimeSecs(limitSecs);
        }
        if (attemptInfo?.startedAtMs) {
          startTimeRef.current = attemptInfo.startedAtMs;
          setStartTime(attemptInfo.startedAtMs);
        }
        setSections(textSections);
        const blank = Array(textSections.length).fill('');
        setInputs(blank);
        inputsRef.current = blank;
      }
    };
    
    initializeArena();
  }, [id, navigate, studentId]);

  // Auto-focus input when ready or when section changes
  useEffect(() => {
    if (sections.length > 0 && !completed) {
      inputRef.current?.focus();
      setIsFocused(true);
    }
  }, [sections, currentSectionIdx, completed]);

  // Global keydown listener so typing instantly focuses the input
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (completed || isSubmitting.current) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      if (e.key.length === 1 || e.key === 'Backspace') {
        inputRef.current?.focus();
        setIsFocused(true);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [completed]);

  const handleInput = (e) => {
    if (!startTimeRef.current) {
      const now = Date.now();
      startTimeRef.current = now;
      setStartTime(now);
      setNowTick(now);
    }
    soundEngine.playClick();
    const val = e.target.value;
    const currentTarget = sections[currentSectionIdx]?.text || '';
    
    // Prevent typing beyond the text length
    if (val.length > currentTarget.length) return;

    const newInputs = [...inputsRef.current];
    newInputs[currentSectionIdx] = val;
    inputsRef.current = newInputs;
    setInputs(newInputs);

    // Auto-advance if reached the end of the current text
    if (val.length === currentTarget.length) {
      // In practice mode or timed drills: continuously stream paragraphs until timer runs out!
      if (isPractice) {
        if (currentSectionIdx < sections.length - 1) {
          setTimeout(() => {
            setCurrentSectionIdx(prev => prev + 1);
          }, 120);
        } else {
          // Seamlessly append next paragraph from generator so the user NEVER runs out of words!
          const lang = currentSection.language || getPracticeLanguage();
          const nextP = getNextDrillParagraph(lang);
          setSections(prev => [...prev, nextP.section]);
          const appended = [...inputsRef.current, ''];
          inputsRef.current = appended;
          setInputs(appended);
          setTimeout(() => {
            setCurrentSectionIdx(prev => prev + 1);
          }, 120);
        }
      } else {
        // Tournament mode with fixed sections: allow jumping between language sections cleanly
        const allSectionsTyped = newInputs.every(
          (inp, idx) => (inp || '').length >= (sections[idx]?.text || '').length
        );
        if (allSectionsTyped) {
          setTimeout(() => {
            handleFinish(newInputs);
          }, 150);
        } else if (currentSectionIdx < sections.length - 1) {
          setTimeout(() => {
            setCurrentSectionIdx(prev => prev + 1);
          }, 150);
        } else {
          const nextIncomplete = newInputs.findIndex(
            (inp, idx) => (inp || '').length < (sections[idx]?.text || '').length
          );
          if (nextIncomplete >= 0) {
            setTimeout(() => {
              setCurrentSectionIdx(nextIncomplete);
            }, 150);
          }
        }
      }
    }
  };

  // Smooth auto-scrolling to keep active line centered
  useEffect(() => {
    if (activeCharRef.current && containerRef.current) {
      const container = containerRef.current;
      const charEl = activeCharRef.current;
      const charTop = charEl.offsetTop;
      const containerHeight = container.clientHeight;
      const targetScroll = Math.max(0, charTop - containerHeight / 2 + charEl.clientHeight / 2);
      
      container.scrollTo({
        top: targetScroll,
        behavior: 'smooth'
      });
    }
  }, [inputs, currentSectionIdx]);

  // Warn before browser refresh/tab close OR internal navigation during an active live drill
  useEffect(() => {
    const hasProgress = Boolean(!completed && startTime && inputs.some(v => v && v.length > 0));
    if (!hasProgress) return undefined;

    const handleBeforeUnload = (e) => {
      if (allowNavRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };

    const handleDocClick = (e) => {
      if (allowNavRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const anchor = e.target.closest('a[href]');
      if (!anchor || (anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        const nextRoute = dest.pathname + dest.search + dest.hash;
        if (nextRoute === window.location.pathname + window.location.search) return;
        e.preventDefault();
        setPendingLeavePath(nextRoute);
      } catch (_err) {}
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleDocClick, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleDocClick, true);
    };
  }, [completed, startTime, inputs]);

  // Drift-free 1-second timer effect (drives both timed countdown & untimed live WPM)
  useEffect(() => {
    if (!startTime || completed) return undefined;
    const interval = setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      if (totalTimeSecs && totalTimeSecs > 0) {
        const remaining = Math.max(0, totalTimeSecs - Math.floor((now - startTime) / 1000));
        setTimeLeft((prev) => (prev === null ? remaining : Math.min(prev, remaining)));
        if (remaining === 0) {
          clearInterval(interval);
          handleFinish(inputsRef.current);
        }
      }
    }, 500);
    return () => clearInterval(interval);
  }, [startTime, completed, totalTimeSecs]);

  const handleNext = () => {
    if (!startTimeRef.current) {
      const now = Date.now();
      startTimeRef.current = now;
      setStartTime(now);
      setNowTick(now);
    }
    if (currentSectionIdx < sections.length - 1) {
      setCurrentSectionIdx(prev => prev + 1);
    } else if (isPractice) {
      const lang = currentSection.language || getPracticeLanguage();
      const nextP = getNextDrillParagraph(lang);
      setSections(prev => [...prev, nextP.section]);
      const appended = [...inputsRef.current, ''];
      inputsRef.current = appended;
      setInputs(appended);
      setCurrentSectionIdx(prev => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentSectionIdx > 0) {
      setCurrentSectionIdx(prev => prev - 1);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const handleSelectSection = (idx) => {
    if (idx < 0 || idx >= sections.length) return;
    setCurrentSectionIdx(idx);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleFinish = (overrideInputs = null) => {
    const end = Date.now();
    const effectiveStart = startTimeRef.current || end;
    if (!startTimeRef.current) {
      startTimeRef.current = effectiveStart;
      setStartTime(effectiveStart);
    }
    soundEngine.playVictory();
    setEndTime(end);
    setCompleted(true);
    saveResult(end, Array.isArray(overrideInputs) ? overrideInputs : inputsRef.current, effectiveStart);
  };

  const calculateStats = (end, overrideInputs = null, overrideStart = null) => {
    const activeInputs = Array.isArray(overrideInputs) ? overrideInputs : inputsRef.current;
    const effectiveStart = (!isPractice && attemptInfo?.startedAtMs)
      ? attemptInfo.startedAtMs
      : (overrideStart || startTimeRef.current || end);
    const timeMs = Math.max(1000, end - effectiveStart);
    const effectiveSecs = !isPractice
      ? Math.max(1, Math.floor(timeMs / 1000))
      : Math.max(1, Math.round(timeMs / 1000));
    const timeMins = !isPractice
      ? Math.max(effectiveSecs / 60, 0.05)
      : Math.max(timeMs / 60000, 0.05);
    
    let totalScore = 0;
    let totalErrs = 0;
    let totalChars = 0;
    let totalTargetChars = 0;
    const sectionStats = [];
    
    sections.forEach((sec, idx) => {
      const secInput = activeInputs[idx] || "";
      const target = sec.text || "";
      
      const secChars = secInput.length;
      const targetChars = target.length;
      
      totalChars += secChars;
      totalTargetChars += targetChars;

      let secErrs = 0;
      for (let i = 0; i < secChars; i++) {
        if (secInput[i] !== target[i]) secErrs++;
      }
      totalErrs += secErrs;

      // Section Metrics
      const secGrossWpm = timeMins > 0 ? (secChars / 5) / timeMins : 0;
      const secNetWpm = timeMins > 0 ? Math.max(0, secGrossWpm - (secErrs / timeMins)) : 0;
      const secAccuracy = secChars === 0 ? 0 : Math.max(0, ((secChars - secErrs) / secChars) * 100);
      const secProgress = targetChars === 0 ? 0 : Math.min(100, (secChars / targetChars) * 100);
      
      const secScore = secNetWpm * (secAccuracy / 100) * (secProgress / 100);
      totalScore += secScore;
      
      sectionStats.push({
        language: sec.language,
        wpm: Math.round(secNetWpm),
        accuracy: Math.round(secAccuracy),
        progress: Math.round(secProgress),
        score: secScore
      });
    });
    
    const grossWpm = timeMins > 0 ? (totalChars / 5) / timeMins : 0;
    const netWpm = timeMins > 0 ? Math.max(0, grossWpm - (totalErrs / timeMins)) : 0;
    const overallAccuracy = totalChars === 0 ? 0 : Math.max(0, ((totalChars - totalErrs) / totalChars) * 100);
    const overallProgress = totalTargetChars === 0 ? 0 : Math.min(100, (totalChars / totalTargetChars) * 100);
    
    return { 
      wpm: Math.round(netWpm), 
      grossWpm: Math.round(grossWpm),
      accuracy: Math.round(overallAccuracy), 
      chars: totalChars,
      errors: totalErrs,
      wordsTyped: Math.round(totalChars / 5),
      progress: Math.round(overallProgress),
      finalScore: totalScore,
      sectionDetails: sectionStats,
      timeElapsedSecs: effectiveSecs
    };
  };

  const saveResult = async (end, overrideInputs = null, overrideStart = null) => {
    if (isSubmitting.current) return;
    isSubmitting.current = true;
    try {
      localStorage.removeItem(`started_${id}_${studentId}`);
    } catch (_e) {}

    const stats = calculateStats(end, overrideInputs, overrideStart);

    const activeInputs = Array.isArray(overrideInputs) ? overrideInputs : inputsRef.current;

    if (!studentId && isPractice) return;

    let savedSuccessfully = true;
    try {
      const saved = await dbService.saveResult(id, {
        studentId,
        wpm: stats.wpm,
        accuracy: stats.accuracy,
        netSpeed: stats.wpm,
        charsTyped: stats.chars,
        progress: stats.progress,
        score: stats.finalScore,
        sectionDetails: stats.sectionDetails,
        sectionInputs: !isPractice ? activeInputs : undefined,
        timeElapsedSecs: stats.timeElapsedSecs,
        drillMinutes: isPractice ? drillMinutes : undefined
      });
      if (saved && typeof saved === 'object') {
        setServerStats(saved);
      }
    } catch (err) {
      savedSuccessfully = false;
      console.error('Failed to save result:', err);
      setSaveError(err?.message || 'Unable to save your result to the server. Please check your connection or contact an organizer.');
    }

    // Only auto-redirect for tournaments if saved cleanly; keep player on page if an error needs attention
    if (!isPractice && savedSuccessfully) {
      setTimeout(() => {
        navigate(`/leaderboard/${id}`);
      }, 2000);
    }
  };
  
  useAntiCheat(() => {
    if (!completed && !isSubmitting.current) {
      setCompleted(true);
      setEndTime(Date.now());
      if (!isPractice) {
        saveResult(Date.now());
      } else {
        navigate(`/leaderboard/${id}`);
      }
    }
  }, isPractice);
  
  if (sections.length === 0) {
    return (
      <div className="container" style={{ maxWidth: '820px', padding: '3rem 1rem' }}>
        <Card padding="0"><SkeletonRows count={4} /></Card>
      </div>
    );
  }

  // Active drill preset details
  const activePreset = getDrillPreset(drillMinutes);

  const cleanDisplayName = (localStorage.getItem('displayName') || studentId || 'Contestant')
    .replace(/^guest:/, '')
    .replace(/_[a-z0-9]{5,8}$/, '');

  if (completed) {
    const clientStats = calculateStats(endTime || Date.now());
    const stats = (!isPractice && serverStats)
      ? {
          ...clientStats,
          wpm: typeof serverStats.wpm === 'number' ? serverStats.wpm : clientStats.wpm,
          accuracy: typeof serverStats.accuracy === 'number' ? serverStats.accuracy : clientStats.accuracy,
          chars: typeof serverStats.charsTyped === 'number' ? serverStats.charsTyped : clientStats.chars,
          timeElapsedSecs: typeof serverStats.timeElapsed === 'number' ? serverStats.timeElapsed : clientStats.timeElapsedSecs
        }
      : clientStats;
    const elapsedMinutes = Math.floor(stats.timeElapsedSecs / 60);
    const elapsedSeconds = stats.timeElapsedSecs % 60;
    const formattedDuration = `${elapsedMinutes}m ${elapsedSeconds.toString().padStart(2, '0')}s`;

    return (
      <div className="container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '75vh', paddingTop: '1.5rem', paddingBottom: '3rem' }}>
        <Card style={{ textAlign: 'center', padding: '2rem 1.35rem', maxWidth: '640px', width: '100%', boxShadow: 'var(--glass-shadow)' }}>
          <Trophy size={56} color="var(--primary)" style={{ margin: '0 auto 0.75rem' }} />
          
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.3rem 0.8rem', borderRadius: '20px', background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.85rem', fontWeight: '700', color: 'var(--primary-text)', margin: '0 auto 0.5rem' }}>
            <span>{activePreset.icon}</span> {isPractice ? `${activePreset.label} Typing Drill` : 'Tournament Match'}
          </div>

          <h2 style={{ fontSize: '1.85rem', marginBottom: '0.35rem', fontWeight: '800', fontFamily: 'var(--font-display)' }}>
            {isPractice ? 'Drill Complete!' : 'Competition Complete!'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.95rem' }}>
            Great endurance and focus, {cleanDisplayName}!
          </p>
          {saveError && (
            <div role="alert" style={{ padding: '0.85rem 1rem', marginBottom: '1.25rem', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.12)', border: '1px solid rgba(244, 63, 94, 0.35)', color: 'var(--danger)', fontSize: '0.9rem' }}>
              {saveError}
            </div>
          )}
          
          {/* Main Key Metrics */}
          <div className="responsive-2col" style={{ gap: '1rem', marginBottom: '1.25rem' }}>
            <div style={{ background: 'var(--surface-2)', padding: '1.35rem 1rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <div className="font-mono-numbers" style={{ fontSize: '2.75rem', fontWeight: '800', color: 'var(--primary-text)', lineHeight: 1.1 }}>
                {stats.wpm}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: '0.35rem', fontWeight: '700' }}>
                NET WPM
              </div>
            </div>

            <div style={{ background: 'var(--surface-2)', padding: '1.35rem 1rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
              <div className="font-mono-numbers" style={{ fontSize: '2.75rem', fontWeight: '800', color: 'var(--success)', lineHeight: 1.1 }}>
                {stats.accuracy}%
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: '0.35rem', fontWeight: '700' }}>
                ACCURACY
              </div>
            </div>
          </div>

          {/* Secondary Detailed Breakdown */}
          <div className="responsive-3col" style={{ 
            gap: '0.75rem', 
            marginBottom: '1.75rem', 
            background: 'var(--surface-2)', 
            padding: '1rem', 
            borderRadius: '10px', 
            border: '1px solid var(--border)' 
          }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: '600' }}>CHARS TYPED</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)' }}>{stats.chars}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: '600' }}>WORDS TYPED</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)' }}>{stats.wordsTyped}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: '600' }}>TIME TYPED</div>
              <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)' }}>{formattedDuration}</div>
            </div>
          </div>

          {/* Drill Options for Practice Mode */}
          {isPractice ? (
            <div>
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '0.65rem' }}>
                  Try another timed drill duration:
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {[1, 2, 5, 10, 15, 30].map(mins => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => loadDrill(mins)}
                      style={{
                        padding: '0.4rem 0.8rem',
                        borderRadius: '8px',
                        fontSize: '0.85rem',
                        fontWeight: '600',
                        background: drillMinutes === mins ? 'var(--primary)' : 'var(--surface-2)',
                        color: drillMinutes === mins ? '#ffffff' : 'var(--text-primary)',
                        border: '1px solid ' + (drillMinutes === mins ? 'var(--primary)' : 'var(--border)'),
                        cursor: 'pointer'
                      }}
                    >
                      {mins} Min
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <Button onClick={() => loadDrill(drillMinutes)} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem' }}>
                  <RotateCcw size={16} /> Restart {activePreset.label} Drill
                </Button>
                <Button variant="secondary" onClick={() => navigate('/dashboard')} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Home size={16} /> Dashboard
                </Button>
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Redirecting to tournament leaderboard...</p>
          )}
        </Card>
      </div>
    );
  }

  const currentSection = sections[currentSectionIdx] || {};
  const targetText = currentSection.text || '';
  const currentInput = inputs[currentSectionIdx] || '';
  const inputLength = currentInput.length;
  
  const isRtl = currentSection.dir === 'rtl' || 
    (currentSection.language && (
      currentSection.language.toLowerCase() === 'arabic' || 
      currentSection.language.toLowerCase() === 'urdu'
    ));
  const isUrdu = currentSection.language && currentSection.language.toLowerCase() === 'urdu';
  const isKannada = currentSection.language && currentSection.language.toLowerCase() === 'kannada';

  const fontStack = isKannada
    ? 'var(--font-kannada)'
    : isUrdu
      ? "'Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', 'Urdu Typesetting', 'Segoe UI', Tahoma, sans-serif"
      : isRtl
        ? "'Segoe UI', 'Noto Sans Arabic', Tahoma, 'Traditional Arabic', sans-serif"
        : 'var(--font-mono)';

  // Cumulative Real-Time HUD Metrics across all sections (with a 2.5s / 10-char warmup window to avoid early WPM spikes)
  const rawElapsedMs = startTime ? Math.max(0, nowTick - startTime) : 0;
  const elapsedSecs = startTime ? Math.floor(rawElapsedMs / 1000) : 0;
  const elapsedMins = Math.max(rawElapsedMs, 3000) / 60000;
  
  let cumulativeChars = 0;
  let cumulativeErrors = 0;
  inputs.forEach((inp, idx) => {
    const text = inp || '';
    cumulativeChars += text.length;
    const tgt = sections[idx]?.text || '';
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== tgt[i]) cumulativeErrors++;
    }
  });

  const warmupReady = rawElapsedMs >= 2500 && cumulativeChars >= 10;
  const liveNetWpm = warmupReady
    ? Math.round(Math.min(260, Math.max(0, (cumulativeChars / 5) / elapsedMins - (cumulativeErrors / elapsedMins))))
    : 0;
  const liveAccuracy = cumulativeChars > 0 
    ? Math.round(Math.max(0, ((cumulativeChars - cumulativeErrors) / cumulativeChars) * 100)) 
    : 100;
  const sectionProgress = targetText.length > 0 
    ? Math.min(100, Math.round((currentInput.length / targetText.length) * 100)) 
    : 0;

  // RTL Cursive Renderer
  const renderRtlText = () => {
    const tokens = [];
    const regex = /(\S+|\s+)/g;
    let match;
    while ((match = regex.exec(targetText)) !== null) {
      tokens.push({
        text: match[0],
        isSpace: /^\s+$/.test(match[0]),
        start: match.index,
        end: match.index + match[0].length
      });
    }

    return tokens.map((token, idx) => {
      if (token.isSpace) {
        return token.text.split('').map((ch, chIdx) => {
          const globalIdx = token.start + chIdx;
          const isSpacePassed = globalIdx < inputLength;
          const isSpaceActive = globalIdx === inputLength;

          if (ch === '\n') {
            return (
              <br 
                key={'br_' + globalIdx}
                ref={isSpaceActive ? activeCharRef : null}
              />
            );
          }

          let spaceBg = 'transparent';
          if (isSpacePassed) {
            const userTypedSpace = currentInput[globalIdx];
            if (userTypedSpace !== ch) {
              spaceBg = 'rgba(239, 68, 68, 0.4)';
            }
          }
          return (
            <span 
              key={'sp_' + globalIdx}
              ref={isSpaceActive ? activeCharRef : null}
              style={{ 
                background: spaceBg,
                display: 'inline',
                whiteSpace: 'pre-wrap',
                borderRadius: '2px',
                borderBottom: isSpaceActive ? '2.5px solid var(--accent-primary)' : 'none'
              }}
            >
              {' '}
            </span>
          );
        });
      }

      // Word token
      const isWordCompleted = token.end <= inputLength;
      const isWordActive = token.start <= inputLength && inputLength < token.end;

      if (isWordCompleted) {
        const userWord = currentInput.slice(token.start, token.end);
        const isCorrect = userWord === token.text;
        return (
          <span
            key={'w_' + idx}
            style={{
              color: isCorrect ? 'var(--success)' : 'var(--error)',
              textDecoration: isCorrect ? 'none' : 'underline wavy var(--error)',
              display: 'inline-block',
              whiteSpace: 'nowrap',
              transition: 'color 0.1s ease'
            }}
          >
            {token.text}
          </span>
        );
      }

      if (isWordActive) {
        const typedCount = Math.max(0, inputLength - token.start);
        const typedSlice = token.text.slice(0, typedCount);
        const remainingSlice = token.text.slice(typedCount);
        const userTypedSlice = currentInput.slice(token.start, inputLength);
        const isSliceCorrect = userTypedSlice === typedSlice;

        return (
          <span
            key={'w_' + idx}
            ref={activeCharRef}
            style={{
              display: 'inline-block',
              whiteSpace: 'nowrap',
              padding: '0.1rem 0.35rem',
              margin: '0 -0.1rem',
              background: 'var(--surface-2)',
              borderBottom: '2.5px solid var(--accent-primary)',
              borderRadius: '4px',
              boxShadow: '0 0 10px rgba(79, 70, 229, 0.25)'
            }}
          >
            <span style={{ color: isSliceCorrect ? 'var(--success)' : 'var(--error)' }}>
              {typedSlice}
            </span>
            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>
              {remainingSlice}
            </span>
          </span>
        );
      }

      // Upcoming word
      return (
        <span
          key={'w_' + idx}
          style={{
            color: 'var(--text-secondary)',
            display: 'inline-block',
            whiteSpace: 'nowrap'
          }}
        >
          {token.text}
        </span>
      );
    });
  };

  // LTR Character-by-character Renderer
  const renderLtrText = () => {
    const tokens = [];
    const regex = /(\S+|\s+)/g;
    let match;
    while ((match = regex.exec(targetText)) !== null) {
      tokens.push({
        text: match[0],
        isSpace: /^\s+$/.test(match[0]),
        start: match.index,
        end: match.index + match[0].length
      });
    }

    return tokens.map((token, tIdx) => {
      if (token.isSpace) {
        return token.text.split('').map((ch, chIdx) => {
          const globalIdx = token.start + chIdx;
          const isTyped = globalIdx < inputLength;
          const isCurrent = globalIdx === inputLength;

          if (ch === '\n') {
            return (
              <br 
                key={`br_${globalIdx}`} 
                ref={isCurrent ? activeCharRef : null} 
              />
            );
          }

          let bg = 'transparent';
          if (isTyped) {
            const isCorrect = currentInput[globalIdx] === ch;
            if (!isCorrect) {
              bg = 'rgba(239, 68, 68, 0.4)';
            }
          }

          return (
            <span
              key={`sp_${globalIdx}`}
              ref={isCurrent ? activeCharRef : null}
              style={{
                display: 'inline',
                whiteSpace: 'pre-wrap',
                background: bg,
                borderRadius: '2px',
                borderBottom: isCurrent ? '2.5px solid var(--accent-primary)' : 'none',
                position: 'relative'
              }}
            >
              {' '}
            </span>
          );
        });
      }

      // Word token
      return (
        <span
          key={`w_${tIdx}`}
          style={{
            display: 'inline-block',
            whiteSpace: 'nowrap'
          }}
        >
          {token.text.split('').map((char, chIdx) => {
            const globalIdx = token.start + chIdx;
            const isTyped = globalIdx < inputLength;
            const isCurrent = globalIdx === inputLength;

            let color = 'var(--text-secondary)';
            let bg = 'transparent';

            if (isTyped) {
              const isCorrect = currentInput[globalIdx] === char;
              color = isCorrect ? 'var(--success)' : 'var(--error)';
              if (!isCorrect) {
                bg = 'rgba(239, 68, 68, 0.2)';
              }
            } else if (isCurrent) {
              color = 'var(--text-primary)';
            }

            return (
              <span
                key={`ch_${globalIdx}`}
                ref={isCurrent ? activeCharRef : null}
                style={{
                  color,
                  background: bg,
                  position: 'relative',
                  display: 'inline',
                  borderRadius: bg !== 'transparent' ? '3px' : '0',
                  fontWeight: isCurrent ? '700' : '400',
                  borderBottom: isCurrent ? '2.5px solid var(--accent-primary)' : 'none',
                  transition: 'color 0.05s ease, background 0.05s ease'
                }}
              >
                {char}
              </span>
            );
          })}
        </span>
      );
    });
  };

  return (
    <div className="container arena-viewport-stack" style={{ maxWidth: '980px', width: '100%', padding: '0 0.75rem' }}>
      {/* Slim Top Strip: Drill Presets + Live Stats + Clock */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.5rem',
        padding: '0.4rem 0.65rem',
        background: 'var(--surface)',
        borderRadius: '10px',
        border: '1px solid var(--border)',
        flexWrap: 'wrap',
        flexShrink: 0
      }}>
        {isPractice ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
            {TYPING_DRILL_PRESETS.map(preset => {
              const isActive = drillMinutes === preset.durationMinutes;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => loadDrill(preset.durationMinutes)}
                  style={{
                    background: isActive ? 'var(--primary)' : 'var(--surface-2)',
                    color: isActive ? '#ffffff' : 'var(--text-secondary)',
                    border: isActive ? '1px solid var(--primary)' : '1px solid var(--border)',
                    padding: '0.24rem 0.5rem',
                    borderRadius: '7px',
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                  title={preset.title}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        ) : (
          <span style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            {currentSectionIdx + 1}/{sections.length} · {currentSection.language || 'English'}
          </span>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <span className="font-mono-numbers" style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--primary-text)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            <Zap size={13} /> {liveNetWpm} WPM
          </span>
          <span className="font-mono-numbers" style={{ fontSize: '0.84rem', fontWeight: '800', color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            <Activity size={13} /> {liveAccuracy}%
          </span>
          <span className="font-mono-numbers" style={{ fontSize: '0.84rem', fontWeight: '800', color: '#eab308', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            <CheckCircle2 size={13} /> {sectionProgress}%
          </span>
          {timeLeft !== null && (
            <span className="font-mono-numbers" style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              background: timeLeft < 15 && timeLeft > 0 ? 'rgba(239, 68, 68, 0.15)' : 'var(--surface-2)',
              padding: '0.24rem 0.6rem',
              borderRadius: '7px',
              border: '1px solid ' + (timeLeft < 15 && timeLeft > 0 ? 'var(--error)' : 'var(--border)'),
              color: timeLeft < 15 && timeLeft > 0 ? 'var(--error)' : 'var(--text-primary)',
              fontWeight: '700',
              fontSize: '0.84rem'
            }}>
              <Clock size={13} /> {Math.floor(timeLeft / 60)}:{(timeLeft % 60).toString().padStart(2, '0')}
            </span>
          )}
        </div>
      </div>

      {/* Language Section Switcher Tabs (Multi-Section Standard Tournaments) */}
      {!isPractice && sections.length > 1 && (
        <div
          role="tablist"
          aria-label="Tournament Language Sections"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            flexWrap: 'wrap',
            flexShrink: 0
          }}
        >
          {sections.map((sec, idx) => {
            const isSelected = idx === currentSectionIdx;
            const secTargetLen = (sec?.text || '').length;
            const secTypedLen = (inputs[idx] || '').length;
            const secDone = secTargetLen > 0 && secTypedLen >= secTargetLen;
            const secPct = secTargetLen > 0 ? Math.min(100, Math.round((secTypedLen / secTargetLen) * 100)) : 0;
            return (
              <button
                key={`${sec.language || 'sec'}_${idx}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectSection(idx)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.32rem 0.72rem',
                  borderRadius: '7px',
                  border: `1px solid ${isSelected ? 'var(--primary)' : secDone ? 'rgba(16, 185, 129, 0.45)' : 'var(--border)'}`,
                  background: isSelected ? 'var(--primary)' : secDone ? 'rgba(16, 185, 129, 0.12)' : 'var(--surface-2)',
                  color: isSelected ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <span>{idx + 1}. {sec.language || `Section ${idx + 1}`}</span>
                <span className="font-mono-numbers" style={{
                  fontSize: '0.69rem',
                  opacity: isSelected ? 0.92 : 0.75
                }}>
                  {secDone ? '✓' : secTypedLen > 0 ? `${secPct}%` : ''}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Monkeytype-Style In-Place Typing Card */}
      <Card
        style={{
          position: 'relative',
          padding: '1.1rem',
          boxShadow: 'var(--glass-shadow)',
          cursor: 'text',
          border: isFocused ? '1px solid var(--primary)' : '1px solid var(--border)',
          transition: 'border-color 0.2s ease',
          outline: 'none',
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={() => {
          inputRef.current?.focus();
          setIsFocused(true);
        }}
      >
        <textarea
          ref={inputRef}
          aria-label="Typing test input"
          value={currentInput}
          onChange={handleInput}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          dir={isRtl ? 'rtl' : 'ltr'}
          lang={isKannada ? 'kn' : isUrdu ? 'ur' : isRtl ? 'ar' : undefined}
          autoFocus
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck="false"
          inputMode="text"
          style={{
            position: 'absolute',
            opacity: 0.001,
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            cursor: 'text',
            zIndex: 10,
            resize: 'none',
            border: 'none',
            outline: 'none',
            pointerEvents: 'auto'
          }}
          onPaste={(e) => e.preventDefault()}
          onCopy={(e) => e.preventDefault()}
          onCut={(e) => e.preventDefault()}
        />

        <div
          ref={containerRef}
          lang={isKannada ? 'kn' : isUrdu ? 'ur' : isRtl ? 'ar' : undefined}
          style={{
            fontSize: isRtl ? (isUrdu ? '1.7rem' : '1.6rem') : isKannada ? 'clamp(1.15rem, 2.5vw, 1.45rem)' : 'clamp(1.08rem, 2.5vw, 1.4rem)',
            lineHeight: isRtl ? (isUrdu ? '3.1rem' : '2.85rem') : isKannada ? '2.55rem' : '2.25rem',
            letterSpacing: isRtl ? 'normal' : '0.02em',
            direction: isRtl ? 'rtl' : 'ltr',
            textAlign: isRtl ? 'right' : 'left',
            fontFamily: fontStack,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            overflowWrap: 'break-word',
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            position: 'relative',
            userSelect: 'none',
            WebkitUserSelect: 'none',
            transition: 'scrollTop 0.15s ease',
            padding: '0.2rem 0'
          }}
        >
          {isRtl ? renderRtlText() : renderLtrText()}
        </div>

        {!isFocused && !completed && (
          <div
            onClick={() => {
              inputRef.current?.focus();
              setIsFocused(true);
            }}
            style={{
              position: 'absolute',
              inset: 0,
              background: 'var(--overlay-bg)',
              backdropFilter: 'blur(3px)',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              zIndex: 12,
              padding: '1rem'
            }}
          >
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 1.15rem',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: '24px',
              fontSize: '0.88rem',
              fontWeight: '600',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-md)'
            }}>
              <Zap size={15} color="var(--primary-text)" /> Click or type
            </div>
          </div>
        )}
      </Card>

      {/* Slim Bottom Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
        <div>
          {currentSection.dir === 'rtl' && (
            <span style={{ fontSize: '0.76rem', color: '#eab308', fontWeight: '700' }}>{currentSection.language}</span>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {currentSectionIdx > 0 && (
            <Button onClick={handlePrev} variant="secondary" size="sm">
              Prev
            </Button>
          )}
          {(isPractice || currentSectionIdx < sections.length - 1) && (
            <Button onClick={handleNext} variant="secondary" size="sm">
              Next <ArrowRight size={14} />
            </Button>
          )}
          <Button onClick={() => handleFinish()} size="sm">
            Finish
          </Button>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingLeavePath)}
        onClose={() => setPendingLeavePath(null)}
        onConfirm={() => {
          const dest = pendingLeavePath;
          allowNavRef.current = true;
          setPendingLeavePath(null);
          if (dest) navigate(dest);
        }}
        title="Leave Live Typing Session?"
        message="You have active typing progress in this session. Leaving now will discard your unfinished sprint."
        confirmText="Leave Session"
        cancelText="Stay & Continue"
        variant="warning"
      />
    </div>
  );
};

export default CompetitionArena;
