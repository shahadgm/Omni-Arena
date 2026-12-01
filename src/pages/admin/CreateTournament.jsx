import React, { useState, useEffect, Suspense } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import { ConfirmModal, AlertModal } from '../../components/ui/Modal';
import NewMapSetModal from '../../components/map/NewMapSetModal';
import { dbService, authService } from '../../services/db';
import { Plus, Trash2, Globe, Lock, Key, RefreshCw, UserPlus, LogIn, MapPin, Navigation, BookOpen } from 'lucide-react';

const MapPinPickerModal = React.lazy(() => import('../../components/map/MapPinPickerModal'));
const MapPresetPickerModal = React.lazy(() => import('../../components/map/MapPresetPickerModal'));

const CreateTournament = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  
  const [name, setName] = useState('');
  const [gameType, setGameType] = useState('typing');
  const [type, setType] = useState('English');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [timeLimit, setTimeLimit] = useState(0);
  
  // Privacy & Access
  const [isPrivate, setIsPrivate] = useState(false);
  const [accessCode, setAccessCode] = useState('');
  const [hideLeaderboard, setHideLeaderboard] = useState(false);
  const [showQuizAnswers, setShowQuizAnswers] = useState(false);
  
  // Edit unlock state
  const [tournamentData, setTournamentData] = useState(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pendingDeleteModal, setPendingDeleteModal] = useState(false);
  const [alertInfo, setAlertInfo] = useState(null); // { message, title, variant, onConfirm }
  const showAlert = (message, title = "Notice", variant = "warning", onConfirm = null) => {
    setAlertInfo({ message, title, variant, onConfirm });
  };
  
  const generateRandomCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let result = '';
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setAccessCode(result);
  };
  
  // Custom text option (Typing)
  const [useCustomText, setUseCustomText] = useState(false);
  const [customSections, setCustomSections] = useState([
    { language: 'English', text: '', dir: 'ltr' }
  ]);

  // Quiz options
  const [quizQuestions, setQuizQuestions] = useState([
    { type: 'mcq', question: '', options: ['', '', '', ''], correctOptionIndex: 0, correctAnswer: '', timeLimitSec: 30, points: 1 }
  ]);
  const [bulkText, setBulkText] = useState('');

  // Logic puzzles options
  const [puzzles, setPuzzles] = useState([
    { type: 'nonogram', size: '10x10', customGrid: '' }
  ]);

  // Map options & interactive authoring
  const [mapCategory, setMapCategory] = useState('india-states');
  const [mapQuestionType, setMapQuestionType] = useState('find-on-map');
  const [mapLocations, setMapLocations] = useState([
    { prompt: 'Spot India', lat: 20.5937, lng: 78.9629, radiusKm: 500, fact: 'Home to the ancient Indus Valley Civilization and the Himalayas.' }
  ]);
  const [activeMapPickerIdx, setActiveMapPickerIdx] = useState(null);
  const [showMapPresetsModal, setShowMapPresetsModal] = useState(false);
  const [showNewMapSetModal, setShowNewMapSetModal] = useState(false);
  const [showMapBulk, setShowMapBulk] = useState(false);
  const [mapBulkText, setMapBulkText] = useState('');

  const handleSaveNewMapSet = (newSet) => {
    if (newSet.title && !name) {
      setName(newSet.title);
    }
    if (newSet.category) setMapCategory(newSet.category);
    if (newSet.questionType) setMapQuestionType(newSet.questionType);
    setMapLocations(newSet.locations);
    showAlert(`Loaded map set "${newSet.title}" with ${newSet.locations.length} locations (${newSet.questionType === 'name-the-place' ? 'Name the place' : 'Find it on map'}).`, "Map Set Loaded", "primary");
  };

  // Crossword options
  const [crosswordText, setCrosswordText] = useState('angle A shape made by two lines meeting\nbrake Stop a vehicle / sounds like something broken');
  const [crosswordPreview, setCrosswordPreview] = useState(null);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      navigate('/');
      return;
    }
    if (id) {
      const fetchT = async () => {
        const t = await dbService.getTournament(id);
        if (!t) {
          showAlert("Tournament not found.", "Tournament Missing", "danger", () => navigate('/dashboard'));
          return;
        }
        setTournamentData(t);

        const currentUser = authService.getCurrentUser();
        const isAdmin = authService.isAdmin();
        const isGuest = authService.isGuest();
        const isRegisteredOwner = !isGuest && currentUser?.username && typeof t.createdBy === 'string' && !t.createdBy.startsWith('guest:') && t.createdBy.toLowerCase() === currentUser.username.toLowerCase();

        if (isAdmin || isRegisteredOwner) {
          setIsUnlocked(true);
        } else {
          showAlert("Only the tournament organizer can edit this tournament.", "Access Denied", "warning", () => navigate('/dashboard'));
          return;
        }

        setName(t.name);
          setGameType(t.gameType || 'typing');
          setType(t.type || 'English');
          const formatLocal = (isoString) => {
            const date = new Date(isoString);
            return new Date(date.getTime() - (date.getTimezoneOffset() * 60000)).toISOString().slice(0, 16);
          };
          setStartTime(formatLocal(t.startTime));
          setEndTime(formatLocal(t.endTime));
          if (t.timeLimit) setTimeLimit(t.timeLimit);
          if (t.isPrivate) {
            setIsPrivate(true);
            setAccessCode(t.accessCode || '');
          }
          if (t.hideLeaderboard) {
            setHideLeaderboard(true);
          }
          if (t.showQuizAnswers) {
            setShowQuizAnswers(true);
          }
          if (t.customText) {
            setUseCustomText(true);
            setCustomSections(t.customText);
          }
          if (t.quizQuestions) {
            const mapped = t.quizQuestions.map(q => ({
              ...q,
              type: q.type || 'mcq',
              section: q.section || 'General',
              correctAnswer: q.correctAnswer || '',
              points: q.points || 1
            }));
            setQuizQuestions(mapped);
          }
          if (t.puzzles) {
            setPuzzles(t.puzzles.map(p => ({
              ...p,
              customGrid: p.customGrid ? JSON.stringify(p.customGrid, null, 2) : ''
            })));
          } else if (t.gameType === 'nonogram' || t.gameType === 'shikaku' || t.gameType === 'sudoku') {
            setGameType('logic-puzzle');
            setPuzzles([{
              type: t.gameType,
              size: t.gameType === 'sudoku' ? (t.difficulty || t.puzzleSize || 'medium') : (t.puzzleSize || '7x7'),
              customGrid: t.customPuzzle ? JSON.stringify(t.customPuzzle, null, 2) : ''
            }]);
          }
          if (t.mapLocations) {
            setMapLocations(t.mapLocations);
          }
          if (t.category) {
            setMapCategory(t.category);
          }
          if (t.questionType) {
            setMapQuestionType(t.questionType);
          }
          if (t.crosswordText) {
            setCrosswordText(t.crosswordText);
          }
        };
        fetchT();
      } else {
        setIsUnlocked(true);
      }
    }, [navigate, id]);

  const handleAddSection = () => {
    setCustomSections([...customSections, { language: 'English', text: '', dir: 'ltr' }]);
  };

  const handleUpdateSection = (idx, field, value) => {
    const updated = [...customSections];
    updated[idx][field] = value;
    if (field === 'language') {
      updated[idx].dir = (value === 'Arabic' || value === 'Urdu') ? 'rtl' : 'ltr';
    }
    setCustomSections(updated);
  };

  const handleRemoveSection = (idx) => {
    const updated = customSections.filter((_, i) => i !== idx);
    setCustomSections(updated);
  };

  const handleAddQuizQuestion = () => {
    const lastSection = quizQuestions.length > 0 ? quizQuestions[quizQuestions.length - 1].section || 'General' : 'General';
    setQuizQuestions([...quizQuestions, { type: 'mcq', section: lastSection, question: '', options: ['', '', '', ''], correctOptionIndex: 0, correctAnswer: '', timeLimitSec: 30, points: 1 }]);
  };

  const handleUpdateQuizQuestion = (idx, field, value) => {
    const updated = [...quizQuestions];
    updated[idx][field] = value;
    setQuizQuestions(updated);
  };

  const handleUpdateQuizOption = (qIdx, optIdx, value) => {
    const updated = [...quizQuestions];
    updated[qIdx].options[optIdx] = value;
    setQuizQuestions(updated);
  };

  const handleRemoveQuizQuestion = (idx) => {
    const updated = quizQuestions.filter((_, i) => i !== idx);
    setQuizQuestions(updated);
  };

  const handleBulkImport = () => {
    if (!bulkText.trim()) return;
    try {
      const lines = bulkText.split('\n').filter(l => l.trim());
      const newQs = lines.map(line => {
        const parts = line.split('\t').map(p => p.trim());
        const qType = parts[0].toLowerCase();
        
        if (qType === 'mcq') {
          let _, sec, q, o1, o2, o3, o4, correct, time, pts;
          if (parts.length >= 10) {
            [_, sec, q, o1, o2, o3, o4, correct, time, pts] = parts;
          } else {
            sec = 'General';
            [_, q, o1, o2, o3, o4, correct, time, pts] = parts;
          }
          return {
            type: 'mcq',
            section: sec || 'General',
            question: q || '',
            options: [o1 || '', o2 || '', o3 || '', o4 || ''],
            correctOptionIndex: Math.max(0, parseInt(correct) - 1 || 0),
            correctAnswer: '',
            timeLimitSec: parseInt(time) || 30,
            points: parseInt(pts) || 1
          };
        } else if (qType === 'text') {
          let _, sec, q, ans, time, pts;
          if (parts.length >= 6) {
            [_, sec, q, ans, time, pts] = parts;
          } else {
            sec = 'General';
            [_, q, ans, time, pts] = parts;
          }
          return {
            type: 'text',
            section: sec || 'General',
            question: q || '',
            options: ['', '', '', ''],
            correctOptionIndex: 0,
            correctAnswer: ans || '',
            timeLimitSec: parseInt(time) || 30,
            points: parseInt(pts) || 1
          };
        } else {
          throw new Error(`Unknown question type: ${qType}`);
        }
      });
      setQuizQuestions([...quizQuestions, ...newQs]);
      setBulkText('');
      showAlert(`Imported ${newQs.length} questions successfully!`, "Import Complete", "primary");
    } catch (err) {
      showAlert("Error importing: Make sure format is correct (tab-separated). " + err.message, "Import Error", "danger");
    }
  };

  const handlePreviewCrossword = async () => {
    if (!crosswordText.trim()) return;
    try {
      const lines = crosswordText.split('\n').filter(l => l.trim());
      const inputJson = [];
      for (let line of lines) {
        const firstSpaceIndex = line.indexOf(' ');
        if (firstSpaceIndex === -1) {
          showAlert(`Invalid line format: "${line}". Must be "word clue"`, "Format Error", "warning");
          return;
        }
        const word = line.substring(0, firstSpaceIndex).trim().toLowerCase();
        const clue = line.substring(firstSpaceIndex + 1).trim();
        if (!word || !clue) {
          showAlert(`Invalid line format: "${line}". Missing word or clue.`, "Missing Field", "warning");
          return;
        }
        inputJson.push({ answer: word, clue });
      }
      const { default: clg } = await import('crossword-layout-generator');
      const layout = clg.generateLayout(inputJson);
      if (layout.table.length === 0) {
        showAlert("Could not generate a crossword from these words. Try adding more crossing letters.", "Generation Issue", "warning");
        setCrosswordPreview(null);
      } else {
        setCrosswordPreview(layout.table);
      }
    } catch (err) {
      showAlert("Error generating preview: " + err.message, "Preview Error", "danger");
    }
  };

  const handleBulkImportMap = () => {
    if (!mapBulkText.trim()) return;
    try {
      const lines = mapBulkText.split('\n').filter(l => l.trim());
      const newLocs = [];
      for (const line of lines) {
        // Formats supported: Prompt | Lat | Lng | Radius | Fact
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
        showAlert(`Imported ${newLocs.length} map locations successfully!`, "Import Successful", "primary");
      } else {
        showAlert("Could not parse map lines. Use: 'Prompt | Lat | Lng | Radius'", "Format Error", "warning");
      }
    } catch (e) {
      showAlert("Error parsing text: " + e.message, "Import Error", "danger");
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    
    if(!name || !startTime || !endTime) {
      showAlert("Please fill all required fields", "Incomplete Form", "warning");
      return;
    }

    if (new Date(endTime) <= new Date(startTime)) {
      showAlert("End Time must be strictly after Start Time.", "Invalid Schedule", "warning");
      return;
    }

    if (isPrivate && !accessCode.trim()) {
      showAlert("Please enter a tournament access code for this private tournament, or click 'Generate Code'.", "Access Code Required", "warning");
      return;
    }

    try {
      const currentUser = authService.getCurrentUser() || { username: 'user', displayName: 'User' };
      const tournament = {
        name,
        gameType,
        type: gameType === 'typing' ? type : 'Standard',
        startTime: new Date(startTime).toISOString(),
        endTime: new Date(endTime).toISOString(),
        timeLimit: parseInt(timeLimit) || 0,
        isPrivate: !!isPrivate,
        accessCode: isPrivate ? accessCode.trim().toUpperCase() : '',
        hideLeaderboard,
        showQuizAnswers: gameType === 'quiz' ? !!showQuizAnswers : false,
      };

      if (!id) {
        // Only set creator for new tournaments; never overwrite original creator on edit
        tournament.createdBy = currentUser.username;
        tournament.creatorName = (currentUser.displayName || currentUser.username).replace(/^guest:/, '').replace(/_[a-z0-9]{5,8}$/, '');
        tournament.createdAt = new Date().toISOString();
      }

      if (gameType === 'typing') {
        if (useCustomText) {
          if(customSections.some(s => !s.text.trim())) {
            showAlert("Please fill all custom text sections or disable custom text.", "Incomplete Custom Text", "warning");
            return;
          }
          tournament.customText = customSections;
          const langs = new Set(customSections.map(s => s.language));
          if(langs.size > 2) tournament.type = 'Trilingual';
          else if(langs.size === 2) tournament.type = 'Bilingual';
          else tournament.type = [...langs][0] || 'English';
        }
      } else if (gameType === 'quiz') {
        const isInvalid = quizQuestions.some(q => {
          if (!q.question.trim()) return true;
          if (q.type === 'mcq' && q.options.some(o => !o.trim())) return true;
          if (q.type === 'text' && !q.correctAnswer.trim()) return true;
          return false;
        });
        if(isInvalid) {
          showAlert("Please fill all quiz questions, options, and answers completely.", "Incomplete Quiz", "warning");
          return;
        }
        tournament.quizQuestions = quizQuestions;
      } else if (gameType === 'logic-puzzle') {
        const processedPuzzles = [];
        for (let p of puzzles) {
          let customGridObj = null;
          if (p.customGrid.trim()) {
            try {
              customGridObj = JSON.parse(p.customGrid);
              if (!Array.isArray(customGridObj)) throw new Error("Must be a 2D array");
            } catch(err) {
              showAlert("Invalid JSON for custom grid: " + err.message, "JSON Parse Error", "danger");
              return;
            }
          }
          processedPuzzles.push({ type: p.type, size: p.size, customGrid: customGridObj });
        }
        tournament.puzzles = processedPuzzles;
      } else if (gameType === 'map') {
        const isInvalid = mapLocations.some(l => !(l.prompt || l.name || '').trim());
        if (isInvalid) {
          showAlert("Please fill in prompt / names for all map locations.", "Incomplete Map Locations", "warning");
          return;
        }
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
        if (!crosswordText.trim()) {
          showAlert("Please enter crossword words and clues.", "Crossword Required", "warning");
          return;
        }
        
        const lines = crosswordText.split('\n').filter(l => l.trim());
        const inputJson = [];
        for (let line of lines) {
          const firstSpaceIndex = line.indexOf(' ');
          if (firstSpaceIndex === -1) {
            showAlert(`Invalid line format: "${line}". Must be "word clue"`, "Format Error", "warning");
            return;
          }
          const word = line.substring(0, firstSpaceIndex).trim().toLowerCase();
          const clue = line.substring(firstSpaceIndex + 1).trim();
          if (!word || !clue) {
            showAlert(`Invalid line format: "${line}". Missing word or clue.`, "Missing Word or Clue", "warning");
            return;
          }
          inputJson.push({ answer: word, clue });
        }
        
        const { default: clg } = await import('crossword-layout-generator');
        const layout = clg.generateLayout(inputJson);
        if (layout.table.length === 0) {
          showAlert("Could not generate a crossword from these words. Try adding more crossing letters.", "Crossword Error", "warning");
          return;
        }
        
        // Flatten nested array for Firebase
        const flatLayout = {
          ...layout,
          table: layout.table.map(row => row.join(''))
        };
        
        tournament.crosswordText = crosswordText;
        tournament.crosswordLayout = flatLayout;
      }

      if (!id && authService.isGuest()) {
        showAlert("Hosting tournaments requires an Organizer account. Please log in or register.", "Organizer Required", "warning", () => navigate('/?tab=account&mode=register'));
        return;
      }

      if (id) {
        await dbService.updateTournament(id, tournament);
      } else {
        await dbService.createTournament(tournament);
      }
      
      if (authService.isAdmin()) {
        navigate('/admin/dashboard');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      showAlert("Error saving tournament: " + err.message, "Save Error", "danger");
      console.error(err);
    }
  };

  const handleDeleteTournament = async () => {
    if (!id) return;
    try {
      const tournament = tournamentData || await dbService.getTournament(id);
      if (!tournament) return;

      const currentUser = authService.getCurrentUser();
      const isAdmin = authService.isAdmin();
      const isGuest = authService.isGuest();
      const isRegisteredOwner = !isGuest && currentUser?.username && typeof tournament?.createdBy === 'string' && !tournament.createdBy.startsWith('guest:') && tournament.createdBy.toLowerCase() === currentUser.username.toLowerCase();

      if (!isAdmin && !isRegisteredOwner) {
        showAlert("Only the tournament organizer can delete this tournament.", "Access Denied", "warning");
        return;
      }

      setPendingDeleteModal(true);
    } catch (err) {
      showAlert("Error deleting tournament: " + err.message, "Delete Error", "danger");
    }
  };

  const executeDelete = async () => {
    try {
      await dbService.deleteTournament(id);
      setPendingDeleteModal(false);
      if (authService.isAdmin()) {
        navigate('/admin/dashboard');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      showAlert("Error deleting tournament: " + err.message, "Delete Error", "danger");
      setPendingDeleteModal(false);
    }
  };

  if (!id && authService.isGuest()) {
    return (
      <div className="container" style={{ maxWidth: '540px', margin: '4rem auto', padding: '1rem' }}>
        <Card style={{ padding: '2.5rem 2rem', textAlign: 'center' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
            <Lock size={30} style={{ color: 'var(--primary-text)' }} />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '800', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
            Organizer Account Required
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6', marginBottom: '1.75rem' }}>
            Hosting and administering tournaments requires an Organizer account. This ensures you can securely manage rules, inspect hidden leaderboards, and grade candidate submissions.
          </p>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button onClick={() => { authService.logout(); navigate('/?tab=account&mode=register'); }} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <UserPlus size={16} /> Create Free Account
            </Button>
            <Button variant="secondary" onClick={() => { authService.logout(); navigate('/?tab=account&mode=login'); }} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <LogIn size={16} /> Log In as Organizer
            </Button>
            <Button variant="secondary" onClick={() => navigate('/dashboard')}>
              Back to Arena
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (id && !isUnlocked) {
    return (
      <div className="container" style={{ maxWidth: '480px', margin: '4rem auto', textAlign: 'center', color: 'var(--text-secondary)' }}>
        Loading tournament details...
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: '800px' }}>
      <h1 style={{ fontSize: '2.5rem', marginBottom: '2rem' }}>{id ? 'Edit Tournament' : 'Create Tournament'}</h1>
      
      <form onSubmit={handleCreate}>
        <Card style={{ marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>General Details</h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1.25rem' }}>
            <label style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Format / Game Type</label>
            <select 
              value={gameType} 
              onChange={e => setGameType(e.target.value)}
              style={{
                padding: '0.75rem 1rem', borderRadius: '8px', background: 'var(--surface-2)',
                border: '1px solid var(--border)', color: 'var(--text-primary)', outline: 'none',
                fontSize: '1rem', fontFamily: 'inherit'
              }}
            >
              <option value="typing">⌨️ Typing Competition</option>
              <option value="quiz">❓ Quiz Competition (MCQ & Text)</option>
              <option value="logic-puzzle">🧩 Logic Puzzles (Nonogram, Shikaku, Sudoku)</option>
              <option value="crossword">📝 Crossword Puzzle</option>
              <option value="map">🗺️ World Map Geography</option>
            </select>
          </div>
          
          <Input 
            label="Tournament Name" 
            placeholder="e.g. Spring Typing Championship"
            value={name}
            onChange={e => setName(e.target.value)}
            required
          />
          
          <div className="responsive-2col">
            <Input 
              type="datetime-local" 
              label="Start Time"
              value={startTime}
              onChange={e => setStartTime(e.target.value)}
              required
            />
            <Input 
              type="datetime-local" 
              label="End Time"
              value={endTime}
              onChange={e => setEndTime(e.target.value)}
              required
            />
          </div>

          <div style={{ marginBottom: '1.5rem', marginTop: '1rem' }}>
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: '500' }}>Time Limit (minutes)</label>
            <Input 
              type="number" 
              value={timeLimit} 
              onChange={(e) => setTimeLimit(e.target.value)} 
              min="0"
            />
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginTop: '0.25rem' }}>Set to 0 for unlimited time.</p>
          </div>

          <div style={{ marginTop: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <label style={{ fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-primary)' }}>Visibility & Access</label>
            
            <div role="radiogroup" aria-label="Tournament Visibility" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
              <div 
                role="radio"
                aria-checked={!isPrivate}
                tabIndex={0}
                onClick={() => setIsPrivate(false)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setIsPrivate(false);
                  }
                }}
                style={{
                  padding: '1.25rem',
                  borderRadius: '12px',
                  border: !isPrivate ? '2px solid var(--primary)' : '1px solid var(--border)',
                  background: !isPrivate ? 'rgba(79, 70, 229, 0.12)' : 'var(--surface-2)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  transition: 'all 0.2s ease',
                  outline: 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: !isPrivate ? 'var(--primary-text)' : 'var(--text-secondary)' }}>
                  <Globe size={20} />
                  <strong style={{ fontSize: '1rem' }}>Public Tournament</strong>
                </div>
                <p style={{ fontSize: '0.825rem', color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
                  Visible to everyone on the platform. Any participant can discover and join.
                </p>
              </div>

              <div 
                role="radio"
                aria-checked={isPrivate}
                tabIndex={0}
                onClick={() => {
                  setIsPrivate(true);
                  if (!accessCode) generateRandomCode();
                }}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.key === 'Enter') {
                    e.preventDefault();
                    setIsPrivate(true);
                    if (!accessCode) generateRandomCode();
                  }
                }}
                style={{
                  padding: '1.25rem',
                  borderRadius: '12px',
                  border: isPrivate ? '2px solid var(--primary)' : '1px solid var(--border)',
                  background: isPrivate ? 'rgba(79, 70, 229, 0.12)' : 'var(--surface-2)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  transition: 'all 0.2s ease',
                  outline: 'none'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: isPrivate ? 'var(--primary-text)' : 'var(--text-secondary)' }}>
                  <Lock size={20} />
                  <strong style={{ fontSize: '1rem' }}>Private Tournament</strong>
                </div>
                <p style={{ fontSize: '0.825rem', color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
                  Hidden from public list. Only participants with the Tournament Code can enter.
                </p>
              </div>
            </div>

            {isPrivate && (
              <div style={{ 
                padding: '1.25rem', 
                background: 'var(--surface-2)', 
                border: '1px solid var(--border)', 
                borderRadius: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem'
              }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '500', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Key size={16} /> Tournament Access Code:
                </label>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <Input 
                    placeholder="e.g. ARENA-789 or 642910"
                    value={accessCode} 
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())} 
                    style={{ fontFamily: 'monospace', fontSize: '1.1rem', letterSpacing: '2px', textTransform: 'uppercase' }}
                  />
                  <Button 
                    type="button" 
                    variant="secondary" 
                    onClick={generateRandomCode}
                    style={{ whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                    title="Generate Random Code"
                  >
                    <RefreshCw size={16} /> Generate Code
                  </Button>
                </div>
                <p style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                  Participants must enter this exact code on their dashboard to find and enter this tournament.
                </p>
              </div>
            )}
            

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', marginTop: '0.5rem' }}>
              <input 
                type="checkbox" 
                checked={hideLeaderboard} 
                onChange={(e) => setHideLeaderboard(e.target.checked)} 
                style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)' }}
              />
              <span style={{ fontWeight: '500' }}>Hide Leaderboard from Contestants</span>
            </label>

            {gameType === 'quiz' && (
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer', marginTop: '1rem', padding: '0.75rem 1rem', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '8px' }}>
                <input 
                  type="checkbox" 
                  checked={showQuizAnswers} 
                  onChange={(e) => setShowQuizAnswers(e.target.checked)} 
                  style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)', marginTop: '0.15rem' }}
                />
                <div>
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>Reveal Answers to Contestants after Attempt</span>
                  <div style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', marginTop: '0.2rem', lineHeight: '1.4' }}>
                    {showQuizAnswers 
                      ? 'Contestants will see the full answer key upon submitting their quiz.' 
                      : 'Answers remain hidden from contestants. You can reveal or hide them anytime from the Leaderboard host controls.'}
                  </div>
                </div>
              </label>
            )}
          </div>

          {gameType === 'typing' && !useCustomText && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1.5rem' }}>
              <label style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--text-secondary)' }}>Competition Language Type</label>
              <select 
                value={type} 
                onChange={e => setType(e.target.value)}
                style={{
                  padding: '0.75rem 1rem', borderRadius: '8px', background: 'var(--surface-2)',
                  border: '1px solid var(--border)', color: 'var(--text-primary)', outline: 'none',
                  fontSize: '1rem', fontFamily: 'inherit'
                }}
              >
                <option value="English">English Only</option>
                <option value="Arabic">Arabic Only</option>
                <option value="Urdu">Urdu Only</option>
                <option value="Bilingual">Bilingual (English & Arabic)</option>
                <option value="Trilingual">Trilingual (English, Arabic, & Urdu)</option>
              </select>
            </div>
          )}
        </Card>

        {gameType === 'typing' && (
          <Card style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.25rem' }}>Text Content</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input 
                  type="checkbox" 
                  id="customText" 
                  checked={useCustomText}
                  onChange={e => setUseCustomText(e.target.checked)}
                  style={{ width: '1.2rem', height: '1.2rem', cursor: 'pointer' }}
                />
                <label htmlFor="customText" style={{ cursor: 'pointer' }}>Use Custom Text</label>
              </div>
            </div>

            {!useCustomText ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                The system will automatically generate random text based on the selected competition type.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <p style={{ color: 'var(--warning)', fontSize: '0.9rem' }}>
                  Note: Each section will be presented consecutively to the student.
                </p>
                
                {customSections.map((section, idx) => (
                  <div key={idx} style={{ padding: '1rem', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                      <h3 style={{ fontSize: '1rem' }}>Section {idx + 1}</h3>
                      {customSections.length > 1 && (
                        <button type="button" onClick={() => handleRemoveSection(idx)} style={{ background: 'none', border: 'none', color: 'var(--error)', cursor: 'pointer' }}>
                          <Trash2 size={18} />
                        </button>
                      )}
                    </div>
                    
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      <select 
                        value={section.language} 
                        onChange={e => handleUpdateSection(idx, 'language', e.target.value)}
                        style={{
                          padding: '0.75rem', borderRadius: '8px', background: 'var(--bg-tertiary)',
                          border: '1px solid var(--glass-border)', color: 'var(--text-primary)', outline: 'none',
                        }}
                      >
                        <option value="English">English</option>
                        <option value="Arabic">Arabic</option>
                        <option value="Urdu">Urdu</option>
                      </select>
                      
                      <textarea 
                        placeholder={`Enter ${section.language} text here...`}
                        value={section.text}
                        onChange={e => handleUpdateSection(idx, 'text', e.target.value)}
                        dir={section.dir}
                        style={{
                          width: '100%', height: '100px', padding: '1rem',
                          background: 'var(--bg-tertiary)', border: '1px solid var(--glass-border)',
                          borderRadius: '8px', color: 'var(--text-primary)', resize: 'vertical',
                          fontFamily: section.dir === 'rtl' ? 'Arial, sans-serif' : 'inherit',
                        }}
                      />
                    </div>
                  </div>
                ))}
                
                <Button type="button" variant="secondary" onClick={handleAddSection} style={{ alignSelf: 'flex-start' }}>
                  <Plus size={16} /> Add Section
                </Button>
              </div>
            )}
          </Card>
        )}

        {gameType === 'quiz' && (
          <Card style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.25rem' }}>Quiz Questions</h2>
            </div>
            
            <div style={{ marginBottom: '2rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', border: '1px dashed var(--glass-border)', borderRadius: '8px' }}>
              <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>Bulk Import (Excel/TSV)</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
                Paste from Excel here. Format must be tab-separated:<br/>
                For MCQ: <code>mcq &lt;tab&gt; Section &lt;tab&gt; Question &lt;tab&gt; Opt1 &lt;tab&gt; Opt2 &lt;tab&gt; Opt3 &lt;tab&gt; Opt4 &lt;tab&gt; CorrectIndex(1-4) &lt;tab&gt; TimeLimit &lt;tab&gt; Points</code><br/>
                For Text: <code>text &lt;tab&gt; Section &lt;tab&gt; Question &lt;tab&gt; CorrectAnswer &lt;tab&gt; TimeLimit &lt;tab&gt; Points</code>
              </p>
              <textarea 
                value={bulkText}
                onChange={e => setBulkText(e.target.value)}
                placeholder="Paste tab-separated data here..."
                style={{
                  width: '100%', height: '80px', padding: '0.75rem',
                  background: 'var(--bg-tertiary)', border: '1px solid var(--glass-border)',
                  borderRadius: '8px', color: 'var(--text-primary)', resize: 'vertical',
                  marginBottom: '1rem'
                }}
              />
              <Button type="button" variant="secondary" onClick={handleBulkImport}>
                Import Data
              </Button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {quizQuestions.map((q, idx) => (
                <div key={idx} style={{ padding: '1.5rem', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', border: '1px solid var(--glass-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                    <h3 style={{ fontSize: '1rem' }}>Question {idx + 1}</h3>
                    {quizQuestions.length > 1 && (
                      <button type="button" onClick={() => handleRemoveQuizQuestion(idx)} style={{ background: 'none', border: 'none', color: 'var(--error)', cursor: 'pointer' }}>
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                  
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                    <select 
                      value={q.type || 'mcq'} 
                      onChange={e => handleUpdateQuizQuestion(idx, 'type', e.target.value)}
                      style={{
                        padding: '0.75rem', borderRadius: '8px', background: 'var(--bg-tertiary)',
                        border: '1px solid var(--glass-border)', color: 'var(--text-primary)', outline: 'none',
                        flex: '1 1 180px', minWidth: '160px'
                      }}
                    >
                      <option value="mcq">Multiple Choice</option>
                      <option value="text">Single Answer (Text Input)</option>
                    </select>
                    <Input 
                      placeholder="Section Name (e.g. GK, Math)"
                      value={q.section || 'General'}
                      onChange={e => handleUpdateQuizQuestion(idx, 'section', e.target.value)}
                      style={{ flex: '1 1 200px', minWidth: '180px' }}
                    />
                  </div>

                  <Input 
                    label="Question Text" 
                    placeholder="Enter the question..."
                    value={q.question}
                    onChange={e => handleUpdateQuizQuestion(idx, 'question', e.target.value)}
                    required
                    style={{ marginBottom: '1rem' }}
                  />
                  
                  {q.type === 'mcq' ? (
                    <div className="responsive-2col" style={{ marginBottom: '1rem' }}>
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input 
                            type="radio" 
                            name={`correct-${idx}`}
                            checked={q.correctOptionIndex === optIdx}
                            onChange={() => handleUpdateQuizQuestion(idx, 'correctOptionIndex', optIdx)}
                            style={{ cursor: 'pointer' }}
                            title="Mark as correct answer"
                          />
                          <Input 
                            placeholder={`Option ${optIdx + 1}`}
                            value={opt}
                            onChange={e => handleUpdateQuizOption(idx, optIdx, e.target.value)}
                            required
                            style={{ borderColor: q.correctOptionIndex === optIdx ? 'var(--success)' : '' }}
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ marginBottom: '1rem' }}>
                      <Input 
                        label="Correct Answer" 
                        placeholder="Enter the exact answer string..."
                        value={q.correctAnswer}
                        onChange={e => handleUpdateQuizQuestion(idx, 'correctAnswer', e.target.value)}
                        required
                        style={{ borderColor: 'var(--success)' }}
                      />
                    </div>
                  )}
                  
                  <div className="responsive-2col" style={{ maxWidth: '460px' }}>
                    <Input 
                      type="number"
                      label="Time Limit (Seconds)" 
                      value={q.timeLimitSec}
                      onChange={e => handleUpdateQuizQuestion(idx, 'timeLimitSec', parseInt(e.target.value) || 30)}
                      required
                    />
                    <Input 
                      type="number"
                      label="Points" 
                      value={q.points}
                      onChange={e => handleUpdateQuizQuestion(idx, 'points', parseInt(e.target.value) || 1)}
                      required
                    />
                  </div>
                </div>
              ))}
              
              <Button type="button" variant="secondary" onClick={handleAddQuizQuestion} style={{ alignSelf: 'flex-start' }}>
                <Plus size={16} /> Add Question
              </Button>
            </div>
          </Card>
        )}

        {gameType === 'logic-puzzle' && (
          <Card style={{ marginBottom: '2rem' }}>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '1rem' }}>Puzzle Sequence Configuration</h2>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {puzzles.map((puzzle, idx) => (
                <div key={idx} style={{ 
                  background: 'var(--bg-tertiary)', 
                  padding: '1.5rem', 
                  borderRadius: '12px',
                  border: '1px solid var(--glass-border)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 'bold' }}>Puzzle {idx + 1}</h3>
                    {puzzles.length > 1 && (
                      <button 
                        type="button" 
                        onClick={() => {
                          const updated = puzzles.filter((_, i) => i !== idx);
                          setPuzzles(updated);
                        }}
                        style={{ background: 'transparent', border: 'none', color: 'var(--error)', cursor: 'pointer' }}
                      >
                        <Trash2 size={18} />
                      </button>
                    )}
                  </div>
                  
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <label style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--text-secondary)' }}>Puzzle Type</label>
                      <select 
                        value={puzzle.type} 
                        onChange={e => {
                          const updated = [...puzzles];
                          const newType = e.target.value;
                          updated[idx].type = newType;
                          if (newType === 'sudoku') {
                            updated[idx].size = 'medium';
                          } else if (['easy', 'medium', 'hard'].includes(updated[idx].size)) {
                            updated[idx].size = '7x7';
                          }
                          setPuzzles(updated);
                        }}
                        style={{
                          padding: '0.75rem 1rem', borderRadius: '8px', background: 'var(--surface-2)',
                          border: '1px solid var(--border)', color: 'var(--text-primary)', outline: 'none'
                        }}
                      >
                        <option value="nonogram">Nonogram</option>
                        <option value="shikaku">Shikaku</option>
                        <option value="sudoku">Sudoku</option>
                      </select>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <label style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--text-secondary)' }}>
                        {puzzle.type === 'sudoku' ? 'Difficulty' : 'Generated Size'}
                      </label>
                      {puzzle.type === 'sudoku' ? (
                        <select 
                          value={puzzle.size || 'medium'} 
                          onChange={e => {
                            const updated = [...puzzles];
                            updated[idx].size = e.target.value;
                            setPuzzles(updated);
                          }}
                          style={{
                            padding: '0.75rem 1rem', borderRadius: '8px', background: 'var(--surface-2)',
                            border: '1px solid var(--border)', color: 'var(--text-primary)', outline: 'none'
                          }}
                        >
                          <option value="easy">Easy (~42 Clues)</option>
                          <option value="medium">Medium (~34 Clues)</option>
                          <option value="hard">Hard (~28 Clues)</option>
                        </select>
                      ) : (
                        <select 
                          value={puzzle.size} 
                          onChange={e => {
                            const updated = [...puzzles];
                            updated[idx].size = e.target.value;
                            setPuzzles(updated);
                          }}
                          style={{
                            padding: '0.75rem 1rem', borderRadius: '8px', background: 'var(--surface-2)',
                            border: '1px solid var(--border)', color: 'var(--text-primary)', outline: 'none'
                          }}
                        >
                          <option value="5x5">5x5</option>
                          <option value="7x7">7x7</option>
                          <option value="10x10">10x10</option>
                          <option value="15x15">15x15</option>
                        </select>
                      )}
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.875rem', fontWeight: '500', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.5rem' }}>
                      Custom Grid JSON (Optional - overrides auto-generation)
                    </label>
                    <textarea 
                      value={puzzle.customGrid}
                      onChange={e => {
                        const updated = [...puzzles];
                        updated[idx].customGrid = e.target.value;
                        setPuzzles(updated);
                      }}
                      placeholder={
                        puzzle.type === 'sudoku'
                          ? "[[5, 3, null, null, 7, null, null, null, null], [6, null, null, 1, 9, 5, null, null, null], ...]"
                          : puzzle.type === 'shikaku'
                            ? "[[null, null, 4], [null, 2, null]]"
                            : "[[true, false], [false, true]]"
                      }
                      style={{
                        width: '100%', height: '100px', padding: '0.75rem',
                        background: 'var(--bg-primary)', border: '1px solid var(--glass-border)',
                        borderRadius: '8px', color: 'var(--text-primary)', resize: 'vertical',
                        fontFamily: 'monospace'
                      }}
                    />
                  </div>
                </div>
              ))}
              
              <Button 
                type="button" 
                variant="secondary" 
                onClick={() => setPuzzles([...puzzles, { type: 'nonogram', size: '10x10', customGrid: '' }])}
                style={{ alignSelf: 'flex-start' }}
              >
                <Plus size={16} /> Add Puzzle
              </Button>
            </div>
          </Card>
        )}

        {gameType === 'map' && (
          <Card style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', margin: '0 0 0.25rem 0' }}>Map Locations Configuration</h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0 }}>
                  Build custom target locations or pick from our curated geography library with calibrated coordinates.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button
                  type="button"
                  onClick={() => setShowNewMapSetModal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', background: '#047857', borderColor: '#047857' }}
                >
                  <Plus size={15} /> New Map Set (Interactive Builder)
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowMapPresetsModal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
                >
                  <Globe size={15} /> Geography Library
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowMapBulk(!showMapBulk)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
                >
                  <BookOpen size={15} /> {showMapBulk ? 'Hide Bulk Import' : 'Bulk Import'}
                </Button>

                <Button
                  type="button"
                  onClick={() => setMapLocations([...mapLocations, { prompt: '', lat: 20, lng: 0, radiusKm: 500, fact: '' }])}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
                >
                  <Plus size={15} /> Add Custom
                </Button>
              </div>
            </div>

            {/* Category & Question Type Configuration Controls */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '1rem',
              background: 'var(--surface-2)',
              padding: '1rem 1.25rem',
              borderRadius: '10px',
              marginBottom: '1.5rem',
              border: '1px solid var(--border)'
            }}>
              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', marginBottom: '0.4rem' }}>
                  Target Map Category
                </label>
                <select
                  value={mapCategory}
                  onChange={(e) => setMapCategory(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem',
                    fontWeight: '600',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="india-states">🇮🇳 India: states and union territories</option>
                  <option value="india-cities">🏙️ India: Major Cities (60+)</option>
                  <option value="india-tourist">🏛️ India: Famous Tourist Places (60+)</option>
                  <option value="countries-world">🌍 Countries of the world</option>
                  <option value="mountain-ranges">🏔️ Mountain ranges</option>
                  <option value="oceans-seas-lakes">🌊 Oceans, seas and lakes</option>
                  <option value="deserts">🏜️ Deserts</option>
                  <option value="grasslands-plains">🌾 Grasslands and plains</option>
                  <option value="plateaus-basins">⛰️ Plateaus and basins</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', marginBottom: '0.4rem' }}>
                  Question Type
                </label>
                <div style={{
                  display: 'flex',
                  background: 'var(--surface)',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  padding: '3px'
                }}>
                  <button
                    type="button"
                    onClick={() => setMapQuestionType('find-on-map')}
                    style={{
                      flex: 1,
                      padding: '0.5rem',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      fontWeight: mapQuestionType === 'find-on-map' ? '700' : '500',
                      background: mapQuestionType === 'find-on-map' ? '#047857' : 'transparent',
                      color: mapQuestionType === 'find-on-map' ? '#ffffff' : 'var(--text-secondary)',
                      border: 'none',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    Find it on the map
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapQuestionType('name-the-place')}
                    style={{
                      flex: 1,
                      padding: '0.5rem',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      fontWeight: mapQuestionType === 'name-the-place' ? '700' : '500',
                      background: mapQuestionType === 'name-the-place' ? '#047857' : 'transparent',
                      color: mapQuestionType === 'name-the-place' ? '#ffffff' : 'var(--text-secondary)',
                      border: 'none',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    Name the place
                  </button>
                </div>
              </div>
            </div>

            {/* Bulk Import Drawer */}
            {showMapBulk && (
              <div style={{
                background: 'var(--surface-2)',
                padding: '1.25rem',
                borderRadius: '10px',
                border: '1px solid var(--border)',
                marginBottom: '1.5rem'
              }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 'bold', marginBottom: '0.4rem' }}>
                  Bulk Import Map Locations
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
                  Paste locations line by line in the format: <br />
                  <code style={{ background: 'var(--surface)', padding: '0.15rem 0.4rem', borderRadius: '4px' }}>
                    Prompt | Latitude | Longitude | AllowedRadiusKm | EducationalFact
                  </code>
                </p>
                <textarea
                  rows={4}
                  value={mapBulkText}
                  onChange={e => setMapBulkText(e.target.value)}
                  placeholder={`Tokyo, Japan | 35.6762 | 139.6503 | 150 | Most populous city in the world\nPyramids of Giza | 29.9792 | 31.1342 | 80 | The oldest of the Seven Wonders\nSahara Desert | 23.4162 | 25.6628 | 1500 | Largest hot desert on Earth`}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    borderRadius: '8px',
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.85rem',
                    marginBottom: '0.75rem'
                  }}
                />
                <Button type="button" onClick={handleBulkImportMap} style={{ fontSize: '0.85rem' }}>
                  Import Into Tournament
                </Button>
              </div>
            )}

            {/* Locations List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {mapLocations.map((loc, idx) => (
                <div key={idx} style={{ 
                  background: 'var(--surface-2)', 
                  padding: '1.25rem', 
                  borderRadius: '12px',
                  border: '1px solid var(--border)'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{
                        background: 'var(--primary)',
                        color: '#fff',
                        borderRadius: '50%',
                        width: '24px',
                        height: '24px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.75rem',
                        fontWeight: 'bold'
                      }}>
                        {idx + 1}
                      </span>
                      <h3 style={{ fontSize: '1rem', fontWeight: 'bold', margin: 0 }}>
                        {loc.prompt || `Location ${idx + 1}`}
                      </h3>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                      <button
                        type="button"
                        onClick={() => setActiveMapPickerIdx(idx)}
                        style={{
                          background: 'var(--surface)',
                          border: '1px solid var(--border)',
                          borderRadius: '6px',
                          color: 'var(--primary)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.4rem 0.75rem',
                          fontSize: '0.8rem',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        <MapPin size={14} /> Pick on Map
                      </button>

                      {mapLocations.length > 1 && (
                        <button 
                          type="button" 
                          onClick={() => {
                            const updated = mapLocations.filter((_, i) => i !== idx);
                            setMapLocations(updated);
                          }}
                          style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.4rem' }}
                          title="Delete location"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div className="responsive-2col" style={{ marginBottom: '0.85rem' }}>
                    <Input 
                      label="Location Prompt (e.g. Spot Tokyo, Japan)" 
                      value={loc.prompt}
                      onChange={e => {
                        const updated = [...mapLocations];
                        updated[idx].prompt = e.target.value;
                        setMapLocations(updated);
                      }}
                      required
                    />
                    <Input 
                      label="Study Fact / Hint (Revealed upon spotting)" 
                      value={loc.fact || ''}
                      placeholder="e.g. Home to over 37 million people"
                      onChange={e => {
                        const updated = [...mapLocations];
                        updated[idx].fact = e.target.value;
                        setMapLocations(updated);
                      }}
                    />
                  </div>

                  <div className="responsive-3col" style={{ alignItems: 'start' }}>
                    <Input 
                      type="number"
                      step="any"
                      label="Latitude" 
                      value={loc.lat}
                      onChange={e => {
                        const updated = [...mapLocations];
                        updated[idx].lat = parseFloat(e.target.value) || 0;
                        setMapLocations(updated);
                      }}
                      required
                    />
                    <Input 
                      type="number"
                      step="any"
                      label="Longitude" 
                      value={loc.lng}
                      onChange={e => {
                        const updated = [...mapLocations];
                        updated[idx].lng = parseFloat(e.target.value) || 0;
                        setMapLocations(updated);
                      }}
                      required
                    />
                    <div>
                      <Input 
                        type="number"
                        label="Allowed Radius (km)" 
                        value={loc.radiusKm}
                        onChange={e => {
                          const updated = [...mapLocations];
                          updated[idx].radiusKm = parseInt(e.target.value, 10) || 50;
                          setMapLocations(updated);
                        }}
                        required
                      />
                      {/* Radius quick presets */}
                      <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                        {[
                          { label: 'Landmark (80 km)', r: 80 },
                          { label: 'City (180 km)', r: 180 },
                          { label: 'Country (600 km)', r: 600 }
                        ].map(preset => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              const updated = [...mapLocations];
                              updated[idx].radiusKm = preset.r;
                              setMapLocations(updated);
                            }}
                            style={{
                              padding: '0.2rem 0.45rem',
                              borderRadius: '4px',
                              background: loc.radiusKm === preset.r ? 'var(--primary)' : 'var(--surface)',
                              color: loc.radiusKm === preset.r ? '#fff' : 'var(--text-secondary)',
                              border: '1px solid var(--border)',
                              fontSize: '0.7rem',
                              cursor: 'pointer'
                            }}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {gameType === 'crossword' && (
          <Card style={{ marginBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h2 style={{ fontSize: '1.25rem' }}>Crossword Words & Clues</h2>
            </div>
            
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem', fontSize: '0.9rem' }}>
              Enter the answer, a space, and then the clue. <strong>One word/clue pair per line.</strong><br/>
              <em>Example:</em><br/>
              <code>angle A shape made by two lines meeting</code><br/>
              <code>brake Stop a vehicle / sounds like something broken</code>
            </p>

            <textarea 
              value={crosswordText}
              onChange={(e) => setCrosswordText(e.target.value)}
              placeholder="angle A shape made by two lines meeting&#10;brake Stop a vehicle..."
              style={{
                width: '100%',
                minHeight: '300px',
                padding: '1rem',
                borderRadius: '8px',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
                outline: 'none',
                resize: 'vertical',
                fontFamily: 'monospace',
                lineHeight: '1.5'
              }}
              required
            />
            
            <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <Button type="button" variant="secondary" onClick={handlePreviewCrossword} style={{ alignSelf: 'flex-start' }}>
                Preview Layout
              </Button>
              
              {crosswordPreview && (
                <div style={{ 
                  marginTop: '1rem',
                  padding: '1rem',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  display: 'flex',
                  justifyContent: 'center',
                  overflowX: 'auto'
                }}>
                  <div style={{
                    display: 'grid', 
                    gridTemplateColumns: `repeat(${crosswordPreview[0].length}, 30px)`, 
                    gridTemplateRows: `repeat(${crosswordPreview.length}, 30px)`,
                    gap: '0',
                    border: '2px solid var(--glass-border)',
                    backgroundColor: '#000'
                  }}>
                    {crosswordPreview.map((row, r) => (
                      Array.from(row).map((cell, c) => (
                        <div key={`${r},${c}`} style={{ 
                          width: '30px', 
                          height: '30px', 
                          backgroundColor: cell === '-' ? '#1a1a2e' : '#fff',
                          border: cell === '-' ? 'none' : '1px solid #333',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#000',
                          fontWeight: 'bold',
                          textTransform: 'uppercase'
                        }}>
                          {cell !== '-' ? cell : ''}
                        </div>
                      ))
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem', flexWrap: 'wrap' }}>
          <Button type="submit" style={{ flex: 1, minWidth: '200px', fontSize: '1.1rem', padding: '1rem' }}>
            {id ? 'Update Tournament' : 'Publish Tournament'}
          </Button>
          {id && (
            <Button 
              type="button" 
              variant="danger" 
              onClick={handleDeleteTournament} 
              style={{ padding: '1rem 1.5rem', fontSize: '1.1rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
            >
              <Trash2 size={18} /> Delete Tournament
            </Button>
          )}
        </div>
      </form>

      {/* Themed In-Built Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={pendingDeleteModal}
        onClose={() => setPendingDeleteModal(false)}
        onConfirm={executeDelete}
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

      {/* New Map Set Interactive Builder Modal (SIBAQ Tracker Model) */}
      {showNewMapSetModal && (
        <NewMapSetModal
          isOpen={true}
          onClose={() => setShowNewMapSetModal(false)}
          onSaveSet={handleSaveNewMapSet}
        />
      )}
    </div>
  );
};

export default CreateTournament;
