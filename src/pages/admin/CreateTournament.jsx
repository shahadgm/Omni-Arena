import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import PageHeader from '../../components/ui/PageHeader';
import { SkeletonCardGrid } from '../../components/ui/Skeleton';
import { toast } from '../../components/ui/Toast';
import { ConfirmModal, AlertModal } from '../../components/ui/Modal';
import NewMapSetModal from '../../components/map/NewMapSetModal';
import TournamentFormatConfig from '../../components/admin/TournamentFormatConfig';
import BlindPassagePrintModal from '../../components/admin/BlindPassagePrintModal';
import {
  TOURNAMENT_STEPS,
  FORMAT_OPTIONS,
  getLocalTimezoneLabel,
  formatWindowDuration,
  TournamentStepper,
  EditMetadataBanner,
  TournamentReviewStep
} from '../../components/admin/TournamentWizardSteps';
import { dbService, authService } from '../../services/db';
import {
  createDefaultQuizQuestion,
  parseQuizImportText,
  validateQuizQuestionsClient
} from '../../../api/_lib/quizQuestions.js';
import {
  Trash2, Globe, Lock, Key, RefreshCw, AlertCircle,
  ArrowLeft, ArrowRight, Clock, Calendar, UserCheck, Send, CheckCircle2
} from 'lucide-react';

const MapPinPickerModal = React.lazy(() => import('../../components/map/MapPinPickerModal'));
const MapPresetPickerModal = React.lazy(() => import('../../components/map/MapPresetPickerModal'));

const DEFAULT_CUSTOM_SECTIONS = [{ language: 'English', text: '', dir: 'ltr' }];
const DEFAULT_QUIZ_QUESTIONS = [{ type: 'mcq', section: 'General', question: '', options: ['', '', '', ''], correctOptionIndex: 0, correctAnswer: '', timeLimitSec: 30, points: 1 }];
const DEFAULT_PUZZLES = [{ type: 'nonogram', size: '10x10', customGrid: '' }];
const DEFAULT_MAP_LOCATIONS = [{ prompt: 'Spot India', lat: 20.5937, lng: 78.9629, radiusKm: 500, fact: 'Home to the ancient Indus Valley Civilization and the Himalayas.' }];
const DEFAULT_CROSSWORD = 'planet Celestial body orbiting a star\natom Smallest unit of a chemical element\nember Glowing fragment from a dying fire\norbit Curved gravitational path around a star\ntrees Tall woody plants producing oxygen\nforge Shape metal with heat and hammer';

