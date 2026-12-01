import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { dbService } from '../services/db';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { 
  Trophy, RotateCcw, Volume2, VolumeX, Maximize2, Minimize2,
  CheckCircle2, XCircle, ArrowRight, Target, Sparkles, AlertCircle
} from 'lucide-react';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { soundEngine } from '../utils/soundEffects';
import { 
  CATEGORY_DEFINITIONS, 
  getCategoryDefinition, 
  getMapData, 
  loadMapData,
  loadRandomQuestionsForCategory,
  getRandomQuestionsForCategory,
  detectIndiaCategoryFromLocations,
  generateMultipleChoiceOptions 
} from '../utils/svgMapService';
import SvgInteractiveMap from '../components/map/SvgInteractiveMap';

const MapArena = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const studentId = localStorage.getItem('studentId') || 'PracticeUser';
  const cleanDisplayName = (localStorage.getItem('displayName') || studentId)
    .replace(/^guest:/, '')
    .replace(/_[a-z0-9]{5,8}$/, '');
  const isPractice = (id || '').startsWith('practice-');
  const isSubmitting = useRef(false);
  const autoAdvanceRef = useRef(null);
  const containerRef = useRef(null);

  // Tournament / Question state
  const [tournament, setTournament] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);

  // Sound & Display
  const [isMuted, setIsMuted] = useState(soundEngine.isMuted());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saveError, setSaveError] = useState('');

  // Practice Category & Mode
  const urlParams = new URLSearchParams(window.location.search);
  const initialCat = urlParams.get('category') || 'india-states';
  const [trainerCategory, setTrainerCategory] = useState(initialCat);
  const [trainerMode, setTrainerMode] = useState('find-on-map'); // 'find-on-map' | 'name-the-place'

  // Question interaction state
  const [feedback, setFeedback] = useState(null); // { ok: boolean, tappedId: string, tappedName: string } | null
  const [showSolution, setShowSolution] = useState(false);
  const [selectedOptionId, setSelectedOptionId] = useState(null);
  const [optionAnswered, setOptionAnswered] = useState(false);

  // Scoring & Timer
  const [results, setResults] = useState([]);
  const [completed, setCompleted] = useState(false);
  const [globalStartTime, setGlobalStartTime] = useState(null);
  const [secondsElapsed, setSecondsElapsed] = useState(0);

  const toggleSound = () => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const syncFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    };
  }, []);

  // Determine active category and question type
  const activeCategoryId = tournament?.category || trainerCategory;
  const activeQuestionType = tournament?.questionType || trainerMode;
  const isNameThePlace = activeQuestionType === 'name-the-place';

  // Load vector map data lazily for the active category
  const [mapDataTick, setMapDataTick] = useState(0);
  useEffect(() => {
    let active = true;
    loadMapData(activeCategoryId).then(() => {
      if (active) setMapDataTick(t => t + 1);
    });
    return () => { active = false; };
  }, [activeCategoryId]);

  const mapData = useMemo(() => {
    void mapDataTick;
    return getMapData(activeCategoryId);
  }, [activeCategoryId, mapDataTick]);

  const currentCategory = mapData.def;

  // Initialize or reload round
  const loadTrainerRound = useCallback(async (cat = trainerCategory, mode = trainerMode) => {
    const freshQuestions = await loadRandomQuestionsForCategory(cat, 10);
    setMapDataTick(t => t + 1);
    const catDef = getCategoryDefinition(cat);

    setTournament({
      id: `practice-map-${cat}`,
      name: `${catDef.name} Trainer`,
      category: cat,
      questionType: mode
    });
    setQuestions(freshQuestions);
    setCurrentIdx(0);
    setFeedback(null);
    setShowSolution(false);
    setSelectedOptionId(null);
    setOptionAnswered(false);
    setResults([]);
    setCompleted(false);
    isSubmitting.current = false;
    setGlobalStartTime(Date.now());
    setSecondsElapsed(0);
  }, [trainerCategory, trainerMode]);

  useEffect(() => {
    const init = async () => {
      if (isPractice) {
        // Check if custom map set was passed via sessionStorage (from Dashboard or Modal)
        const isCustom = urlParams.get('custom') === 'true';
        const savedCustom = isCustom ? sessionStorage.getItem('omni_custom_map_set') : null;

        if (savedCustom) {
          try {
            const customSet = JSON.parse(savedCustom);
            const cat = customSet.category || trainerCategory;
            const qType = customSet.questionType || trainerMode;
            const md = await loadMapData(cat);
            setMapDataTick(t => t + 1);

            const mapped = (customSet.locations || []).map((loc, idx) => {
              const locName = loc.name || loc.prompt;
              let match = md.targets.find(
                f => f.properties?.name?.toLowerCase() === locName.toLowerCase()
              );

              if (!match) {
                match = md.targets.find(f => {
                  const targetName = f.properties?.name?.toLowerCase();
                  if (!targetName || targetName.length < 3) return false;
                  return locName.toLowerCase().includes(targetName);
                });
              }

              if (match) {
                return {
                  ...match,
                  properties: {
                    ...match.properties,
                    name: locName,
                    fact: loc.fact || match.properties?.fact || '',
                    subtitle: loc.subtitle || loc.hint || ''
                  },
                  options: loc.options || null
                };
              }

              if (loc.lat !== undefined && loc.lng !== undefined && !isNaN(Number(loc.lat)) && !isNaN(Number(loc.lng))) {
                return {
                  type: 'Feature',
                  id: loc.id || `custom-${idx}`,
                  geometry: {
                    type: 'Point',
                    coordinates: [Number(loc.lng), Number(loc.lat)]
                  },
                  properties: {
                    name: locName,
                    fact: loc.fact || '',
                    subtitle: loc.subtitle || loc.hint || ''
                  },
                  options: loc.options || null
                };
              }

              return match || {
                id: loc.id || `custom-${idx}`,
                properties: { name: locName, fact: loc.fact || '', subtitle: loc.hint || '' },
                options: loc.options || null
              };
            });

            setTournament({
              id: 'custom-practice-set',
              name: customSet.title || 'Custom Practice Set',
              category: cat,
              questionType: qType
            });
            setQuestions(mapped);
            setCurrentIdx(0);
            setFeedback(null);
            setShowSolution(false);
            setSelectedOptionId(null);
            setOptionAnswered(false);
            setResults([]);
            setCompleted(false);
            isSubmitting.current = false;
            setGlobalStartTime(Date.now());
            setSecondsElapsed(0);
            return;
          } catch (err) {
            console.warn('Failed to parse custom map set:', err);
          }
        }

        loadTrainerRound(trainerCategory, trainerMode);
      } else {
        const t = await dbService.getTournament(id);
        if (!t) {
          navigate('/dashboard');
          return;
        }

        // Smart Tournament Category Detection
        let detectedCat = t.category;
        const locs = t.mapLocations || [];

        if (!detectedCat || detectedCat === 'capitals' || detectedCat === 'wonders' || detectedCat === 'nature') {
          // Check if coordinates lie outside India (bounding box: lat 6-38, lng 68-98)
          const hasWorldCoords = locs.some(l => {
            const lat = Number(l.lat);
            const lng = Number(l.lng);
            if (isNaN(lat) || isNaN(lng)) return false;
            return lat < 6 || lat > 38 || lng < 68 || lng > 98;
          });

          // Check if prompt names match world capitals/countries
          const hasWorldKeywords = locs.some(l => {
            const n = (l.name || l.prompt || '').toLowerCase();
            return n.includes('japan') || n.includes('tokyo') || n.includes('paris') ||
                   n.includes('france') || n.includes('cairo') || n.includes('egypt') ||
                   n.includes('london') || n.includes('usa') || n.includes('america') ||
                   n.includes('capital of') || n.includes('brazil') || n.includes('china') ||
                   n.includes('australia') || n.includes('canberra') || n.includes('germany') ||
                   n.includes('rome') || n.includes('italy') || n.includes('canada');
          });

          if (hasWorldCoords || hasWorldKeywords || detectedCat === 'capitals' || detectedCat === 'wonders') {
            detectedCat = 'countries-world';
          } else {
            detectedCat = await detectIndiaCategoryFromLocations(locs);
          }
        }

        const catDef = getCategoryDefinition(detectedCat);
        const resolvedCat = catDef.id;
        t.category = resolvedCat;
        setTournament({ ...t, category: resolvedCat });

        if (locs.length > 0) {
          const md = await loadMapData(resolvedCat);
          setMapDataTick(tck => tck + 1);
          const mapped = locs.map((loc, idx) => {
            const locName = loc.name || loc.prompt || `Location ${idx + 1}`;

            // 1. Try direct matching target polygon by name (e.g. "Japan", "India", "France")
            let match = md.targets.find(
              f => f.properties?.name?.toLowerCase() === locName.toLowerCase()
            );

            // 2. Fuzzy match or country/region contained in prompt (e.g. "Tokyo (Capital of Japan)" -> Japan, "Spot India" -> India)
            if (!match) {
              match = md.targets.find(f => {
                const targetName = f.properties?.name?.toLowerCase();
                if (!targetName || targetName.length < 3) return false;
                return locName.toLowerCase().includes(targetName);
              });
            }

            // If a base polygon (Country / State / Region) is matched, use the clean polygon (NO DOTS)
            if (match) {
              return {
                ...match,
                properties: {
                  ...match.properties,
                  name: locName,
                  originalRegionName: match.properties.name,
                  fact: loc.fact || match.properties?.fact || '',
                  subtitle: loc.hint || loc.subtitle || match.properties?.subtitle || ''
                },
                options: loc.options || null
              };
            }

            // 3. Construct Point feature whenever valid coordinates exist
            if (
              loc.lat !== undefined && loc.lng !== undefined && !isNaN(Number(loc.lat)) && !isNaN(Number(loc.lng))
            ) {
              return {
                type: 'Feature',
                id: loc.id || `loc-${idx}`,
                geometry: {
                  type: 'Point',
                  coordinates: [Number(loc.lng), Number(loc.lat)]
                },
                properties: {
                  name: locName,
                  fact: loc.fact || '',
                  subtitle: loc.hint || loc.subtitle || ''
                },
                options: loc.options || null
              };
            }

            return {
              id: `custom-${idx}`,
              properties: {
                name: locName,
                fact: loc.fact || '',
                subtitle: loc.hint || loc.subtitle || ''
              },
              options: loc.options || null
            };
          });

          setQuestions(mapped);
        } else {
          const randomQs = await loadRandomQuestionsForCategory(resolvedCat, 10);
          setMapDataTick(tck => tck + 1);
          setQuestions(randomQs);
        }
        setGlobalStartTime(Date.now());
      }
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isPractice]);

  // Elapsed timer ticker
  useEffect(() => {
    if (!completed && globalStartTime) {
      const interval = setInterval(() => {
        setSecondsElapsed(Math.floor((Date.now() - globalStartTime) / 1000));
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [completed, globalStartTime]);

  const currentFeature = questions[currentIdx];

  // Generate options for "Name the place" mode
  const currentOptions = useMemo(() => {
    if (!currentFeature || !isNameThePlace) return [];
    if (currentFeature.options && currentFeature.options.length > 0) {
      return currentFeature.options;
    }
    return generateMultipleChoiceOptions(currentFeature, mapData.targets);
  }, [currentFeature, isNameThePlace, mapData.targets]);

  const correctCount = results.filter(r => r.ok).length;

  // Anti-cheat hook for competitive tournaments
  useAntiCheat(() => {
    if (!completed && !isSubmitting.current) {
      isSubmitting.current = true;
      try {
        localStorage.removeItem(`started_${id}_${studentId}`);
      } catch (_e) {}
      setCompleted(true);
      const score = results.filter(r => r.ok).length;
      if (!isPractice) {
        dbService.saveResult(id, {
          studentId,
          score,
          accuracy: Math.round((score / (questions.length || 1)) * 100) || 0,
          progress: 100,
          wpm: 0,
          timeElapsed: secondsElapsed,
          mapDetails: results
        }).finally(() => navigate(`/leaderboard/${id}`));
      } else {
        navigate(`/leaderboard/${id}`);
      }
    }
  }, isPractice);

  // --- FEATURE CLICK HANDLER (Find it on the map mode) ---
  const handleFeatureClick = (clickedFeature) => {
    if (showSolution || (feedback && feedback.ok) || !currentFeature) return;

    const targetName = (currentFeature.properties?.name || '').toLowerCase();
    const clickedName = (clickedFeature.properties?.name || '').toLowerCase();
    const originalRegionName = (currentFeature.properties?.originalRegionName || '').toLowerCase();
    const countryMatch = (currentFeature.properties?.countryMatch || '').toLowerCase();
    const countryFeatureId = currentFeature.properties?.countryFeatureId;

    // Check exact feature ID, country match, or canonical name (avoiding partial substring false positives like Mali/Somalia)
    const isCorrect =
      clickedFeature.id === currentFeature.id ||
      (countryFeatureId && clickedFeature.id === countryFeatureId) ||
      (clickedName && clickedName === targetName) ||
      (originalRegionName && clickedName === originalRegionName) ||
      (countryMatch && clickedName === countryMatch);

    if (isCorrect) {
      soundEngine.playBoxComplete();
      setFeedback({
        ok: true,
        tappedId: clickedFeature.id,
        tappedName: clickedFeature.properties?.name || currentFeature.properties.name
      });
      setResults(prev => [...prev, {
        name: currentFeature.properties.name,
        ok: true,
        fact: currentFeature.properties?.fact || '',
        subtitle: currentFeature.properties?.subtitle || ''
      }]);
    } else {
      soundEngine.playConflict();
      setFeedback({
        ok: false,
        tappedId: clickedFeature.id,
        tappedName: clickedFeature.properties?.name || 'Wrong Region'
      });
    }
  };

  // --- "SHOW ME" BUTTON HANDLER ---
  const handleShowMe = () => {
    if (showSolution || !currentFeature) return;
    setShowSolution(true);
    setFeedback({
      ok: false,
      tappedId: null,
      tappedName: 'skipped'
    });
    setResults(prev => [...prev, {
      name: currentFeature.properties.name,
      ok: false,
      fact: currentFeature.properties?.fact || '',
      subtitle: currentFeature.properties?.subtitle || ''
    }]);
  };

  // --- OPTION CLICK HANDLER (Name the place mode) ---
  const handleOptionSelect = (option) => {
    if (optionAnswered || !currentFeature) return;
    setOptionAnswered(true);
    setSelectedOptionId(option.id);

    const isCorrect = option.isCorrect || option.name === currentFeature.properties.name;

    if (isCorrect) {
      soundEngine.playBoxComplete();
    } else {
      soundEngine.playConflict();
    }

    setFeedback({
      ok: isCorrect,
      tappedId: currentFeature.id,
      tappedName: option.name
    });

    const newResults = [...results, {
      name: currentFeature.properties.name,
      ok: isCorrect,
      fact: currentFeature.properties?.fact || '',
      subtitle: currentFeature.properties?.subtitle || ''
    }];
    setResults(newResults);

    // Auto-advance (cancelable if user clicks Next manually)
    if (autoAdvanceRef.current) clearTimeout(autoAdvanceRef.current);
    autoAdvanceRef.current = setTimeout(() => {
      autoAdvanceRef.current = null;
      if (currentIdx + 1 >= questions.length) {
        finishArena(newResults);
      } else {
        setCurrentIdx(prev => prev + 1);
        setFeedback(null);
        setSelectedOptionId(null);
        setOptionAnswered(false);
        setShowSolution(false);
      }
    }, isCorrect ? 900 : 1600);
  };

  // --- ADVANCE TO NEXT QUESTION ---
  const handleNextQuestion = () => {
    if (autoAdvanceRef.current) {
      clearTimeout(autoAdvanceRef.current);
      autoAdvanceRef.current = null;
    }
    if (currentIdx + 1 >= questions.length) {
      finishArena(results);
    } else {
      setCurrentIdx(prev => prev + 1);
      setFeedback(null);
      setSelectedOptionId(null);
      setOptionAnswered(false);
      setShowSolution(false);
    }
  };

  // --- FINISH ARENA ---
  const finishArena = async (finalResults) => {
    if (isSubmitting.current) return;
    isSubmitting.current = true;
    try {
      localStorage.removeItem(`started_${id}_${studentId}`);
    } catch (_e) {}
    setCompleted(true);
    setSaveError('');
    soundEngine.playVictory();

    const score = finalResults.filter(r => r.ok).length;
    const total = finalResults.length || 1;

    if (!isPractice) {
      try {
        await dbService.saveResult(id, {
          studentId,
          score,
          accuracy: Math.round((score / total) * 100),
          progress: 100,
          wpm: 0,
          timeElapsed: secondsElapsed,
          mapDetails: finalResults
        });
      } catch (err) {
        console.error('Failed to save map result:', err);
        setSaveError(err?.message || 'Unable to submit your result to the server. Please check your connection or contact an organizer.');
      }
    }
  };

  // Format time MM:SS
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  if (!tournament || questions.length === 0) {
    return (
      <div className="page-wrapper" style={{ paddingTop: '4rem', textAlign: 'center' }}>
        Loading Map Study Arena...
      </div>
    );
  }

  // --- RESULTS SCREEN ---
  if (completed) {
    const score = results.filter(r => r.ok).length;
    const accuracy = Math.round((score / (questions.length || 1)) * 100);

    return (
      <div className="container" style={{ maxWidth: '850px', margin: '0 auto', paddingTop: '1.75rem', paddingBottom: '4rem' }}>
        <Card style={{ textAlign: 'center', padding: '3rem 2rem', marginBottom: '2rem' }}>
          <Trophy size={60} color="#047857" style={{ margin: '0 auto 1.25rem' }} />
          <h2 style={{ fontSize: '2rem', marginBottom: '0.4rem', fontWeight: '800' }}>
            Map Round Complete!
          </h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
            Great effort in geographical identification, {cleanDisplayName}!
          </p>
          {saveError && (
            <div role="alert" style={{ padding: '0.85rem 1rem', marginBottom: '1.5rem', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.12)', border: '1px solid rgba(244, 63, 94, 0.35)', color: 'var(--danger)', fontSize: '0.9rem' }}>
              {saveError}
            </div>
          )}
          
          <div style={{ display: 'flex', justifyContent: 'center', gap: '2.5rem', marginBottom: '2.5rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '2.75rem', fontWeight: '800', color: '#047857' }}>
                {score} / {questions.length}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.2rem', fontWeight: '600' }}>
                Places Identified
              </div>
            </div>

            <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: '2.5rem' }}>
              <div style={{ fontSize: '2.75rem', fontWeight: '800', color: '#10b981' }}>
                {accuracy}%
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.2rem', fontWeight: '600' }}>
                Accuracy
              </div>
            </div>

            <div style={{ borderLeft: '1px solid var(--border)', paddingLeft: '2.5rem' }}>
              <div style={{ fontSize: '2.75rem', fontWeight: '800', color: 'var(--primary)' }}>
                {formatTime(secondsElapsed)}
              </div>
              <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.2rem', fontWeight: '600' }}>
                Time Taken
              </div>
            </div>
          </div>
          
          <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            {isPractice && (
              <Button 
                onClick={() => loadTrainerRound(trainerCategory, trainerMode)} 
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem', background: '#047857', borderColor: '#047857' }}
              >
                <RotateCcw size={18} /> Practise Again (New Questions)
              </Button>
            )}
            <Button onClick={() => navigate('/dashboard')} variant="secondary">
              Back to Dashboard
            </Button>
            {!isPractice && (
              <Button onClick={() => navigate(`/leaderboard/${id}`)}>
                View Leaderboard
              </Button>
            )}
          </div>
        </Card>

        {/* Places Review & Knowledge Cards Breakdown */}
        {results.length > 0 && (
          <div style={{ marginTop: '0.5rem' }}>
            <h3 style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Target size={20} color="#047857" /> Places Review &amp; Knowledge Cards
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '1rem' }}>
              {results.map((res, idx) => (
                <div 
                  key={idx}
                  style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderLeft: `4px solid ${res.ok ? '#10b981' : '#ef4444'}`,
                    borderRadius: '10px',
                    padding: '1rem',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.04)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <div style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-primary)' }}>
                      {res.name}
                    </div>
                    <span style={{
                      fontSize: '0.75rem',
                      fontWeight: '700',
                      padding: '0.15rem 0.5rem',
                      borderRadius: '12px',
                      background: res.ok ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                      color: res.ok ? '#10b981' : '#ef4444'
                    }}>
                      {res.ok ? '✓ Correct' : '✗ Missed'}
                    </span>
                  </div>
                  {res.subtitle && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: '600', marginBottom: '0.4rem' }}>
                      {res.subtitle}
                    </div>
                  )}
                  {res.fact && (
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: '1.45', background: 'var(--surface-2)', padding: '0.5rem 0.65rem', borderRadius: '6px' }}>
                      💡 {res.fact}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  const isAnswered = (feedback && feedback.ok) || showSolution || (isNameThePlace && optionAnswered);

  return (
    <div 
      ref={containerRef}
      className="container" 
      style={{ 
        maxWidth: isNameThePlace ? '1120px' : ((mapData.kind === 'india' || mapData.kind === 'india-points') ? '740px' : '960px'), 
        margin: '0 auto', 
        paddingTop: '1.25rem', 
        paddingBottom: '3rem',
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        transition: 'max-width 0.25s ease'
      }}
    >
      {/* Top Header matching SIBAQ Tracker UI */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        marginBottom: '0.75rem',
        flexWrap: 'wrap',
        gap: '0.5rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <span style={{ fontSize: '1.3rem' }}>{currentCategory.icon}</span>
          <span style={{ fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            Question {currentIdx + 1} of {questions.length} • {correctCount} right
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={isMuted ? 'Unmute game sound' : 'Mute game sound'}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              width: '38px',
              height: '38px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            style={{
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              width: '38px',
              height: '38px',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>

          <div style={{ 
            fontFamily: 'var(--font-mono)', 
            fontSize: '1.2rem', 
            fontWeight: '800', 
            color: 'var(--text-primary)'
          }}>
            {formatTime(secondsElapsed)}
          </div>
        </div>
      </div>

      {/* Practice Category & Mode Switcher Bar */}
      {isPractice && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          marginBottom: '0.85rem',
          padding: '0.5rem 0.75rem',
          background: 'var(--surface)',
          borderRadius: '10px',
          border: '1px solid var(--border)',
          flexWrap: 'wrap'
        }}>
          <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)' }}>
            Category:
          </span>
          <select
            aria-label="Map geography category"
            value={trainerCategory}
            onChange={(e) => {
              setTrainerCategory(e.target.value);
              loadTrainerRound(e.target.value, trainerMode);
            }}
            style={{
              padding: '0.3rem 0.6rem',
              borderRadius: '6px',
              border: '1px solid var(--border)',
              background: 'var(--surface-2)',
              color: 'var(--text-primary)',
              fontSize: '0.8rem',
              fontWeight: '600',
              outline: 'none',
              cursor: 'pointer'
            }}
          >
            {CATEGORY_DEFINITIONS.map(c => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
          </select>

          <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-secondary)', marginLeft: '0.4rem' }}>
            Mode:
          </span>
          <div style={{ display: 'flex', gap: '0.25rem' }}>
            <button
              type="button"
              aria-pressed={trainerMode === 'find-on-map'}
              onClick={() => {
                setTrainerMode('find-on-map');
                loadTrainerRound(trainerCategory, 'find-on-map');
              }}
              style={{
                padding: '0.25rem 0.6rem',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: trainerMode === 'find-on-map' ? '700' : '500',
                background: trainerMode === 'find-on-map' ? '#047857' : 'var(--surface-2)',
                color: trainerMode === 'find-on-map' ? '#ffffff' : 'var(--text-secondary)',
                border: '1px solid ' + (trainerMode === 'find-on-map' ? '#047857' : 'var(--border)'),
                cursor: 'pointer'
              }}
            >
              Find on map
            </button>

            <button
              type="button"
              aria-pressed={trainerMode === 'name-the-place'}
              onClick={() => {
                setTrainerMode('name-the-place');
                loadTrainerRound(trainerCategory, 'name-the-place');
              }}
              style={{
                padding: '0.25rem 0.6rem',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: trainerMode === 'name-the-place' ? '700' : '500',
                background: trainerMode === 'name-the-place' ? '#047857' : 'var(--surface-2)',
                color: trainerMode === 'name-the-place' ? '#ffffff' : 'var(--text-secondary)',
                border: '1px solid ' + (trainerMode === 'name-the-place' ? '#047857' : 'var(--border)'),
                cursor: 'pointer'
              }}
            >
              Name the place
            </button>
          </div>
        </div>
      )}

      {/* Main Arena Content */}
      {isNameThePlace ? (
        /* Name the Place Mode: Side-by-Side Split Layout (Map on Left, Question & Options on Right) */
        <Card style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', flex: 1, boxShadow: 'var(--glass-shadow)' }}>
          <div className="map-arena-split-layout">
            
            {/* Left Column: Interactive Map */}
            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <div
                className="map-arena-map-frame"
                style={{
                  flex: 1,
                  minHeight: '450px',
                  position: 'relative',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)'
                }}
              >
                <SvgInteractiveMap
                  mapData={mapData}
                  targetFeature={currentFeature}
                  questionMode={activeQuestionType}
                  feedback={feedback}
                  showSolution={showSolution}
                  onFeatureClick={handleFeatureClick}
                  disabled={true}
                />
              </div>
              <p style={{
                textAlign: 'center',
                fontSize: '0.78rem',
                color: 'var(--text-tertiary)',
                margin: '0.65rem 0 0'
              }}>
                Pinch or scroll to zoom, drag to move the map.
              </p>
            </div>

            {/* Right Column: Question & Multiple Choice Options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', minWidth: 0, justifyContent: 'space-between' }}>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {/* Question Header Card */}
                <div style={{
                  background: 'var(--surface-2)',
                  border: '1.5px solid var(--border)',
                  borderRadius: '12px',
                  padding: '1.1rem 1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.4rem'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
                        Identify the highlighted region:
                      </div>
                      <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                        Which {currentCategory.singular} is highlighted?
                      </div>
                    </div>

                    {/* Feedback Status Chip */}
                    {feedback && (
                      <div style={{
                        padding: '0.35rem 0.85rem',
                        borderRadius: '999px',
                        fontSize: '0.85rem',
                        fontWeight: '800',
                        whiteSpace: 'nowrap',
                        background: feedback.ok ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                        color: feedback.ok ? '#10b981' : '#ef4444',
                        border: `1px solid ${feedback.ok ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                        flexShrink: 0
                      }}>
                        {feedback.ok ? 'Right!' : 'Not quite'}
                      </div>
                    )}
                  </div>

                  {showSolution && currentFeature?.properties?.subtitle && (
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
                      {currentFeature.properties.subtitle}
                    </div>
                  )}
                </div>

                {/* Multiple Choice Options List */}
                <div className="map-arena-options-grid" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Select one option:
                  </div>

                  {currentOptions.map((option, idx) => {
                    const isSelected = selectedOptionId === option.id;
                    const isCorrect = option.id === currentFeature?.properties?.name || option.isCorrect;
                    const optionLetter = ['A', 'B', 'C', 'D'][idx] || (idx + 1);
                    
                    let btnBg = 'var(--surface)';
                    let btnBorder = 'var(--border)';
                    let btnColor = 'var(--text-primary)';

                    if (optionAnswered) {
                      if (isCorrect) {
                        btnBg = 'rgba(16, 185, 129, 0.15)';
                        btnBorder = '#10b981';
                        btnColor = '#10b981';
                      } else if (isSelected && !isCorrect) {
                        btnBg = 'rgba(239, 68, 68, 0.15)';
                        btnBorder = '#ef4444';
                        btnColor = '#ef4444';
                      }
                    }

                    return (
                      <button
                        key={option.id}
                        className="map-arena-option-btn"
                        onClick={() => handleOptionSelect(option)}
                        disabled={optionAnswered}
                        style={{
                          background: btnBg,
                          border: `1.5px solid ${btnBorder}`,
                          borderRadius: '10px',
                          padding: '0.85rem 1rem',
                          textAlign: 'left',
                          fontSize: '0.95rem',
                          fontWeight: '700',
                          color: btnColor,
                          cursor: optionAnswered ? 'default' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.75rem',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: '26px',
                            height: '26px',
                            borderRadius: '6px',
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                            fontSize: '0.8rem',
                            fontWeight: '800',
                            color: 'var(--text-secondary)',
                            flexShrink: 0
                          }}>
                            {optionLetter}
                          </span>
                          <span style={{ wordBreak: 'break-word' }}>{option.name}</span>
                        </div>
                        <div style={{ flexShrink: 0 }}>
                          {optionAnswered && isCorrect && <CheckCircle2 size={20} color="#10b981" />}
                          {optionAnswered && isSelected && !isCorrect && <XCircle size={20} color="#ef4444" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Educational Fact Callout */}
                {isAnswered && currentFeature?.properties?.fact && (
                  <div style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '10px',
                    background: 'rgba(4, 120, 87, 0.08)',
                    border: '1px solid rgba(4, 120, 87, 0.2)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.6rem',
                    fontSize: '0.875rem',
                    color: 'var(--text-primary)',
                    lineHeight: '1.45'
                  }}>
                    <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>💡</span>
                    <div>
                      <strong style={{ color: '#047857' }}>Did You Know? </strong>
                      <span>{currentFeature.properties.fact}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Actions: Stop & Next */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
                <Button
                  variant="ghost"
                  onClick={() => navigate('/dashboard')}
                  style={{
                    padding: '0.5rem 1rem',
                    fontSize: '0.85rem',
                    color: 'var(--text-secondary)'
                  }}
                >
                  Stop
                </Button>

                {isAnswered && (
                  <Button
                    onClick={handleNextQuestion}
                    style={{
                      padding: '0.6rem 1.35rem',
                      fontSize: '0.92rem',
                      fontWeight: '800',
                      background: '#047857',
                      borderColor: '#047857',
                      color: '#ffffff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      boxShadow: '0 2px 8px rgba(4, 120, 87, 0.3)'
                    }}
                  >
                    <span>{currentIdx + 1 >= questions.length ? 'See Results' : 'Next Question'}</span>
                    <ArrowRight size={16} />
                  </Button>
                )}
              </div>

            </div>
          </div>
        </Card>
      ) : (
        /* Find on Map Mode: Centered Layout with Top Question Header */
        <Card style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', flex: 1, boxShadow: 'var(--glass-shadow)' }}>
          
          {/* Question Prompt Header with Status Chip & Top Action Button */}
          <div style={{
            background: 'var(--surface)',
            border: '1.5px solid var(--border)',
            borderRadius: '10px',
            padding: '0.85rem 1.25rem',
            marginBottom: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            minHeight: '64px'
          }}>
            <div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
                {currentFeature?.geometry?.type === 'Point' && (currentCategory.pack === 'world' || currentFeature.properties?.countryMatch)
                  ? 'Find this capital / location:'
                  : `Find this ${currentCategory.singular}:`}
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '0.1rem' }}>
                {currentFeature?.properties?.name}
              </div>
              {currentFeature?.properties?.subtitle && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem', fontWeight: '600' }}>
                  {currentFeature.properties.subtitle}
                </div>
              )}
            </div>

            {/* Right Action & Status Container: Feedback Chip & Show Me / Next Question */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              flexShrink: 0
            }}>
              {/* SIBAQ Status Chip */}
              {feedback && (
                <div style={{
                  padding: '0.35rem 0.85rem',
                  borderRadius: '999px',
                  fontSize: '0.85rem',
                  fontWeight: '800',
                  whiteSpace: 'nowrap',
                  background: feedback.ok ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                  color: feedback.ok ? '#10b981' : '#ef4444',
                  border: `1px solid ${feedback.ok ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`
                }}>
                  {feedback.ok
                    ? 'Right'
                    : feedback.tappedName && feedback.tappedName !== 'skipped'
                    ? `That's ${feedback.tappedName}`
                    : 'Here it is'}
                </div>
              )}

              {/* Action Button: Show Me or Next Question */}
              {isAnswered ? (
                <Button
                  onClick={handleNextQuestion}
                  style={{
                    padding: '0.5rem 1.1rem',
                    fontSize: '0.9rem',
                    fontWeight: '800',
                    background: '#047857',
                    borderColor: '#047857',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 8px rgba(4, 120, 87, 0.25)',
                    cursor: 'pointer'
                  }}
                >
                  <span>{currentIdx + 1 >= questions.length ? 'See Results' : 'Next Question'}</span>
                  <ArrowRight size={16} />
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={handleShowMe}
                  style={{
                    padding: '0.5rem 1rem',
                    fontSize: '0.85rem',
                    fontWeight: '700',
                    whiteSpace: 'nowrap',
                    cursor: 'pointer'
                  }}
                >
                  Show me
                </Button>
              )}
            </div>
          </div>

          {/* 100% Vector Self-Contained SVG Map */}
          <div className="find-on-map-frame" style={{ flex: 1, minHeight: '380px', position: 'relative' }}>
            <SvgInteractiveMap
              mapData={mapData}
              targetFeature={currentFeature}
              questionMode={activeQuestionType}
              feedback={feedback}
              showSolution={showSolution}
              onFeatureClick={handleFeatureClick}
              disabled={isAnswered}
            />
          </div>

          {/* Educational Fact Callout */}
          {isAnswered && currentFeature?.properties?.fact && (
            <div style={{
              marginTop: '0.85rem',
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              background: 'rgba(4, 120, 87, 0.08)',
              border: '1px solid rgba(4, 120, 87, 0.2)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.6rem',
              fontSize: '0.875rem',
              color: 'var(--text-primary)',
              lineHeight: '1.45'
            }}>
              <span style={{ fontSize: '1.1rem', flexShrink: 0 }}>💡</span>
              <div>
                <strong style={{ color: '#047857' }}>Did You Know? </strong>
                <span>{currentFeature.properties.fact}</span>
              </div>
            </div>
          )}

          {/* Footer Actions (Stop & optional bottom Next Question) */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginTop: '1rem' }}>
            <Button
              variant="ghost"
              onClick={() => navigate('/dashboard')}
              style={{
                padding: '0.5rem 1rem',
                fontSize: '0.85rem',
                color: 'var(--text-secondary)'
              }}
            >
              Stop
            </Button>

            {isAnswered && (
              <Button
                onClick={handleNextQuestion}
                style={{
                  padding: '0.5rem 1.25rem',
                  fontSize: '0.9rem',
                  fontWeight: '700',
                  background: '#047857',
                  borderColor: '#047857',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem'
                }}
              >
                <span>{currentIdx + 1 >= questions.length ? 'See Results' : 'Next Question'}</span>
                <ArrowRight size={16} />
              </Button>
            )}
          </div>

          <p style={{
            textAlign: 'center',
            fontSize: '0.78rem',
            color: 'var(--text-tertiary)',
            margin: '0.75rem 0 0'
          }}>
            Pinch or scroll to zoom, drag to move the map.
          </p>
        </Card>
      )}
    </div>
  );
};

export default MapArena;