const toLocalInputValue = (dateObj) => {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (isNaN(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const WEAK_CODES_CLIENT = new Set([
  '123456', '654321', '012345', 'ABCDEF', 'QWERTY', 'ASDFGH', 'ZXCVBN',
  '123123', 'ABCABC', 'OMNI00', 'ADMIN1', 'TEST12', 'TEST01', 'AAAAAA',
  '000000', '111111', '222222', '333333', '444444', '555555', '666666',
  '777777', '888888', '999999'
]);

function buildOrderedCrosswordLayout(clg, entries) {
  const layout = clg.generateLayout(entries);
  if (!layout || !Array.isArray(layout.table) || layout.table.length === 0) {
    return {
      error: 'Could not generate a crossword from these words. Try adding words with more common crossing letters.',
      layout: null
    };
  }
  const resultList = Array.isArray(layout.result) ? layout.result : [];
  const unplaced = resultList.filter(
    (r) => !r || r.orientation === 'none' || !Number.isInteger(r.startx) || !Number.isInteger(r.starty) || r.startx < 1 || r.starty < 1
  );
  if (unplaced.length > 0) {
    const names = unplaced.map((u) => `"${u.answer || 'word'}"`).join(', ');
    return {
      error: `The word ${names} could not intersect with the other words on the crossword grid. Adjust or replace it so every clue fits.`,
      layout: null
    };
  }

  // Assign deterministic clue numbers strictly in grid reading order (top-to-bottom, left-to-right)
  const sortedPlaced = [...resultList].sort((a, b) => (a.starty - b.starty) || (a.startx - b.startx));
  const cellPosMap = new Map();
  let nextNum = 1;
  const renumberedResult = sortedPlaced.map((item) => {
    const cellKey = `${item.starty},${item.startx}`;
    let pos = cellPosMap.get(cellKey);
    if (!pos) {
      pos = nextNum++;
      cellPosMap.set(cellKey, pos);
    }
    return { ...item, position: pos };
  });

  return {
    error: null,
    layout: {
      ...layout,
      result: renumberedResult
    }
  };
}

function validateMapLocationsConfig(locs, mapCategory) {
  if (!Array.isArray(locs) || locs.length === 0) {
    return 'At least one map location is required.';
  }
  const isIndiaCategory = String(mapCategory || '').startsWith('india-');
  for (let i = 0; i < locs.length; i++) {
    const l = locs[i];
    const prompt = (l?.prompt || l?.name || '').trim();
    if (!prompt) {
      return `Location #${i + 1} must have a target prompt/name.`;
    }
    const lat = Number(l?.lat);
    const lng = Number(l?.lng);
    const radiusKm = Number(l?.radiusKm);
    if (l?.lat === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      return `Location "${prompt}" has invalid latitude (${l?.lat}). Must be between -90 and 90.`;
    }
    if (l?.lng === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return `Location "${prompt}" has invalid longitude (${l?.lng}). Must be between -180 and 180.`;
    }
    if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
      return `Location "${prompt}" must have a positive radius (km).`;
    }
    if (isIndiaCategory && (lat < 5 || lat > 38 || lng < 67 || lng > 98)) {
      return `Location "${prompt}" (${lat.toFixed(2)}, ${lng.toFixed(2)}) falls outside India's map bounds. Switch category to World Countries or fix coordinates.`;
    }
  }
  return null;
}

const CreateTournament = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  // Step 1: Basic Information
  const [name, setName] = useState('');
  const [gameType, setGameType] = useState('typing');
  const [type, setType] = useState('English');

  // Step 2: Format Specific Configuration
  const [typingMode, setTypingMode] = useState('standard'); // 'standard' | 'blind'
  const [blindPassage, setBlindPassage] = useState('');
  const [showBlindPrintModal, setShowBlindPrintModal] = useState(false);
  const [useCustomText, setUseCustomText] = useState(false);
  const [customSections, setCustomSections] = useState(DEFAULT_CUSTOM_SECTIONS);
  const [quizQuestions, setQuizQuestions] = useState(DEFAULT_QUIZ_QUESTIONS);
  const [bulkText, setBulkText] = useState('');
  const [puzzles, setPuzzles] = useState(DEFAULT_PUZZLES);
  const [mapCategory, setMapCategory] = useState('india-states');
  const [mapQuestionType, setMapQuestionType] = useState('find-on-map');
  const [mapLocations, setMapLocations] = useState(DEFAULT_MAP_LOCATIONS);
  const [activeMapPickerIdx, setActiveMapPickerIdx] = useState(null);
  const [showMapPresetsModal, setShowMapPresetsModal] = useState(false);
  const [showNewMapSetModal, setShowNewMapSetModal] = useState(false);
  const [showMapBulk, setShowMapBulk] = useState(false);
  const [mapBulkText, setMapBulkText] = useState('');
  const [crosswordText, setCrosswordText] = useState(DEFAULT_CROSSWORD);
  const [crosswordPreview, setCrosswordPreview] = useState(null);
  const [strategyDifficulty, setStrategyDifficulty] = useState('medium');
  const [turnTimeSec, setTurnTimeSec] = useState(180);

  // Step 3: Schedule & Duration
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [timeLimit, setTimeLimit] = useState(0);

  // Step 4: Access & Participation
  const [isPrivate, setIsPrivate] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [hideLeaderboard, setHideLeaderboard] = useState(false);
  const [showQuizAnswers, setShowQuizAnswers] = useState(false);
  const [isUnauthLoad, setIsUnauthLoad] = useState(false);

  // Wizard UI, Validation & Submission State
  const [currentStep, setCurrentStep] = useState(0);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState(0);
  const [fieldErrors, setFieldErrors] = useState({});
  const [stepErrors, setStepErrors] = useState({});
  const [tournamentData, setTournamentData] = useState(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loadRetryTick, setLoadRetryTick] = useState(0);
  const [isAdminHost, setIsAdminHost] = useState(() => authService.isAdmin());
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingDeleteModal, setPendingDeleteModal] = useState(false);
  const [pendingPublishConfirm, setPendingPublishConfirm] = useState(null);
  const [pendingLeavePath, setPendingLeavePath] = useState(null);
  const [alertInfo, setAlertInfo] = useState(null);
  const allowNavigationRef = useRef(false);

  const showAlert = useCallback((message, title = 'Notice', variant = 'warning', onConfirm = null) => {
    setAlertInfo({ message, title, variant, onConfirm });
  }, []);

  const buildSnapshot = useCallback((overrides = {}) => ({
    basic: JSON.stringify({
      name: (overrides.name ?? name).trim(),
      gameType: overrides.gameType ?? gameType
    }),
    config: JSON.stringify({
      type: overrides.type ?? type,
      typingMode: overrides.typingMode ?? typingMode,
      blindPassage: overrides.blindPassage ?? blindPassage,
      useCustomText: overrides.useCustomText ?? useCustomText,
      customSections: overrides.customSections ?? customSections,
      quizQuestions: overrides.quizQuestions ?? quizQuestions,
      puzzles: overrides.puzzles ?? puzzles,
      mapCategory: overrides.mapCategory ?? mapCategory,
      mapQuestionType: overrides.mapQuestionType ?? mapQuestionType,
      mapLocations: overrides.mapLocations ?? mapLocations,
      crosswordText: overrides.crosswordText ?? crosswordText,
      strategyDifficulty: overrides.strategyDifficulty ?? strategyDifficulty,
      turnTimeSec: Number(overrides.turnTimeSec ?? turnTimeSec) || 180
    }),
    schedule: JSON.stringify({
      startTime: overrides.startTime ?? startTime,
      endTime: overrides.endTime ?? endTime,
      timeLimit: Number(overrides.timeLimit ?? timeLimit) || 0
    }),
    access: JSON.stringify({
      isPrivate: Boolean(overrides.isPrivate ?? isPrivate),
      accessCode: (overrides.accessCode ?? accessCode).trim().toUpperCase(),
      hideLeaderboard: Boolean(overrides.hideLeaderboard ?? hideLeaderboard),
      showQuizAnswers: Boolean(overrides.showQuizAnswers ?? showQuizAnswers)
    })
  }), [
    name, gameType, type, typingMode, blindPassage, useCustomText, customSections, quizQuestions, puzzles,
    mapCategory, mapQuestionType, mapLocations, crosswordText, strategyDifficulty, turnTimeSec,
    startTime, endTime, timeLimit, isPrivate, accessCode, hideLeaderboard, showQuizAnswers
  ]);

  const [initialSnapshot, setInitialSnapshot] = useState(() => buildSnapshot({
    name: '',
    gameType: 'typing',
    type: 'English',
    typingMode: 'standard',
    blindPassage: '',
    useCustomText: false,
    customSections: DEFAULT_CUSTOM_SECTIONS,
    quizQuestions: DEFAULT_QUIZ_QUESTIONS,
    puzzles: DEFAULT_PUZZLES,
    mapCategory: 'india-states',
    mapQuestionType: 'find-on-map',
    mapLocations: DEFAULT_MAP_LOCATIONS,
    crosswordText: DEFAULT_CROSSWORD,
    strategyDifficulty: 'medium',
    turnTimeSec: 180,
    startTime: '',
    endTime: '',
    timeLimit: 0,
    isPrivate: false,
    accessCode: '',
    hideLeaderboard: false,
    showQuizAnswers: false
  }));

  const currentSnapshot = useMemo(() => buildSnapshot(), [buildSnapshot]);

  const changedSections = useMemo(() => {
    const diffs = [];
    if (currentSnapshot.basic !== initialSnapshot.basic) diffs.push('Basic Info');
    if (currentSnapshot.config !== initialSnapshot.config) diffs.push('Configuration');
    if (currentSnapshot.schedule !== initialSnapshot.schedule) diffs.push('Schedule');
    if (currentSnapshot.access !== initialSnapshot.access) diffs.push('Access');
    return diffs;
  }, [currentSnapshot, initialSnapshot]);

  const hasUnsavedChanges = isUnlocked && changedSections.length > 0;

  const generateRandomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setAccessCode(result);
    setFieldErrors(prev => ({ ...prev, accessCode: '' }));
  };

  useEffect(() => {
    let active = true;
    const withTimeout = (promise, ms = 8000, msg = 'Timed out while loading tournament builder.') =>
      Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error(msg)), ms))
      ]);

    const checkAccessAndLoad = async () => {
      setLoadError('');
      setIsUnauthLoad(false);
      setIsUnlocked(false);

      if (!authService.isAuthenticated()) {
        if (active) {
          setIsUnauthLoad(true);
          setLoadError('Sign in with a Google or registered Member account to host or edit tournaments.');
        }
        return;
      }
      if (authService.isGuest()) {
        if (active) {
          setIsUnauthLoad(true);
          setLoadError('Guest sessions cannot create or manage tournaments. Sign in with a registered or Google account to host.');
        }
        return;
      }

      try {
        const verifiedAdmin = await withTimeout(
          authService.refreshAdminClaim(),
          8000,
          'Timed out verifying your account session. Please retry.'
        );
        if (!active) return;
        setIsAdminHost(Boolean(verifiedAdmin));

        if (id) {
          const t = await withTimeout(
            dbService.getAdminTournament(id),
            8000,
            'Timed out loading tournament settings. Please check your connection and retry.'
          );
          if (!active) return;
          if (!t) {
            setLoadError('Tournament not found or you do not have permission to edit it.');
            return;
          }
          setTournamentData(t);

          const loadedName = t.name || '';
          let loadedGameType = t.gameType || 'typing';
          const loadedType = t.type || 'English';
          const loadedStart = t.startTime ? toLocalInputValue(t.startTime) : '';
          const loadedEnd = t.endTime ? toLocalInputValue(t.endTime) : '';
          const loadedTimeLimit = t.timeLimit || 0;
          const loadedIsPrivate = Boolean(t.isPrivate);
          const loadedAccessCode = t.isPrivate ? (t.accessCode || '') : '';
          const loadedHideLb = Boolean(t.hideLeaderboard);
          const loadedTypingMode = t.typingMode === 'blind' ? 'blind' : 'standard';
          const loadedBlindPassage = typeof t.blindPassage === 'string' ? t.blindPassage : '';
          const loadedShowQuiz = Boolean(t.showQuizAnswers);
          const loadedUseCustom = Boolean(t.customText);
          const loadedCustomSections = t.customText || DEFAULT_CUSTOM_SECTIONS;
          const loadedQuiz = t.quizQuestions
            ? t.quizQuestions.map(q => ({
                ...q,
                type: q.type || 'mcq',
                section: q.section || 'General',
                correctAnswer: q.correctAnswer || '',
                points: q.points || 1
              }))
            : DEFAULT_QUIZ_QUESTIONS;

          let loadedPuzzles = DEFAULT_PUZZLES;
          if (t.puzzles) {
            loadedPuzzles = t.puzzles.map(p => ({
              ...p,
              customGrid: p.customGrid ? JSON.stringify(p.customGrid, null, 2) : ''
            }));
          } else if (t.gameType === 'nonogram' || t.gameType === 'shikaku' || t.gameType === 'sudoku') {
            loadedGameType = 'logic-puzzle';
            loadedPuzzles = [{
              type: t.gameType,
              size: t.gameType === 'sudoku' ? (t.difficulty || t.puzzleSize || 'medium') : (t.puzzleSize || '7x7'),
              customGrid: t.customPuzzle ? JSON.stringify(t.customPuzzle, null, 2) : ''
            }];
          }

          const loadedMapLocs = t.mapLocations || DEFAULT_MAP_LOCATIONS;
          const loadedMapCat = t.category || 'india-states';
          const loadedMapQType = t.questionType || 'find-on-map';
          const loadedCrossword = t.crosswordText || DEFAULT_CROSSWORD;
          const loadedStrategyDiff = t.strategyDifficulty || 'medium';
          const loadedTurnTimeSec = Number(t.turnTimeSec) || 180;

          setName(loadedName);
          setGameType(loadedGameType);
          setType(loadedType);
          setTypingMode(loadedTypingMode);
          setBlindPassage(loadedBlindPassage);
          setStartTime(loadedStart);
          setEndTime(loadedEnd);
          setTimeLimit(loadedTimeLimit);
          setIsPrivate(loadedIsPrivate);
          setAccessCode(loadedAccessCode);
          setHideLeaderboard(loadedHideLb);
          setShowQuizAnswers(loadedShowQuiz);
          setUseCustomText(loadedUseCustom);
          setCustomSections(loadedCustomSections);
          setQuizQuestions(loadedQuiz);
          setPuzzles(loadedPuzzles);
          setMapLocations(loadedMapLocs);
          setMapCategory(loadedMapCat);
          setMapQuestionType(loadedMapQType);
          setCrosswordText(loadedCrossword);
          setStrategyDifficulty(loadedStrategyDiff);
          setTurnTimeSec(loadedTurnTimeSec);

          setInitialSnapshot(buildSnapshot({
            name: loadedName,
            gameType: loadedGameType,
            type: loadedType,
            typingMode: loadedTypingMode,
            blindPassage: loadedBlindPassage,
            useCustomText: loadedUseCustom,
            customSections: loadedCustomSections,
            quizQuestions: loadedQuiz,
            puzzles: loadedPuzzles,
            mapCategory: loadedMapCat,
            mapQuestionType: loadedMapQType,
            mapLocations: loadedMapLocs,
            crosswordText: loadedCrossword,
            strategyDifficulty: loadedStrategyDiff,
            turnTimeSec: loadedTurnTimeSec,
            startTime: loadedStart,
            endTime: loadedEnd,
            timeLimit: loadedTimeLimit,
            isPrivate: loadedIsPrivate,
            accessCode: loadedAccessCode,
            hideLeaderboard: loadedHideLb,
            showQuizAnswers: loadedShowQuiz
          }));
          setMaxUnlockedStep(TOURNAMENT_STEPS.length - 1);
          setIsUnlocked(true);
        } else {
          setIsUnlocked(true);
        }
      } catch (err) {
        if (active) {
          setLoadError(err?.message || 'Unable to load tournament builder. Please try again.');
        }
      }
    };

    checkAccessAndLoad();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, navigate, loadRetryTick]);

  // Warn before browser refresh / tab close with unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const handleBeforeUnload = (e) => {
      if (allowNavigationRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Warn before leaving via internal links (<Link> / Navbar / Footer) with unsaved changes
  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const handleDocClick = (e) => {
      if (allowNavigationRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const anchor = e.target.closest('a[href]');
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;

      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#')) return;
      try {
        const dest = new URL(anchor.href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        const targetPath = `${dest.pathname}${dest.search}${dest.hash}`;
        const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (targetPath !== currentPath) {
          e.preventDefault();
          e.stopPropagation();
          setPendingLeavePath(targetPath);
        }
      } catch {
        // Ignore malformed URLs
      }
    };

    document.addEventListener('click', handleDocClick, true);
    return () => document.removeEventListener('click', handleDocClick, true);
  }, [hasUnsavedChanges]);

  const safeNavigateAway = (path) => {
    allowNavigationRef.current = true;
    navigate(path);
  };

  // Typing Handlers
  const handleAddSection = () => {
    setCustomSections([...customSections, { language: 'English', text: '', dir: 'ltr' }]);
  };

  const handleUpdateSection = (idx, field, value) => {
    const updated = [...customSections];
    updated[idx] = { ...updated[idx], [field]: value };
    if (field === 'language') {
      updated[idx].dir = (value === 'Arabic' || value === 'Urdu') ? 'rtl' : 'ltr';
    }
    setCustomSections(updated);
  };

  const handleRemoveSection = (idx) => {
    setCustomSections(customSections.filter((_, i) => i !== idx));
  };

  // Quiz Handlers
  const handleAddQuizQuestion = () => {
    setQuizQuestions((prev) => {
      const lastSection = prev.length > 0 ? prev[prev.length - 1].section || 'General' : 'General';
      return [...prev, createDefaultQuizQuestion('mcq', { section: lastSection })];
    });
  };

  const handleUpdateQuizQuestion = (idx, fieldOrPatch, value) => {
    setQuizQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== idx) return q;
        if (fieldOrPatch && typeof fieldOrPatch === 'object') {
          return { ...q, ...fieldOrPatch };
        }
        if (fieldOrPatch === 'type') {
          return createDefaultQuizQuestion(value, {
            section: q.section || 'General',
            question: q.question || '',
            imageUrl: q.imageUrl || '',
            timeLimitSec: q.timeLimitSec || 30,
            points: q.points || 1
          });
        }
        return { ...q, [fieldOrPatch]: value };
      })
    );
  };

  const handleUpdateQuizOption = (qIdx, optIdx, value) => {
    setQuizQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...(q.options || ['', '', '', ''])];
        nextOpts[optIdx] = value;
        return { ...q, options: nextOpts };
      })
    );
  };

  const handleRemoveQuizQuestion = (idx) => {
    setQuizQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleBulkImportQuiz = () => {
    if (!bulkText.trim()) return;
    try {
      const newQs = parseQuizImportText(bulkText, { defaultDurationSec: 30, defaultPoints: 1 });
      if (newQs.length === 0) {
        throw new Error('No valid quiz questions found in input.');
      }
      const hasOnlyBlankFirst = quizQuestions.length === 1 && !quizQuestions[0].question.trim();
      setQuizQuestions(hasOnlyBlankFirst ? newQs : [...quizQuestions, ...newQs]);
      setBulkText('');
      toast.success(`Imported ${newQs.length} quiz question${newQs.length === 1 ? '' : 's'}.`);
    } catch (err) {
      showAlert(`Error importing quiz questions: ${err.message}`, 'Import Error', 'danger');
    }
  };

  // Map Handlers
  const handleSaveNewMapSet = (newSet) => {
    if (newSet.title && !name.trim()) setName(newSet.title);
    if (newSet.category) setMapCategory(newSet.category);
    if (newSet.questionType) setMapQuestionType(newSet.questionType);
    setMapLocations(newSet.locations);
    toast.success(`Loaded map set "${newSet.title}" (${newSet.locations.length} locations).`);
  };

  const handleBulkImportMap = () => {
    if (!mapBulkText.trim()) return;
    try {
      const lines = mapBulkText.split('\n').filter(l => l.trim());
      const newLocs = [];
      for (const line of lines) {
        const parts = line.includes('|') ? line.split('|').map(s => s.trim()) : line.split('\t').map(s => s.trim());
        if (parts.length >= 3) {
          const prompt = parts[0];
          const lat = parseFloat(parts[1]);
          const lng = parseFloat(parts[2]);
          const radiusKm = parts[3] ? parseInt(parts[3], 10) : 150;
          const fact = parts[4] || '';
          if (!isNaN(lat) && !isNaN(lng)) {
            newLocs.push({ prompt, lat, lng, radiusKm, fact });
          }
        }
      }
      if (newLocs.length > 0) {
        setMapLocations(prev => [...prev, ...newLocs]);
        setMapBulkText('');
        setShowMapBulk(false);
        toast.success(`Imported ${newLocs.length} map locations.`);
      } else {
        showAlert('Could not parse map lines. Use: "Prompt | Lat | Lng | Radius"', 'Format Error', 'warning');
      }
    } catch (err) {
      showAlert(`Error parsing text: ${err.message}`, 'Import Error', 'danger');
    }
  };

  // Crossword Preview
  const parseCrosswordEntries = (text) => {
    const lines = text.split('\n').filter(l => l.trim());
    if (lines.length === 0) {
      return { error: 'Please enter at least one word and clue pair.', entries: null };
    }
    const entries = [];
    for (const line of lines) {
      const firstSpaceIndex = line.indexOf(' ');
      if (firstSpaceIndex === -1) {
        return { error: `Invalid line format: "${line}". Must be "word clue".`, entries: null };
      }
      const word = line.substring(0, firstSpaceIndex).trim().toLowerCase();
      const clue = line.substring(firstSpaceIndex + 1).trim();
      if (!word || !clue) {
        return { error: `Missing word or clue on line: "${line}".`, entries: null };
      }
      entries.push({ answer: word, clue });
    }
    return { error: null, entries };
  };

  // Clear inline Step 2 errors immediately once underlying configuration updates to valid state
  useEffect(() => {
    setFieldErrors((prev) => {
      let next = prev;
      const clearKey = (k) => {
        if (next[k]) {
          if (next === prev) next = { ...prev };
          delete next[k];
        }
      };
      if (prev.customText && (!useCustomText || (customSections.length > 0 && customSections.every(s => s.text.trim())))) {
        clearKey('customText');
      }
      if (prev.blindPassage && blindPassage.trim()) clearKey('blindPassage');
      if (prev.quiz && !validateQuizQuestionsClient(quizQuestions)) clearKey('quiz');
      if (prev.logic && puzzles.length > 0) {
        let logicOk = true;
        for (const p of puzzles) {
          if (p.customGrid && p.customGrid.trim()) {
            try {
              const parsed = JSON.parse(p.customGrid);
              if (!Array.isArray(parsed) || parsed.length === 0 || !Array.isArray(parsed[0])) logicOk = false;
            } catch (_e) {
              logicOk = false;
            }
          }
        }
        if (logicOk) clearKey('logic');
      }
      if (prev.map && !validateMapLocationsConfig(mapLocations, mapCategory)) clearKey('map');
      if (prev.crossword) clearKey('crossword');
      return next;
    });
  }, [useCustomText, customSections, blindPassage, quizQuestions, puzzles, mapLocations, mapCategory, crosswordText]);

  const handlePreviewCrossword = async () => {
    const { error, entries } = parseCrosswordEntries(crosswordText);
    if (error) {
      showAlert(error, 'Format Error', 'warning');
      return;
    }
    try {
      const { default: clg } = await import('crossword-layout-generator');
      const { error: layoutErr, layout } = buildOrderedCrosswordLayout(clg, entries);
      if (layoutErr || !layout) {
        showAlert(layoutErr || 'Could not generate a crossword from these words.', 'Generation Issue', 'warning');
        setCrosswordPreview(null);
      } else {
        setCrosswordPreview(layout.table);
        setFieldErrors(prev => ({ ...prev, crossword: '' }));
      }
    } catch (err) {
      showAlert(`Error generating preview: ${err.message}`, 'Preview Error', 'danger');
    }
  };

  // Step Validation
  const validateStep = useCallback((stepIdx) => {
    const errs = {};

    if (stepIdx === 0) {
      const trimmed = name.trim();
      if (!trimmed) errs.name = 'Tournament name is required.';
      else if (trimmed.length > 100) errs.name = 'Tournament name must be 100 characters or fewer.';
    }

    if (stepIdx === 1) {
      if (gameType === 'typing' && typingMode === 'blind') {
        if (!blindPassage.trim()) {
          errs.blindPassage = 'Enter the complete reference passage for Blind Typing.';
        }
      } else if (gameType === 'typing' && useCustomText) {
        if (customSections.length === 0 || customSections.some(s => !s.text.trim())) {
          errs.customText = 'Fill in every custom text section or disable "Use Custom Text".';
        }
      } else if (gameType === 'quiz') {
        const quizErr = validateQuizQuestionsClient(quizQuestions);
        if (quizErr) {
          errs.quiz = quizErr;
        }
      } else if (gameType === 'logic-puzzle') {
        if (puzzles.length === 0) {
          errs.logic = 'At least one puzzle stage is required.';
        } else {
          for (const p of puzzles) {
            if (p.customGrid && p.customGrid.trim()) {
              try {
                const parsed = JSON.parse(p.customGrid);
                if (!Array.isArray(parsed) || parsed.length === 0 || !Array.isArray(parsed[0])) {
                  errs.logic = 'Custom Grid JSON must be a valid non-empty 2D array.';
                  break;
                }
              } catch (err) {
                errs.logic = `Invalid Custom Grid JSON: ${err.message}`;
                break;
              }
            }
          }
        }
      } else if (gameType === 'map') {
        const mapErr = validateMapLocationsConfig(mapLocations, mapCategory);
        if (mapErr) errs.map = mapErr;
      } else if (gameType === 'crossword') {
        const { error } = parseCrosswordEntries(crosswordText);
        if (error) errs.crossword = error;
      }
    }

    if (stepIdx === 2) {
      if (!startTime) errs.startTime = 'Start date and time are required.';
      if (!endTime) errs.endTime = 'End date and time are required.';
      if (startTime && endTime && new Date(endTime) <= new Date(startTime)) {
        errs.endTime = 'End time must be strictly after start time.';
      }
      if (Number(timeLimit) < 0) {
        errs.timeLimit = 'Attempt time limit cannot be negative.';
      }
    }

    if (stepIdx === 3) {
      if (isPrivate) {
        const cleanCode = accessCode.trim().toUpperCase();
        if (!cleanCode) {
          errs.accessCode = 'Access code is required for private tournaments.';
        } else if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
          errs.accessCode = 'Access code must be exactly 6 letters or numbers (e.g., X7K9P2).';
        } else if (/^(.)\1{5}$/.test(cleanCode) || WEAK_CODES_CLIENT.has(cleanCode)) {
          errs.accessCode = 'That code is too predictable. Enter a stronger 6-character code or click Generate Code.';
        }
      }
    }

    return errs;
  }, [
    name, gameType, typingMode, blindPassage, useCustomText, customSections, quizQuestions,
    puzzles, mapLocations, crosswordText, startTime, endTime, timeLimit, isPrivate, accessCode
  ]);

  const validateAllBeforeSubmit = () => {
    const combinedErrors = {};
    const stepFlagMap = {};
    let firstInvalidStep = null;

    for (let s = 0; s <= 3; s++) {
      const sErrs = validateStep(s);
      if (Object.keys(sErrs).length > 0) {
        Object.assign(combinedErrors, sErrs);
        stepFlagMap[s] = true;
        if (firstInvalidStep === null) firstInvalidStep = s;
      }
    }

    setFieldErrors(combinedErrors);
    setStepErrors(stepFlagMap);
    return firstInvalidStep;
  };

  const handleNextStep = () => {
    const errs = validateStep(currentStep);
    if (Object.keys(errs).length > 0) {
      setFieldErrors(prev => ({ ...prev, ...errs }));
      setStepErrors(prev => ({ ...prev, [currentStep]: true }));
      toast.error(Object.values(errs)[0]);
      return;
    }

    setStepErrors(prev => ({ ...prev, [currentStep]: false }));
    setFieldErrors({});
    const nextStep = Math.min(TOURNAMENT_STEPS.length - 1, currentStep + 1);
    setCurrentStep(nextStep);
    setMaxUnlockedStep(prev => Math.max(prev, nextStep));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStepSelect = (targetIdx) => {
    if (!isEditMode && targetIdx > maxUnlockedStep) return;
    if (targetIdx > currentStep && !isEditMode) {
      const errs = validateStep(currentStep);
      if (Object.keys(errs).length > 0) {
        setFieldErrors(prev => ({ ...prev, ...errs }));
        setStepErrors(prev => ({ ...prev, [currentStep]: true }));
        toast.error(Object.values(errs)[0]);
        return;
      }
    }
    setCurrentStep(targetIdx);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Schedule Helper Buttons
  const handleSetStartNow = () => {
    const now = new Date();
    const nowInput = toLocalInputValue(now);
    setStartTime(nowInput);
    if (!endTime || new Date(endTime) <= now) {
      setEndTime(toLocalInputValue(new Date(now.getTime() + 2 * 3600 * 1000)));
    }
    setFieldErrors(prev => ({ ...prev, startTime: '', endTime: '' }));
  };

  const handleApplyWindowDuration = (hours) => {
    const base = startTime ? new Date(startTime) : new Date();
    if (!startTime) setStartTime(toLocalInputValue(base));
    const computedEnd = new Date(base.getTime() + hours * 3600 * 1000);
    setEndTime(toLocalInputValue(computedEnd));
    setFieldErrors(prev => ({ ...prev, startTime: '', endTime: '' }));
  };

  // Prepare Final Payload + Ask Confirmation Before Publish/Update
  const handleRequestSubmit = async (e) => {
    e?.preventDefault();
    if (isSubmitting) return;

    const invalidStep = validateAllBeforeSubmit();
    if (invalidStep !== null) {
      setCurrentStep(invalidStep);
      toast.error(`Please fix the highlighted errors in Step ${invalidStep + 1}.`);
      return;
    }

    try {
      const currentUser = authService.getCurrentUser() || { username: 'user', displayName: 'User' };
      const isBlindTyping = gameType === 'typing' && typingMode === 'blind';
      const tournament = {
        name: name.trim(),
        gameType,
        type: gameType === 'typing' ? type : 'Standard',
        ...(gameType === 'typing' ? { typingMode } : {}),
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        timeLimit: parseInt(timeLimit, 10) || 0,
        isPrivate: Boolean(isPrivate),
        accessCode: isPrivate ? accessCode.trim().toUpperCase() : '',
        hideLeaderboard: isBlindTyping ? true : hideLeaderboard,
        showQuizAnswers: gameType === 'quiz' ? Boolean(showQuizAnswers) : false
      };

      if (!id) {
        tournament.createdBy = currentUser.username;
        tournament.creatorName = (currentUser.displayName || currentUser.username).replace(/^guest:/, '').replace(/_[a-z0-9]{5,8}$/, '');
        tournament.createdAt = new Date().toISOString();
      }

      if (gameType === 'typing') {
        if (isBlindTyping) {
          tournament.blindPassage = blindPassage;
        } else if (useCustomText) {
          tournament.customText = customSections;
          const langs = new Set(customSections.map(s => s.language));
          if (langs.size > 2) tournament.type = 'Trilingual';
          else if (langs.size === 2) tournament.type = 'Bilingual';
          else tournament.type = [...langs][0] || 'English';
        }
      } else if (gameType === 'quiz') {
        tournament.quizQuestions = quizQuestions;
      } else if (gameType === 'logic-puzzle') {
        tournament.puzzles = puzzles.map(p => ({
          type: p.type,
          size: p.size,
          customGrid: p.customGrid && p.customGrid.trim() ? JSON.parse(p.customGrid) : null
        }));
      } else if (gameType === 'map') {
        tournament.category = mapCategory || 'india-states';
        tournament.questionType = mapQuestionType || 'find-on-map';
        tournament.mapLocations = mapLocations.map(l => ({
          ...l,
          prompt: (l.prompt || l.name || '').trim(),
          name: (l.name || l.prompt || '').trim(),
          lat: typeof l.lat === 'number' ? l.lat : (parseFloat(l.lat) || 20),
          lng: typeof l.lng === 'number' ? l.lng : (parseFloat(l.lng) || 0),
          radiusKm: parseFloat(l.radiusKm) || 200,
          fact: l.fact || '',
          category: mapCategory || l.category || 'india-states',
          questionType: mapQuestionType || l.questionType || 'find-on-map'
        }));
      } else if (gameType === 'crossword') {
        const { entries } = parseCrosswordEntries(crosswordText);
        const { default: clg } = await import('crossword-layout-generator');
        const { error: layoutErr, layout } = buildOrderedCrosswordLayout(clg, entries);
        if (layoutErr || !layout) {
          const msg = layoutErr || 'Could not generate a valid intersecting grid from these words.';
          setStepErrors(prev => ({ ...prev, 1: true }));
          setFieldErrors(prev => ({ ...prev, crossword: msg }));
          setCurrentStep(1);
          toast.error(msg);
          return;
        }
        tournament.crosswordText = crosswordText;
        tournament.crosswordLayout = {
          ...layout,
          table: layout.table.map(row => row.join(''))
        };
      } else if (gameType === 'pathlock' || gameType === 'crownlock') {
        tournament.strategyDifficulty = ['easy', 'medium', 'hard'].includes(strategyDifficulty) ? strategyDifficulty : 'medium';
        tournament.turnTimeSec = Math.max(30, Math.min(600, Number(turnTimeSec) || 180));
      }

      setPendingPublishConfirm({ payload: tournament });
    } catch (err) {
      showAlert(`Validation error: ${err.message}`, 'Validation Issue', 'danger');
    }
  };

  const executeConfirmSubmit = async () => {
    if (!pendingPublishConfirm?.payload || isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (!authService.isAuthenticated() || authService.isGuest()) {
        setPendingPublishConfirm(null);
        showAlert(
          'Please sign in with a Google or Member account to publish or edit tournaments.',
          'Sign-In Required',
          'warning',
          () => safeNavigateAway('/dashboard')
        );
        return;
      }

      const isAdmin = await authService.refreshAdminClaim();
      const returnPath = isAdmin ? '/admin/dashboard' : '/dashboard';

      if (id) {
        await dbService.updateTournament(id, pendingPublishConfirm.payload);
        toast.success(`Updated "${pendingPublishConfirm.payload.name}".`);
      } else {
        await dbService.createTournament(pendingPublishConfirm.payload);
        toast.success(`Published "${pendingPublishConfirm.payload.name}"!`);
      }

      setPendingPublishConfirm(null);
      safeNavigateAway(returnPath);
    } catch (err) {
      setPendingPublishConfirm(null);
      showAlert(`Error saving tournament: ${err.message}`, 'Save Error', 'danger');
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTournament = async () => {
    if (!id) return;
    try {
      if (!authService.isAuthenticated() || authService.isGuest()) {
        showAlert('Only an authenticated tournament creator or administrator can delete this tournament.', 'Access Denied', 'warning');
        return;
      }
      await authService.refreshAdminClaim();
      setPendingDeleteModal(true);
    } catch (err) {
      showAlert(`Error deleting tournament: ${err.message}`, 'Delete Error', 'danger');
    }
  };

  const executeDelete = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const isAdmin = await authService.refreshAdminClaim();
      await dbService.deleteTournament(id);
      setPendingDeleteModal(false);
      toast.success(`Deleted tournament "${name}".`);
      safeNavigateAway(isAdmin ? '/admin/dashboard' : '/dashboard');
    } catch (err) {
      setPendingDeleteModal(false);
      showAlert(`Error deleting tournament: ${err.message}`, 'Delete Error', 'danger');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <div className="container" style={{ maxWidth: '620px', margin: '0 auto', padding: '3rem 1rem' }}>
        <Card style={{ padding: '2rem', textAlign: 'center' }}>
          <div style={{
            display: 'inline-flex',
            padding: '0.75rem',
            borderRadius: '999px',
            background: isUnauthLoad ? 'rgba(99, 102, 241, 0.14)' : 'rgba(244, 63, 94, 0.14)',
            color: isUnauthLoad ? 'var(--primary-text)' : 'var(--danger)',
            marginBottom: '1rem'
          }}>
            {isUnauthLoad ? <Lock size={28} /> : <AlertCircle size={28} />}
          </div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.6rem' }}>
            {isUnauthLoad ? 'Sign in to host a tournament' : 'Unable to Open Tournament Builder'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, marginBottom: '1.5rem' }}>
            {loadError}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {isUnauthLoad ? (
              <Button type="button" variant="primary" onClick={() => navigate('/?tab=account&mode=login')}>
                <UserCheck size={15} /> Sign In to Host
              </Button>
            ) : (
              <Button type="button" variant="primary" onClick={() => setLoadRetryTick(t => t + 1)}>
                <RefreshCw size={15} /> Retry
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => navigate(authService.isAuthenticated() && !authService.isGuest() ? '/dashboard' : '/')}>
              {authService.isAuthenticated() && !authService.isGuest() ? 'Back to Dashboard' : 'Back to Home'}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!isUnlocked) {
    return (
      <div className="container" style={{ maxWidth: '880px', margin: '0 auto', paddingTop: '2.5rem' }}>
        <SkeletonCardGrid count={2} />
      </div>
    );
  }

  const currentUser = authService.getCurrentUser();
  const hostLabel = isEditMode
    ? (tournamentData?.creatorName || tournamentData?.createdBy || 'Organizer')
    : ((currentUser?.displayName || currentUser?.username || 'Administrator').replace(/^guest:/, ''));

  const windowDurationLabel = formatWindowDuration(startTime, endTime);
  const timezoneLabel = getLocalTimezoneLabel();

  const schedulePreviewStatus = (() => {
    if (!startTime || !endTime) return null;
    const s = new Date(startTime);
    const e = new Date(endTime);
    const now = new Date();
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e <= s) return null;
    if (now >= s && now <= e) return { label: 'Live immediately upon publish', pill: 'status-pill status-pill-live' };
    if (now < s) return { label: 'Scheduled for upcoming release', pill: 'status-pill status-pill-warning' };
    return { label: 'End date is in the past (Archived)', pill: 'status-pill status-pill-ended' };
  })();

  return (
    <div className="container" style={{ maxWidth: '900px', paddingBottom: '4rem' }}>
      <PageHeader
        backTo={isAdminHost ? '/admin/dashboard' : '/dashboard'}
        backLabel={isAdminHost ? 'Back to Admin Console' : 'Back to Dashboard'}
        eyebrow={isEditMode ? 'Edit Competition' : 'Tournament Builder'}
        title={isEditMode ? 'Edit Tournament' : 'Create Tournament'}
        subtitle={
          isEditMode
            ? 'Review or update competition settings. Original creator attribution and unchanged fields stay intact.'
            : 'Configure format rules, schedule window, and contestant access in five guided steps.'
        }
        actions={isEditMode ? (
          <Button type="button" variant="danger" size="sm" onClick={handleDeleteTournament}>
            <Trash2 size={14} /> Delete Tournament
          </Button>
        ) : null}
      />

      {isEditMode && (
        <EditMetadataBanner
          tournamentData={tournamentData}
          id={id}
          hasUnsavedChanges={hasUnsavedChanges}
        />
      )}

      <TournamentStepper
        steps={TOURNAMENT_STEPS}
        currentStep={currentStep}
        maxUnlockedStep={maxUnlockedStep}
        isEditMode={isEditMode}
        stepErrors={stepErrors}
        onStepSelect={handleStepSelect}
      />

      <form onSubmit={handleRequestSubmit} noValidate>
        {/* ============================================================
            STEP 1: BASIC INFORMATION
           ============================================================ */}
        {currentStep === 0 && (
          <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
            <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
              <h2 className="section-heading">Basic Information</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
                Name your competition, select the arena format, and confirm the organizing host.
              </p>
            </div>

            <div>
              <Input
                id="tournament-name"
                label="Tournament Name"
                placeholder="e.g. Spring Speed Typing Championship"
                value={name}
                maxLength={100}
                onChange={(e) => {
                  setName(e.target.value);
                  setFieldErrors(prev => ({ ...prev, name: '' }));
                }}
                error={fieldErrors.name}
                hint={`${name.trim().length}/100 characters • Shown on public dashboards and leaderboards.`}
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.6rem' }}>
                Competition Format <span style={{ color: 'var(--danger)' }}>*</span>
              </label>
              <div role="radiogroup" aria-label="Competition Format" className="wizard-format-grid">
                {FORMAT_OPTIONS.map(opt => {
                  const Icon = opt.icon;
                  const isSelected = gameType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setGameType(opt.id);
                        setStepErrors(prev => ({ ...prev, 1: false }));
                        setFieldErrors({});
                      }}
                      className={`wizard-format-card${isSelected ? ' is-selected' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                        <span className={opt.badgeClass}>
                          <Icon size={12} /> {opt.label}
                        </span>
                        {isSelected && <CheckCircle2 size={16} color="var(--primary-text)" />}
                      </div>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
              {isEditMode && tournamentData?.gameType && gameType !== (
                ['nonogram', 'shikaku', 'sudoku'].includes(tournamentData.gameType) ? 'logic-puzzle' : tournamentData.gameType
              ) && (
                <div style={{ marginTop: '0.65rem', padding: '0.65rem 0.85rem', borderRadius: '8px', background: 'var(--warning-bg)', border: '1px solid var(--warning-border)', color: 'var(--warning)', fontSize: '0.8rem' }}>
                  Format changed from original ({tournamentData.gameType.toUpperCase()}). Verify Step 2 configuration before saving.
                </div>
              )}
            </div>

            {/* Host Information */}
            <div style={{ padding: '0.95rem 1.1rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'var(--primary-glow)', border: '1px solid var(--border-focus)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary-text)' }}>
                  <UserCheck size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: '700', color: 'var(--text-tertiary)' }}>
                    {isEditMode ? 'Registered Host (Preserved)' : 'Tournament Host'}
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--text-primary)' }}>
                    {hostLabel}
                  </div>
                </div>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                {isAdminHost ? 'Verified Administrator session' : 'Registered Host session'}
              </span>
            </div>
          </Card>
        )}

        {/* ============================================================
            STEP 2: COMPETITION CONFIGURATION
           ============================================================ */}
        {currentStep === 1 && (
          <TournamentFormatConfig
            gameType={gameType}
            fieldErrors={fieldErrors}
            type={type}
            setType={setType}
            typingMode={typingMode}
            setTypingMode={setTypingMode}
            blindPassage={blindPassage}
            setBlindPassage={setBlindPassage}
            isPassageLocked={isEditMode && Boolean(tournamentData?.startTime && Date.now() >= new Date(tournamentData.startTime).getTime())}
            onOpenBlindPrintPreview={() => setShowBlindPrintModal(true)}
            useCustomText={useCustomText}
            setUseCustomText={setUseCustomText}
            customSections={customSections}
            onAddSection={handleAddSection}
            onUpdateSection={handleUpdateSection}
            onRemoveSection={handleRemoveSection}
            quizQuestions={quizQuestions}
            onAddQuizQuestion={handleAddQuizQuestion}
            onUpdateQuizQuestion={handleUpdateQuizQuestion}
            onUpdateQuizOption={handleUpdateQuizOption}
            onRemoveQuizQuestion={handleRemoveQuizQuestion}
            bulkText={bulkText}
            setBulkText={setBulkText}
            onBulkImportQuiz={handleBulkImportQuiz}
            puzzles={puzzles}
            setPuzzles={setPuzzles}
            mapCategory={mapCategory}
            setMapCategory={setMapCategory}
            mapQuestionType={mapQuestionType}
            setMapQuestionType={setMapQuestionType}
            mapLocations={mapLocations}
            setMapLocations={setMapLocations}
            showMapBulk={showMapBulk}
            setShowMapBulk={setShowMapBulk}
            mapBulkText={mapBulkText}
            setMapBulkText={setMapBulkText}
            onBulkImportMap={handleBulkImportMap}
            onOpenNewMapSetModal={() => setShowNewMapSetModal(true)}
            onOpenMapPresetsModal={() => setShowMapPresetsModal(true)}
            onOpenMapPicker={(idx) => setActiveMapPickerIdx(idx)}
            crosswordText={crosswordText}
            setCrosswordText={setCrosswordText}
            crosswordPreview={crosswordPreview}
            onPreviewCrossword={handlePreviewCrossword}
            strategyDifficulty={strategyDifficulty}
            setStrategyDifficulty={setStrategyDifficulty}
            turnTimeSec={turnTimeSec}
            setTurnTimeSec={setTurnTimeSec}
          />
        )}

        {/* ============================================================
            STEP 3: SCHEDULE & DURATION
           ============================================================ */}
        {currentStep === 2 && (
          <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
            <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
              <h2 className="section-heading">Schedule &amp; Duration</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
                Define when contestants can enter this tournament and set an optional per-attempt time limit.
              </p>
            </div>

            {/* Explicit Timezone Notice */}
            <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                <Clock size={16} color="var(--primary-text)" />
                <span>Input timezone: <strong style={{ color: 'var(--text-primary)' }}>{timezoneLabel}</strong></span>
              </div>
              {schedulePreviewStatus && (
                <span className={schedulePreviewStatus.pill}>{schedulePreviewStatus.label}</span>
              )}
            </div>

            {/* Quick Scheduling Helpers */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)' }}>
                Quick Schedule Presets
              </span>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                <Button type="button" variant="secondary" size="sm" onClick={handleSetStartNow} title="Sets Start Time to now and adds a default 2-hour window if End Time is empty">
                  <Calendar size={14} /> Start Now (2h Window)
                </Button>
                {[
                  { label: '+1 Hour', h: 1 },
                  { label: '+3 Hours', h: 3 },
                  { label: '+24 Hours', h: 24 },
                  { label: '+3 Days', h: 72 },
                  { label: '+7 Days', h: 168 }
                ].map(opt => (
                  <Button key={opt.label} type="button" variant="secondary" size="sm" onClick={() => handleApplyWindowDuration(opt.h)}>
                    {opt.label} Window
                  </Button>
                ))}
              </div>
            </div>

            <div className="responsive-2col">
              <Input
                id="tournament-start-time"
                type="datetime-local"
                label="Start Date & Time"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                  setFieldErrors(prev => ({ ...prev, startTime: '', endTime: '' }));
                }}
                error={fieldErrors.startTime}
                required
              />
              <Input
                id="tournament-end-time"
                type="datetime-local"
                label="End Date & Time"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                  setFieldErrors(prev => ({ ...prev, endTime: '' }));
                }}
                error={fieldErrors.endTime}
                required
              />
            </div>

            {windowDurationLabel && (
              <div style={{ padding: '0.7rem 0.95rem', borderRadius: '8px', background: 'color-mix(in srgb, var(--success) 10%, var(--surface))', border: '1px solid color-mix(in srgb, var(--success) 30%, var(--border))', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                Active admission window: <strong style={{ color: 'var(--text-primary)' }}>{windowDurationLabel}</strong>
              </div>
            )}

            <div style={{ maxWidth: '340px' }}>
              <Input
                id="tournament-time-limit"
                type="number"
                min="0"
                label="Per-Attempt Time Limit (Minutes)"
                value={timeLimit}
                onChange={(e) => {
                  setTimeLimit(e.target.value);
                  setFieldErrors(prev => ({ ...prev, timeLimit: '' }));
                }}
                error={fieldErrors.timeLimit}
                hint="Set to 0 for unlimited attempt duration (contest still closes at End Time)."
              />
            </div>
          </Card>
        )}

        {/* ============================================================
            STEP 4: ACCESS & PARTICIPATION
           ============================================================ */}
        {currentStep === 3 && (
          <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
            <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
              <h2 className="section-heading">Access &amp; Participation Settings</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
                Control room discovery, 6-character code protection, leaderboard visibility, and quiz answer release.
              </p>
            </div>

            <div>
              <label style={{ fontSize: '0.9rem', fontWeight: '600', color: 'var(--text-primary)', display: 'block', marginBottom: '0.65rem' }}>
                Visibility &amp; Room Access
              </label>

              <div role="radiogroup" aria-label="Tournament Visibility" className="responsive-2col">
                <button
                  type="button"
                  role="radio"
                  aria-checked={!isPrivate}
                  onClick={() => {
                    setIsPrivate(false);
                    setFieldErrors(prev => ({ ...prev, accessCode: '' }));
                  }}
                  className={`wizard-format-card${!isPrivate ? ' is-selected' : ''}`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: !isPrivate ? 'var(--primary-text)' : 'var(--text-secondary)' }}>
                    <Globe size={19} />
                    <strong style={{ fontSize: '0.98rem' }}>Public Tournament</strong>
                  </div>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', lineHeight: 1.45 }}>
                    Listed on public dashboards and open to any contestant without an access code.
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={isPrivate}
                  onClick={() => {
                    setIsPrivate(true);
                    if (!accessCode) generateRandomCode();
                  }}
                  className={`wizard-format-card${isPrivate ? ' is-selected' : ''}`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: isPrivate ? 'var(--primary-text)' : 'var(--text-secondary)' }}>
                    <Lock size={19} />
                    <strong style={{ fontSize: '0.98rem' }}>Private Tournament (Code)</strong>
                  </div>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', lineHeight: 1.45 }}>
                    Hidden from public lists. Only contestants with the exact 6-character access code or invite link can unlock and join.
                  </span>
                </button>
              </div>
            </div>

            {isPrivate && (
              <div style={{
                padding: '1.15rem',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.65rem'
              }}>
                <label htmlFor="tournament-access-code" style={{ fontSize: '0.86rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Key size={15} /> Tournament Access Code <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                  <div style={{ flex: '1 1 220px' }}>
                    <Input
                      id="tournament-access-code"
                      placeholder="e.g. ARENA7 or 642910"
                      value={accessCode}
                      onChange={(e) => {
                        setAccessCode(e.target.value.toUpperCase());
                        setFieldErrors(prev => ({ ...prev, accessCode: '' }));
                      }}
                      error={fieldErrors.accessCode}
                      style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', letterSpacing: '2px', textTransform: 'uppercase' }}
                    />
                  </div>
                  <Button type="button" variant="secondary" onClick={generateRandomCode} style={{ whiteSpace: 'nowrap' }}>
                    <RefreshCw size={15} /> Generate Code
                  </Button>
                </div>
                <p style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', margin: 0 }}>
                  Codes are checked for uniqueness on the backend and stored outside public tournament feeds (visible only to you as host and administrators).
                </p>
              </div>
            )}

            {/* Participation Preferences */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <label style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.65rem',
                cursor: gameType === 'typing' && typingMode === 'blind' ? 'not-allowed' : 'pointer',
                padding: '0.9rem 1rem',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: '10px',
                opacity: gameType === 'typing' && typingMode === 'blind' ? 0.9 : 1
              }}>
                <input
                  type="checkbox"
                  checked={gameType === 'typing' && typingMode === 'blind' ? true : hideLeaderboard}
                  disabled={gameType === 'typing' && typingMode === 'blind'}
                  onChange={(e) => setHideLeaderboard(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', marginTop: '0.12rem', flexShrink: 0 }}
                />
                <div>
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                    {gameType === 'typing' && typingMode === 'blind'
                      ? 'Organizer-Only Results (Enforced for Blind Typing)'
                      : 'Hide Leaderboard from Contestants'}
                  </span>
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginTop: '0.2rem', lineHeight: '1.45' }}>
                    {gameType === 'typing' && typingMode === 'blind'
                      ? 'Contestants only receive a neutral confirmation on submit. Scores and rankings stay restricted to authorized organizers.'
                      : 'Contestants cannot view standings until you publish the leaderboard from host controls. Administrators can always view standings.'}
                  </div>
                </div>
              </label>

              {gameType === 'quiz' && (
                <label style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.65rem',
                  cursor: 'pointer',
                  padding: '0.9rem 1rem',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px'
                }}>
                  <input
                    type="checkbox"
                    checked={showQuizAnswers}
                    onChange={(e) => setShowQuizAnswers(e.target.checked)}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--primary)', marginTop: '0.12rem', flexShrink: 0 }}
                  />
                  <div>
                    <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>Reveal Answers to Contestants after Attempt</span>
                    <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginTop: '0.2rem', lineHeight: '1.45' }}>
                      {showQuizAnswers
                        ? 'Contestants will see the full answer key immediately upon submitting their quiz.'
                        : 'Answers stay hidden from contestants. You can toggle visibility anytime from the Leaderboard manager bar.'}
                    </div>
                  </div>
                </label>
              )}
            </div>
          </Card>
        )}

        {/* ============================================================
            STEP 5: REVIEW & PUBLISH
           ============================================================ */}
        {currentStep === 4 && (
          <TournamentReviewStep
            isEditMode={isEditMode}
            name={name}
            gameType={gameType}
            type={type}
            typingMode={typingMode}
            blindPassage={blindPassage}
            useCustomText={useCustomText}
            customSections={customSections}
            quizQuestions={quizQuestions}
            puzzles={puzzles}
            mapCategory={mapCategory}
            mapQuestionType={mapQuestionType}
            mapLocations={mapLocations}
            crosswordText={crosswordText}
            strategyDifficulty={strategyDifficulty}
            turnTimeSec={turnTimeSec}
            startTime={startTime}
            endTime={endTime}
            timeLimit={timeLimit}
            isPrivate={isPrivate}
            accessCode={accessCode}
            hideLeaderboard={gameType === 'typing' && typingMode === 'blind' ? true : hideLeaderboard}
            showQuizAnswers={showQuizAnswers}
            hostLabel={hostLabel}
            changedSections={changedSections}
            onJumpToStep={(s) => setCurrentStep(s)}
          />
        )}

        {/* Wizard Step Footer Navigation */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.85rem',
          flexWrap: 'wrap',
          paddingTop: '0.5rem'
        }}>
          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
            {currentStep > 0 && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setCurrentStep(prev => Math.max(0, prev - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <ArrowLeft size={15} /> Previous
              </Button>
            )}
            <span style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', fontWeight: '600' }}>
              Step {currentStep + 1} of {TOURNAMENT_STEPS.length}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {isEditMode && currentStep < TOURNAMENT_STEPS.length - 1 && (
              <Button type="button" variant="ghost" onClick={() => setCurrentStep(TOURNAMENT_STEPS.length - 1)}>
                Jump to Review
              </Button>
            )}

            {currentStep < TOURNAMENT_STEPS.length - 1 ? (
              <Button key="wizard-next-step-btn" type="button" variant="primary" onClick={handleNextStep}>
                Continue to {TOURNAMENT_STEPS[currentStep + 1].shortTitle} <ArrowRight size={15} />
              </Button>
            ) : (
              <Button
                key="wizard-publish-submit-btn"
                type="submit"
                variant="primary"
                size="lg"
                disabled={isSubmitting}
              >
                <Send size={16} />
                {isSubmitting
                  ? (isEditMode ? 'Updating Tournament...' : 'Publishing Tournament...')
                  : (isEditMode ? 'Update Tournament' : 'Publish Tournament')}
              </Button>
            )}
          </div>
        </div>
      </form>

      {/* Final Confirmation Modal Before Publish / Update */}
      {pendingPublishConfirm && (
        <ConfirmModal
          isOpen={true}
          onClose={() => !isSubmitting && setPendingPublishConfirm(null)}
          onConfirm={executeConfirmSubmit}
          loading={isSubmitting}
          title={isEditMode ? 'Save Tournament Updates?' : 'Publish Tournament?'}
          message={
            isEditMode
              ? `Save updates to "${pendingPublishConfirm.payload.name}"${changedSections.length > 0 ? ` (${changedSections.join(', ')})` : ''}?`
              : `Publish "${pendingPublishConfirm.payload.name}" (${pendingPublishConfirm.payload.gameType.toUpperCase()}) with ${pendingPublishConfirm.payload.isPrivate ? 'Private Code' : 'Public'} access?`
          }
          confirmText={isEditMode ? 'Confirm & Update' : 'Confirm & Publish'}
          cancelText="Back to Review"
          variant="primary"
          icon={<Send size={24} />}
        />
      )}

      {/* Unsaved Changes Leave Confirmation */}
      {pendingLeavePath && (
        <ConfirmModal
          isOpen={true}
          onClose={() => setPendingLeavePath(null)}
          onConfirm={() => {
            const target = pendingLeavePath;
            setPendingLeavePath(null);
            safeNavigateAway(target);
          }}
          title="Discard Unsaved Changes?"
          message="You have unsaved edits to this tournament. Leaving now will discard your changes."
          confirmText="Discard & Leave"
          cancelText="Stay on Page"
          variant="warning"
          icon={<AlertCircle size={24} />}
        />
      )}

      {/* Themed Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={pendingDeleteModal}
        onClose={() => !isSubmitting && setPendingDeleteModal(false)}
        onConfirm={executeDelete}
        loading={isSubmitting}
        title="Delete Tournament?"
        message={`Are you sure you want to permanently delete "${name}"? This action cannot be undone.`}
        confirmText="Delete Tournament"
        cancelText="Cancel"
        variant="danger"
        icon={<Trash2 size={26} />}
      />

      {/* Themed Alert Modal */}
      {alertInfo && (
        <AlertModal
          isOpen={true}
          onClose={() => {
            const cb = alertInfo.onConfirm;
            setAlertInfo(null);
            if (cb) cb();
          }}
          title={alertInfo.title}
          message={alertInfo.message}
          variant={alertInfo.variant}
        />
      )}

      {/* Interactive Map Pin Picker Modal */}
      {activeMapPickerIdx !== null && (
        <Suspense fallback={null}>
          <MapPinPickerModal
            isOpen={true}
            onClose={() => setActiveMapPickerIdx(null)}
            initialLat={mapLocations[activeMapPickerIdx]?.lat || 20}
            initialLng={mapLocations[activeMapPickerIdx]?.lng || 0}
            initialRadius={mapLocations[activeMapPickerIdx]?.radiusKm || 500}
            locationTitle={mapLocations[activeMapPickerIdx]?.prompt || `Location ${activeMapPickerIdx + 1}`}
            onConfirm={({ lat, lng, radiusKm }) => {
              const updated = [...mapLocations];
              updated[activeMapPickerIdx] = {
                ...updated[activeMapPickerIdx],
                lat,
                lng,
                radiusKm
              };
              setMapLocations(updated);
            }}
          />
        </Suspense>
      )}

      {/* Geography Library Preset Picker Modal */}
      {showMapPresetsModal && (
        <Suspense fallback={null}>
          <MapPresetPickerModal
            isOpen={true}
            onClose={() => setShowMapPresetsModal(false)}
            onAddLocations={(newPresets) => {
              setMapLocations(prev => [...prev, ...newPresets]);
            }}
          />
        </Suspense>
      )}

      {/* New Map Set Interactive Builder Modal */}
      {showNewMapSetModal && (
        <NewMapSetModal
          isOpen={true}
          onClose={() => setShowNewMapSetModal(false)}
          onSaveSet={handleSaveNewMapSet}
        />
      )}

      {/* Organizer-Only Blind Typing Passage Print Sheet */}
      {showBlindPrintModal && (
        <BlindPassagePrintModal
          isOpen={true}
          onClose={() => setShowBlindPrintModal(false)}
          tournamentName={name}
          language={type}
          timeLimit={timeLimit}
          passage={blindPassage}
        />
      )}
    </div>
  );
};

export default CreateTournament;
