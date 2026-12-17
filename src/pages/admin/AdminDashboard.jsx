import React, { useEffect, useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import EmptyState from '../../components/ui/EmptyState';
import { SkeletonBlock, SkeletonCardGrid, SkeletonRows } from '../../components/ui/Skeleton';
import { toast } from '../../components/ui/Toast';
import { ConfirmModal } from '../../components/ui/Modal';
import { dbService, authService } from '../../services/db';
import BlindPassagePrintModal from '../../components/admin/BlindPassagePrintModal';
import { 
  Plus, Users, Calendar, Keyboard, Edit, Trash2, 
  RotateCcw, Lock, Search, Copy, Check, Eye, EyeOff, Filter,
  MessageSquare, Star, Bug, Lightbulb, Ban, UserCheck, Clock, Shield,
  Trophy, Link2, ArrowLeft, ArrowRight, MoreVertical, Radio, CheckCircle2, Globe, X, Printer
} from 'lucide-react';

const AdminDashboard = () => {
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [checkingClaim, setCheckingClaim] = useState(true);
  const [adminUnlocked, setAdminUnlocked] = useState(false);

  const [tournaments, setTournaments] = useState([]);
  const [tournamentsPage, setTournamentsPage] = useState({ hasMore: false, nextCursor: null });
  const [loading, setLoading] = useState(true);
  const [loadingMoreTournaments, setLoadingMoreTournaments] = useState(false);
  const [tournamentsError, setTournamentsError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'upcoming' | 'ended'
  const [disciplineFilter, setDisciplineFilter] = useState('all'); // 'all' | 'typing' | 'quiz' | 'map' | 'crossword' | 'logic-puzzle'
  const [revealedCodes, setRevealedCodes] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [copiedLinkId, setCopiedLinkId] = useState(null);
  const [actionMenuState, setActionMenuState] = useState(null); // { id, tournament, top, right } | null
  const [printPassageTournament, setPrintPassageTournament] = useState(null);
  const [activeTab, setActiveTab] = useState('tournaments'); // 'tournaments' | 'users' | 'feedback' | 'practice'

  // Feedback State
  const [feedbackList, setFeedbackList] = useState([]);
  const [feedbackPage, setFeedbackPage] = useState({ hasMore: false, nextCursor: null });
  const [feedbackLoaded, setFeedbackLoaded] = useState(false);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [loadingMoreFeedback, setLoadingMoreFeedback] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [feedbackTypeFilter, setFeedbackTypeFilter] = useState('all');
  const [feedbackSearch, setFeedbackSearch] = useState('');

  // User Management State
  const [userList, setUserList] = useState([]);
  const [usersPage, setUsersPage] = useState({ hasMore: false, nextCursor: null });
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [userLoading, setUserLoading] = useState(false);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const [usersError, setUsersError] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [genericConfirm, setGenericConfirm] = useState(null); // 'all' | 'active' | 'suspended' | 'banned'
  const [userActionModal, setUserActionModal] = useState(null); // { user, type: 'suspend' | 'ban' } | null
  const [suspendDurationHours, setSuspendDurationHours] = useState('24');
  const [customHours, setCustomHours] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const tabsSectionRef = useRef(null);
  const actionMenuTriggerRef = useRef(null);
  const actionMenuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!actionMenuState) return undefined;
    const closeMenu = () => setActionMenuState(null);
    const handlePointerDown = (e) => {
      if (actionMenuRef.current?.contains(e.target)) return;
      if (actionMenuTriggerRef.current?.contains(e.target)) return;
      closeMenu();
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeMenu();
        actionMenuTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('resize', closeMenu);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('resize', closeMenu);
    };
  }, [actionMenuState]);

  const fetchTournaments = async (append = false) => {
    const isAppend = append === true;
    if (isAppend) {
      if (!tournamentsPage.hasMore || !tournamentsPage.nextCursor) return;
      setLoadingMoreTournaments(true);
    } else {
      setLoading(true);
      setTournamentsError('');
    }
    try {
      const { items, page } = await dbService.getAdminPage({
        scope: 'tournaments',
        limit: 50,
        cursor: isAppend ? tournamentsPage.nextCursor : null
      });
      setTournaments((prev) => {
        const merged = isAppend ? [...prev, ...items] : items;
        const seen = new Set();
        return merged
          .filter((item) => {
            if (seen.has(item.id)) return false;
            seen.add(item.id);
            return true;
          })
          .sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
      });
      setTournamentsPage(page || { hasMore: false, nextCursor: null });
    } catch (err) {
      console.error("Error fetching tournaments:", err);
      const msg = err?.message || 'Failed to load tournaments.';
      setTournamentsError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setLoadingMoreTournaments(false);
    }
  };

  const fetchFeedback = async (append = false) => {
    const isAppend = append === true;
    if (isAppend) {
      if (!feedbackPage.hasMore || !feedbackPage.nextCursor) return;
      setLoadingMoreFeedback(true);
    } else {
      setFeedbackLoading(true);
      setFeedbackError('');
    }
    try {
      const { items, page } = await dbService.getAdminPage({
        scope: 'feedback',
        limit: 50,
        cursor: isAppend ? feedbackPage.nextCursor : null
      });
      setFeedbackList((prev) => {
        const merged = isAppend ? [...prev, ...items] : items;
        const seen = new Set();
        return merged.filter((item) => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        });
      });
      setFeedbackPage(page || { hasMore: false, nextCursor: null });
      setFeedbackLoaded(true);
    } catch (err) {
      console.error("Error fetching feedback:", err);
      const msg = err?.message || 'Failed to load feedback submissions.';
      setFeedbackError(msg);
      toast.error(msg);
    } finally {
      setFeedbackLoading(false);
      setLoadingMoreFeedback(false);
    }
  };

  const fetchUsers = async (append = false) => {
    const isAppend = append === true;
    if (isAppend) {
      if (!usersPage.hasMore || !usersPage.nextCursor) return;
      setLoadingMoreUsers(true);
    } else {
      setUserLoading(true);
      setUsersError('');
    }
    try {
      const { items, page } = await dbService.getAdminPage({
        scope: 'users',
        limit: 50,
        cursor: isAppend ? usersPage.nextCursor : null
      });
      setUserList((prev) => {
        const merged = isAppend ? [...prev, ...items] : items;
        const seen = new Set();
        return merged.filter((item) => {
          if (seen.has(item.username)) return false;
          seen.add(item.username);
          return true;
        });
      });
      setUsersPage(page || { hasMore: false, nextCursor: null });
      setUsersLoaded(true);
    } catch (err) {
      console.error("Error fetching users:", err);
      const msg = err?.message || 'Failed to load registered users.';
      setUsersError(msg);
      toast.error(msg);
    } finally {
      setUserLoading(false);
      setLoadingMoreUsers(false);
    }
  };

  useEffect(() => {
    let active = true;
    const verify = async () => {
      setCheckingClaim(true);
      const isVerified = await authService.refreshAdminClaim();
      if (!active) return;
      setAdminUnlocked(isVerified);
      setCheckingClaim(false);
      if (isVerified) {
        fetchTournaments();
      }
    };
    verify();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!adminUnlocked) return;
    if (activeTab === 'users' && !usersLoaded && !userLoading && !usersError) {
      fetchUsers();
    } else if (activeTab === 'feedback' && !feedbackLoaded && !feedbackLoading && !feedbackError) {
      fetchFeedback();
    }
  }, [activeTab, adminUnlocked, usersLoaded, feedbackLoaded, userLoading, feedbackLoading, usersError, feedbackError]);

  const handleAdminCredentialLogin = async (e) => {
    e?.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      await authService.loginAdmin(adminUsername.trim(), adminPassword);
      setAdminUnlocked(true);
      setAdminPassword('');
      fetchTournaments();
    } catch (err) {
      setAuthError(err?.message || 'Administrator authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminGoogleLogin = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await authService.loginWithGoogle();
      const verified = await authService.refreshAdminClaim();
      if (!verified) {
        setAuthError('This Google account does not have an Administrator custom claim.');
        setAdminUnlocked(false);
        return;
      }
      setAdminUnlocked(true);
      fetchTournaments();
    } catch (err) {
      setAuthError(err?.message || 'Google Admin Sign-In failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDelete = (id, name) => {
    setGenericConfirm({
      title: "Delete Tournament?",
      message: `Are you sure you want to permanently delete "${name}"? This action cannot be undone.`,
      confirmText: "Delete Tournament",
      variant: "danger",
      icon: <Trash2 size={26} />,
      onConfirm: async () => {
        try {
          await dbService.deleteTournament(id);
          setGenericConfirm(null);
          toast.success(`Deleted tournament "${name}".`);
          fetchTournaments();
        } catch (err) {
          console.error("Failed to delete tournament:", err);
          setGenericConfirm({
            title: "Delete Failed",
            message: err?.message || "Could not delete this tournament. Please try again.",
            confirmText: "Close",
            cancelText: null,
            variant: "danger",
            onConfirm: () => setGenericConfirm(null)
          });
        }
      }
    });
  };

  const handleResetLeaderboard = (id, name) => {
    setGenericConfirm({
      title: "Restart Tournament?",
      message: `Are you sure you want to restart "${name}"? All candidate scores and submissions on its leaderboard will be cleared.`,
      confirmText: "Restart & Reset Scores",
      variant: "warning",
      icon: <RotateCcw size={26} />,
      onConfirm: async () => {
        try {
          await dbService.resetLeaderboard(id);
          setGenericConfirm(null);
          toast.success(`Restarted "${name}" and cleared leaderboard scores.`);
        } catch (err) {
          console.error("Failed to reset leaderboard:", err);
          setGenericConfirm({
            title: "Restart Failed",
            message: err?.message || "Could not restart this tournament. Please try again.",
            confirmText: "Close",
            cancelText: null,
            variant: "danger",
            onConfirm: () => setGenericConfirm(null)
          });
        }
      }
    });
  };

  const openActionMenu = (e, tournament) => {
    e.stopPropagation();
    const btn = e.currentTarget;
    if (actionMenuState?.id === tournament.id) {
      setActionMenuState(null);
      return;
    }
    const rect = btn.getBoundingClientRect();
    const estimatedHeight = 136;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < estimatedHeight + 12 && rect.top > estimatedHeight + 12;
    const top = openUp
      ? Math.max(8, rect.top - estimatedHeight - 6)
      : Math.min(window.innerHeight - estimatedHeight - 8, rect.bottom + 6);
    const right = Math.max(8, window.innerWidth - rect.right);
    actionMenuTriggerRef.current = btn;
    setActionMenuState({ id: tournament.id, tournament, top, right });
    requestAnimationFrame(() => {
      const firstItem = actionMenuRef.current?.querySelector('[role="menuitem"]');
      firstItem?.focus();
    });
  };

  const handleActionMenuKeyDown = (e) => {
    const items = Array.from(actionMenuRef.current?.querySelectorAll('[role="menuitem"]') || []);
    const idx = items.indexOf(e.currentTarget);
    if (idx === -1) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setActionMenuState(null);
    }
  };

  const handleUpdateFeedbackStatus = async (feedbackId, nextStatus) => {
    try {
      await dbService.updateFeedbackStatus(feedbackId, nextStatus);
      setFeedbackList((prev) =>
        prev.map((item) =>
          item.id === feedbackId ? { ...item, status: nextStatus } : item
        )
      );
      toast.success(`Feedback ticket marked as ${nextStatus}.`);
    } catch (err) {
      toast.error(err?.message || 'Could not update feedback status.');
    }
  };

  const toggleRevealCode = (id) => {
    setRevealedCodes(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const copyToClipboard = async (text) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  const handleCopyCode = async (id, code, e) => {
    e.stopPropagation();
    const ok = await copyToClipboard(code);
    if (ok) {
      setCopiedId(id);
      toast.success(`Access code "${code}" copied.`);
      setTimeout(() => setCopiedId(null), 2000);
    } else {
      setGenericConfirm({
        title: "Tournament Code",
        message: `Copy this access code manually: ${code}`,
        confirmText: "Close",
        cancelText: null,
        variant: "primary",
        onConfirm: () => setGenericConfirm(null)
      });
    }
  };

  const handleCopyLink = async (id, e) => {
    e.stopPropagation();
    const link = `${window.location.origin}/arena/${id}`;
    const ok = await copyToClipboard(link);
    if (ok) {
      setCopiedLinkId(id);
      toast.success('Arena invite link copied.');
      setTimeout(() => setCopiedLinkId(null), 2000);
    } else {
      setGenericConfirm({
        title: "Tournament Link",
        message: `Copy this shareable link manually: ${link}`,
        confirmText: "Close",
        cancelText: null,
        variant: "primary",
        onConfirm: () => setGenericConfirm(null)
      });
    }
  };

  const handleOpenSuspendModal = (user) => {
    setUserActionModal({ user, type: 'suspend' });
    setSuspendDurationHours('24');
    setCustomHours('');
    setActionReason('');
  };

  const handleOpenBanModal = (user) => {
    setUserActionModal({ user, type: 'ban' });
    setActionReason('');
  };

  const handleSubmitUserAction = async (e) => {
    e?.preventDefault();
    if (!userActionModal?.user) return;
    const { user, type } = userActionModal;
    setActionLoading(true);
    try {
      if (type === 'suspend') {
        const hours = suspendDurationHours === 'custom' ? parseFloat(customHours) : parseFloat(suspendDurationHours);
        if (!hours || isNaN(hours) || hours <= 0) {
          setGenericConfirm({
            title: "Invalid Duration",
            message: "Please enter a valid positive duration in hours.",
            confirmText: "Got it",
            cancelText: null,
            variant: "warning",
            onConfirm: () => setGenericConfirm(null)
          });
          setActionLoading(false);
          return;
        }
        await dbService.suspendUser(user.username, hours, actionReason);
        toast.warning(`Suspended @${user.username} for ${hours}h.`);
      } else if (type === 'ban') {
        await dbService.banUser(user.username, actionReason);
        toast.warning(`Banned @${user.username}.`);
      }
      setUserActionModal(null);
      fetchUsers();
    } catch (err) {
      setGenericConfirm({
        title: "Action Failed",
        message: err.message,
        confirmText: "Close",
        cancelText: null,
        variant: "danger",
        onConfirm: () => setGenericConfirm(null)
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleReactivateUser = (username) => {
    setGenericConfirm({
      title: "Reactivate Account?",
      message: `Reactivate account for @${username}? Any active suspension or ban will be lifted immediately.`,
      confirmText: "Reactivate Account",
      variant: "primary",
      icon: <UserCheck size={26} />,
      onConfirm: async () => {
        try {
          await dbService.reactivateUser(username);
          setGenericConfirm(null);
          toast.success(`Reactivated @${username}.`);
          fetchUsers();
        } catch (err) {
          console.error("Error reactivating user:", err);
          setGenericConfirm({
            title: "Reactivate Failed",
            message: err?.message || "Could not reactivate this user.",
            confirmText: "Close",
            cancelText: null,
            variant: "danger",
            onConfirm: () => setGenericConfirm(null)
          });
        }
      }
    });
  };

  const handleDeleteUser = (username) => {
    setGenericConfirm({
      title: "Delete User?",
      message: `Are you sure you want to PERMANENTLY delete user @${username}? This action is irreversible.`,
      confirmText: "Delete User",
      variant: "danger",
      icon: <Trash2 size={26} />,
      onConfirm: async () => {
        try {
          await dbService.deleteUser(username);
          setGenericConfirm(null);
          toast.success(`Deleted user @${username}.`);
          fetchUsers();
        } catch (err) {
          console.error("Error deleting user:", err);
          setGenericConfirm({
            title: "Delete User Failed",
            message: err?.message || "Could not delete this user.",
            confirmText: "Close",
            cancelText: null,
            variant: "danger",
            onConfirm: () => setGenericConfirm(null)
          });
        }
      }
    });
  };

  const getStatus = (startStr, endStr) => {
    const current = new Date();
    const start = new Date(startStr);
    const end = new Date(endStr);
    if (current >= start && current <= end) {
      return { key: 'live', label: 'LIVE', pillClass: 'status-pill status-pill-live', icon: <Radio size={12} /> };
    } else if (current < start) {
      return { key: 'scheduled', label: 'SCHEDULED', pillClass: 'status-pill status-pill-warning', icon: <Clock size={12} /> };
    }
    return { key: 'ended', label: 'ENDED', pillClass: 'status-pill status-pill-ended', icon: <CheckCircle2 size={12} /> };
  };

  const getBadgeClass = (gt = '') => {
    const norm = gt.toLowerCase();
    if (norm === 'quiz') return 'badge-disc badge-disc-quiz';
    if (norm === 'map') return 'badge-disc badge-disc-map';
    if (norm === 'crossword') return 'badge-disc badge-disc-crossword';
    if (norm === 'pathlock' || norm === 'crownlock' || norm === 'strategy') return 'badge-disc badge-disc-strategy';
    if (norm === 'nonogram' || norm === 'shikaku' || norm === 'sudoku' || norm === 'logic' || norm === 'logic-puzzle') return 'badge-disc badge-disc-puzzle';
    return 'badge-disc badge-disc-typing';
  };

  const getFormatLabel = (gt = 'typing', tObj = null) => {
    const norm = gt.toLowerCase();
    if (norm === 'typing' && tObj?.typingMode === 'blind') return 'BLIND TYPING';
    if (norm === 'logic-puzzle') return 'LOGIC PUZZLE';
    if (norm === 'pathlock') return 'PATHLOCK 2P';
    if (norm === 'crownlock') return 'CROWNLOCK 4P';
    return norm.toUpperCase();
  };

  const practiceModes = [
    { id: 'practice-english', name: 'English Sprint', format: 'Typing', desc: 'Standard English typing speed & accuracy drill.' },
    { id: 'practice-arabic', name: 'Arabic Focus', format: 'Typing', desc: 'Standard Arabic typography test.' },
    { id: 'practice-urdu', name: 'Urdu Focus', format: 'Typing', desc: 'Nastaliq Urdu script practice sprint.' },
    { id: 'practice-bilingual', name: 'Bilingual Challenge', format: 'Typing', desc: 'English followed by Arabic script.' },
    { id: 'practice-trilingual', name: 'Trilingual Master', format: 'Typing', desc: 'English, Arabic, and Urdu in one test.' },
    { id: 'practice-quiz-gk', name: 'General Knowledge', format: 'Quiz', desc: 'Mock quiz trivia questions across world facts.' },
    { id: 'practice-quiz-tech', name: 'Tech & Science', format: 'Quiz', desc: 'Coding, physics, and science MCQ practice.' },
    { id: 'practice-nonogram-5x5', name: '5x5 Easy Nonogram', format: 'Logic', desc: 'Row and column clue painting deduction.' },
    { id: 'practice-nonogram-10x10', name: '10x10 Medium Nonogram', format: 'Logic', desc: 'Medium picture tile deduction challenge.' },
    { id: 'practice-shikaku-5x5', name: '5x5 Beginner Shikaku', format: 'Logic', desc: 'Rectangular grid area partitioning.' },
    { id: 'practice-sudoku-easy', name: 'Sudoku (Easy)', format: 'Logic', desc: 'Classic 9x9 number grid with starter clues.' },
    { id: 'practice-sudoku-medium', name: 'Sudoku (Medium)', format: 'Logic', desc: '9x9 logical number placement deduction.' },
    { id: 'practice-map', name: 'World Geography', format: 'Map', desc: 'Pinpoint world capitals, flags, and countries.' },
    { id: 'practice-crossword', name: 'Cryptic Crossword', format: 'Crossword', desc: 'Intersecting clue word puzzle practice.' },
    { id: 'practice-pathlock', name: 'PATHLOCK (2P)', format: 'Strategy', desc: '9×9 two-player tactical barricade race.' },
    { id: 'practice-crownlock', name: 'CROWNLOCK (4P)', format: 'Strategy', desc: '11×11 four-player Crown center race.' }
  ];

  // Executive Metrics Calculations
  const now = new Date();
  const liveCount = tournaments.filter(t => new Date(t.startTime) <= now && new Date(t.endTime) >= now).length;
  const activeUsersCount = userList.filter(u => u.status === 'active' || !u.status || (u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) <= now)).length;
  const restrictedUsersCount = userList.filter(u => u.status === 'banned' || (u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) > now)).length;
  const bugCount = feedbackList.filter(f => f.type === 'bug' && !['resolved', 'closed'].includes(f.status)).length;

  // Tournament Counts by Discipline
  const typingCount = tournaments.filter(t => (t.gameType || 'typing') === 'typing').length;
  const quizCount = tournaments.filter(t => t.gameType === 'quiz').length;
  const mapCount = tournaments.filter(t => t.gameType === 'map').length;
  const crosswordCount = tournaments.filter(t => t.gameType === 'crossword').length;
  const puzzleCount = tournaments.filter(t => ['logic-puzzle', 'nonogram', 'shikaku', 'sudoku'].includes(t.gameType)).length;
  const strategyCount = tournaments.filter(t => ['pathlock', 'crownlock'].includes(t.gameType)).length;

  // Filtered Tournaments
  const upcomingCount = tournaments.filter(t => now < new Date(t.startTime)).length;
  const endedCount = tournaments.filter(t => now > new Date(t.endTime)).length;

  const filteredTournaments = tournaments.filter(t => {
    const gType = t.gameType || 'typing';
    if (disciplineFilter !== 'all') {
      if (disciplineFilter === 'logic-puzzle') {
        if (!['logic-puzzle', 'nonogram', 'shikaku', 'sudoku'].includes(gType)) return false;
      } else if (disciplineFilter === 'strategy') {
        if (!['pathlock', 'crownlock'].includes(gType)) return false;
      } else if (gType !== disciplineFilter) {
        return false;
      }
    }

    if (statusFilter !== 'all') {
      const start = new Date(t.startTime);
      const end = new Date(t.endTime);
      if (statusFilter === 'active' && !(now >= start && now <= end)) return false;
      if (statusFilter === 'upcoming' && !(now < start)) return false;
      if (statusFilter === 'ended' && !(now > end)) return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const matchName = (t.name || '').toLowerCase().includes(q);
      const matchCode = (t.accessCode || '').toLowerCase().includes(q);
      const matchHost = (t.creatorName || t.createdBy || '').toLowerCase().includes(q);
      const matchId = (t.id || '').toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchHost && !matchId) return false;
    }

    return true;
  });

  const mainTabs = [
    { id: 'tournaments', label: 'Tournaments', icon: <Trophy size={18} />, badge: tournaments.length + (tournamentsPage.hasMore ? '+' : '') },
    { id: 'users', label: 'User Control', icon: <Users size={18} />, badge: usersLoaded ? userList.length + (usersPage.hasMore ? '+' : '') : '•' },
    { id: 'feedback', label: 'Feedback & Reports', icon: <MessageSquare size={18} />, badge: feedbackLoaded ? feedbackList.length + (feedbackPage.hasMore ? '+' : '') : '•' },
    { id: 'practice', label: 'Practice Arenas', icon: <Keyboard size={18} />, badge: practiceModes.length }
  ];

  if (checkingClaim) {
    return (
      <div className="container" style={{ maxWidth: '1040px', margin: '0 auto', paddingTop: '2.5rem', paddingBottom: '4rem' }}>
        <SkeletonCardGrid count={2} />
      </div>
    );
  }

  if (!adminUnlocked) {
    const user = authService.getCurrentUser();

    return (
      <div className="container" style={{ maxWidth: '480px', margin: '0 auto', paddingTop: '4rem', paddingBottom: '4rem' }}>
        <Card padding="2.25rem" style={{ textAlign: 'center', boxShadow: 'var(--glass-shadow)', border: '1.5px solid var(--border)' }}>
          <div style={{
            width: '56px', height: '56px', borderRadius: '50%',
            background: 'rgba(99, 102, 241, 0.12)', border: '1.5px solid var(--primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 1.25rem', color: 'var(--primary)'
          }}>
            <Shield size={28} />
          </div>

          <h2 style={{ fontSize: '1.65rem', fontWeight: '800', marginBottom: '0.4rem', color: 'var(--text-primary)' }}>
            Admin Console Access
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: '1.5rem', lineHeight: '1.5' }}>
            Sign in with a verified Administrator Firebase account to manage tournaments, moderate users, and inspect submissions.
          </p>

          {user && (
            <div style={{ background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.28)', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1.25rem', fontSize: '0.82rem', color: 'var(--warning)' }}>
              Active session <strong>@{user.username}</strong> does not have an Administrator custom claim.
            </div>
          )}

          {authError && (
            <div role="alert" style={{ background: 'var(--danger-bg)', border: '1px solid var(--danger-border)', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1.1rem', fontSize: '0.85rem', color: 'var(--danger)', textAlign: 'left' }}>
              {authError}
            </div>
          )}

          <Button
            type="button"
            variant="secondary"
            disabled={authLoading}
            onClick={handleAdminGoogleLogin}
            style={{ width: '100%', padding: '0.72rem', fontSize: '0.9rem', fontWeight: '600', marginBottom: '1rem' }}
          >
            Sign In with Admin Google Account
          </Button>

          <form onSubmit={handleAdminCredentialLogin} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', textAlign: 'left' }}>
            <Input
              id="admin-login-username"
              label="Administrator Username"
              placeholder="Enter admin username..."
              value={adminUsername}
              onChange={(e) => { setAdminUsername(e.target.value); setAuthError(''); }}
              required
            />
            <Input
              id="admin-login-password"
              type="password"
              label="Password"
              placeholder="Enter password..."
              value={adminPassword}
              onChange={(e) => { setAdminPassword(e.target.value); setAuthError(''); }}
              required
            />

            <Button type="submit" disabled={authLoading} style={{ padding: '0.75rem', fontSize: '0.92rem', fontWeight: '700', width: '100%' }}>
              {authLoading ? 'Authenticating...' : 'Authenticate & Open Console'}
            </Button>
          </form>

          <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)' }}>
            <Link to="/dashboard" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <ArrowLeft size={14} /> Return to Tournaments
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: '1120px', margin: '0 auto', padding: '1rem 1rem 4rem' }}>
      
      {/* Header Banner */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.25rem 0.65rem', borderRadius: '14px', background: 'rgba(99, 102, 241, 0.12)', border: '1px solid rgba(99, 102, 241, 0.25)', fontSize: '0.75rem', fontWeight: '700', color: 'var(--primary-text)', marginBottom: '0.5rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <Shield size={12} /> Master Admin Hub
          </div>
          <h1 style={{ fontSize: '2rem', margin: 0, fontWeight: '800', fontFamily: 'var(--font-display)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            OmniArena Console
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem', marginBottom: 0 }}>
            Oversee live competitions, manage leaderboards, inspect user reports, and maintain platform security.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            onClick={() => navigate('/live-quiz/create')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.75rem 1.05rem', fontSize: '0.92rem', fontWeight: '700' }}
          >
            <Radio size={17} /> Host Live Show
          </Button>
          <Button 
            variant="primary" 
            onClick={() => navigate('/admin/tournament/create')} 
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1.25rem', fontSize: '0.95rem', fontWeight: '700' }}
          >
            <Plus size={18} /> Create Tournament
          </Button>
        </div>
      </div>

      {/* Top Executive Metric HUD */}
      {(() => {
        const scrollToTabs = () => {
          requestAnimationFrame(() => {
            tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          });
        };

        const hasTournamentLoadError = Boolean(tournamentsError) && tournaments.length === 0;
        const hasUsersLoadError = Boolean(usersError) && !usersLoaded;
        const hasFeedbackLoadError = Boolean(feedbackError) && !feedbackLoaded;

        const isLiveSelected = activeTab === 'tournaments' && statusFilter === 'active';
        const isTotalSelected = activeTab === 'tournaments' && statusFilter === 'all' && disciplineFilter === 'all';
        const isUsersSelected = activeTab === 'users';
        const isFeedbackSelected = activeTab === 'feedback';

        return (
          <div className="admin-executive-hud" role="region" aria-label="Dashboard overview shortcuts">
            {/* Live Tournaments */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('tournaments');
                setDisciplineFilter('all');
                setStatusFilter('active');
                if (hasTournamentLoadError && !loading) fetchTournaments();
                scrollToTabs();
              }}
              className={`glass-panel animate-fade-in admin-kpi-card${isLiveSelected ? ' is-selected' : ''}`}
              style={{ borderLeft: '4px solid var(--success)' }}
              aria-label={`Live Now: ${loading ? 'Loading active competitions' : hasTournamentLoadError ? 'Failed to load competitions, click to retry' : `${liveCount} active competitions`}. Show live tournaments.`}
              aria-pressed={isLiveSelected}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Live Now
                </span>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: hasTournamentLoadError ? 'var(--danger)' : 'var(--success)', boxShadow: hasTournamentLoadError ? 'none' : '0 0 8px var(--success)' }} />
              </div>
              <div style={{ minHeight: '2.75rem', display: 'flex', alignItems: 'center', width: '100%' }}>
                {loading ? (
                  <SkeletonBlock width="60px" height="2.1rem" />
                ) : hasTournamentLoadError ? (
                  <span style={{ fontSize: '1.45rem', fontWeight: '800', color: 'var(--danger)', fontFamily: 'var(--font-display)' }}>
                    Retry Load
                  </span>
                ) : (
                  <span style={{ fontSize: '2.15rem', fontWeight: '800', color: 'var(--success)', lineHeight: 1.1 }} className="font-mono-numbers">
                    {liveCount}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.8rem', color: hasTournamentLoadError ? 'var(--danger)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', width: '100%' }}>
                <span>{hasTournamentLoadError ? 'Could not load contests — click to retry' : 'Active matches accepting submissions'}</span>
                <ArrowRight size={14} style={{ flexShrink: 0, opacity: 0.7 }} />
              </div>
            </button>

            {/* Total Tournaments */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('tournaments');
                setDisciplineFilter('all');
                setStatusFilter('all');
                if (hasTournamentLoadError && !loading) fetchTournaments();
                scrollToTabs();
              }}
              className={`glass-panel animate-fade-in admin-kpi-card${isTotalSelected ? ' is-selected' : ''}`}
              style={{ borderLeft: '4px solid var(--primary)' }}
              aria-label={`Total Contests: ${loading ? 'Loading tournaments' : hasTournamentLoadError ? 'Failed to load tournaments, click to retry' : `${tournaments.length}${tournamentsPage.hasMore ? '+' : ''} contests`}. Show all tournament formats.`}
              aria-pressed={isTotalSelected}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Total Contests
                </span>
                <Trophy size={16} color="var(--primary-text)" />
              </div>
              <div style={{ minHeight: '2.75rem', display: 'flex', alignItems: 'center', width: '100%' }}>
                {loading ? (
                  <SkeletonBlock width="68px" height="2.1rem" />
                ) : hasTournamentLoadError ? (
                  <span style={{ fontSize: '1.45rem', fontWeight: '800', color: 'var(--danger)', fontFamily: 'var(--font-display)' }}>
                    Retry Load
                  </span>
                ) : (
                  <span style={{ fontSize: '2.15rem', fontWeight: '800', color: 'var(--text-primary)', lineHeight: 1.1 }} className="font-mono-numbers">
                    {`${tournaments.length}${tournamentsPage.hasMore ? '+' : ''}`}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.8rem', color: hasTournamentLoadError ? 'var(--danger)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', width: '100%' }}>
                <span>{hasTournamentLoadError ? 'Could not load contests — click to retry' : 'Across Typing, Quiz, Maps, and Puzzles'}</span>
                <ArrowRight size={14} style={{ flexShrink: 0, opacity: 0.7 }} />
              </div>
            </button>

            {/* Registered Accounts */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('users');
                if (hasUsersLoadError && !userLoading) fetchUsers();
                scrollToTabs();
              }}
              className={`glass-panel animate-fade-in admin-kpi-card${isUsersSelected ? ' is-selected' : ''}`}
              style={{ borderLeft: '4px solid var(--disc-quiz)' }}
              aria-label={`Registered Accounts: ${userLoading ? 'Loading accounts' : hasUsersLoadError ? 'Failed to load accounts, click to retry' : usersLoaded ? `${userList.length}${usersPage.hasMore ? '+' : ''} accounts` : 'View Accounts'}. Open User Control tab.`}
              aria-pressed={isUsersSelected}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Registered Accounts
                </span>
                <Users size={16} color="var(--disc-quiz)" />
              </div>
              <div style={{ minHeight: '2.75rem', display: 'flex', alignItems: 'center', width: '100%' }}>
                {userLoading ? (
                  <SkeletonBlock width="112px" height="2rem" />
                ) : hasUsersLoadError ? (
                  <span style={{ fontSize: '1.45rem', fontWeight: '800', color: 'var(--danger)', fontFamily: 'var(--font-display)' }}>
                    Retry Load
                  </span>
                ) : usersLoaded ? (
                  <span style={{ fontSize: '2.15rem', fontWeight: '800', color: 'var(--text-primary)', lineHeight: 1.1 }} className="font-mono-numbers">
                    {`${userList.length}${usersPage.hasMore ? '+' : ''}`}
                  </span>
                ) : (
                  <span style={{ fontSize: '1.45rem', fontWeight: '800', color: 'var(--text-primary)', fontFamily: 'var(--font-display)', lineHeight: 1.2 }}>
                    View Accounts
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.8rem', color: hasUsersLoadError ? 'var(--danger)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', width: '100%' }}>
                <span>
                  {hasUsersLoadError
                    ? 'Could not load accounts — click to retry'
                    : usersLoaded
                      ? `${activeUsersCount} active • ${restrictedUsersCount} restricted`
                      : 'Open User Control & moderation'}
                </span>
                <ArrowRight size={14} style={{ flexShrink: 0, opacity: 0.7 }} />
              </div>
            </button>

            {/* Community Feedback */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('feedback');
                if (hasFeedbackLoadError && !feedbackLoading) fetchFeedback();
                scrollToTabs();
              }}
              className={`glass-panel animate-fade-in admin-kpi-card${isFeedbackSelected ? ' is-selected' : ''}`}
              style={{ borderLeft: '4px solid var(--gold)' }}
              aria-label={`Community Feedback: ${feedbackLoading ? 'Loading feedback' : hasFeedbackLoadError ? 'Failed to load feedback, click to retry' : feedbackLoaded ? `${feedbackList.length}${feedbackPage.hasMore ? '+' : ''} submissions` : 'View Feedback'}. Open Feedback and Reports tab.`}
              aria-pressed={isFeedbackSelected}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Community Feedback
                </span>
                <MessageSquare size={16} color="var(--gold)" />
              </div>
              <div style={{ minHeight: '2.75rem', display: 'flex', alignItems: 'center', width: '100%' }}>
                {feedbackLoading ? (
                  <SkeletonBlock width="112px" height="2rem" />
                ) : hasFeedbackLoadError ? (
                  <span style={{ fontSize: '1.45rem', fontWeight: '800', color: 'var(--danger)', fontFamily: 'var(--font-display)' }}>
                    Retry Load
                  </span>
                ) : feedbackLoaded ? (
                  <span style={{ fontSize: '2.15rem', fontWeight: '800', color: 'var(--gold)', lineHeight: 1.1 }} className="font-mono-numbers">
                    {`${feedbackList.length}${feedbackPage.hasMore ? '+' : ''}`}
                  </span>
                ) : (
                  <span style={{ fontSize: '1.45rem', fontWeight: '800', color: 'var(--gold)', fontFamily: 'var(--font-display)', lineHeight: 1.2 }}>
                    View Feedback
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.8rem', color: hasFeedbackLoadError ? 'var(--danger)' : 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', width: '100%' }}>
                <span>
                  {hasFeedbackLoadError
                    ? 'Could not load feedback — click to retry'
                    : feedbackLoaded
                      ? `${bugCount} open bug ticket${bugCount === 1 ? '' : 's'} reported`
                      : 'Open Feedback & Reports inbox'}
                </span>
                <ArrowRight size={14} style={{ flexShrink: 0, opacity: 0.7 }} />
              </div>
            </button>
          </div>
        );
      })()}

      {/* Main Navigation Tabs */}
      <div ref={tabsSectionRef} className="segmented-tabs" style={{ marginBottom: '1.75rem', width: 'fit-content', maxWidth: '100%', overflowX: 'auto' }}>
        {mainTabs.map(tab => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`segmented-tab${isActive ? ' is-active' : ''}`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span style={{
                fontSize: '0.72rem',
                padding: '0.1rem 0.45rem',
                borderRadius: '12px',
                background: isActive ? 'rgba(255, 255, 255, 0.24)' : 'var(--surface)',
                color: isActive ? '#FFFFFF' : 'var(--text-tertiary)',
                fontWeight: '700',
                marginLeft: '0.1rem'
              }}>
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* ========================================================
          TAB 1: UNIFIED TOURNAMENTS MANAGER
         ======================================================== */}
      {activeTab === 'tournaments' && (
        <div>
          {/* Discipline Category Filters */}
          <div role="group" aria-label="Filter tournaments by format" style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.9rem', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All Formats', count: tournaments.length },
              { id: 'typing', label: 'Speed Typing', count: typingCount },
              { id: 'quiz', label: 'Live Quiz', count: quizCount },
              { id: 'map', label: 'Geography Map', count: mapCount },
              { id: 'crossword', label: 'Crossword', count: crosswordCount },
              { id: 'logic-puzzle', label: 'Logic Puzzles', count: puzzleCount },
              { id: 'strategy', label: 'Strategy Boards', count: strategyCount }
            ].map(disc => {
              const isSelected = disciplineFilter === disc.id;
              return (
                <button
                  key={disc.id}
                  type="button"
                  onClick={() => setDisciplineFilter(disc.id)}
                  aria-pressed={isSelected}
                  className={`admin-filter-pill${isSelected ? ' is-active' : ''}`}
                >
                  <span>{disc.label}</span>
                  <span style={{
                    fontSize: '0.74rem',
                    padding: '0.1rem 0.38rem',
                    borderRadius: '5px',
                    background: isSelected ? 'var(--primary-solid)' : 'var(--surface-2)',
                    color: isSelected ? '#ffffff' : 'var(--text-tertiary)',
                    fontWeight: '700'
                  }} className="font-mono-numbers">
                    {disc.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Status Filter Bar */}
          <div style={{ display: 'flex', gap: '0.85rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="search-input-wrap" style={{ flex: '1', minWidth: '240px', maxWidth: '420px' }}>
              <Search size={16} />
              <input 
                type="text"
                className="input-ui"
                aria-label="Search tournaments by name, code, host, or ID"
                placeholder="Search by name, code, host, or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingRight: searchQuery ? '2.25rem' : undefined }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear tournament search"
                  title="Clear search"
                  style={{
                    position: 'absolute',
                    right: '0.55rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    borderRadius: '6px',
                    color: 'var(--text-secondary)',
                    width: '24px',
                    height: '24px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Filter size={14} /> Status:
              </span>
              <div className="segmented-tabs" role="group" aria-label="Filter tournaments by status">
                {[
                  { id: 'all', label: 'All', count: tournaments.length },
                  { id: 'active', label: 'Live', count: liveCount },
                  { id: 'upcoming', label: 'Scheduled', count: upcomingCount },
                  { id: 'ended', label: 'Ended', count: endedCount }
                ].map(s => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={statusFilter === s.id}
                    onClick={() => setStatusFilter(s.id)}
                    className={`segmented-tab${statusFilter === s.id ? ' is-active' : ''}`}
                    style={{ minHeight: '34px', padding: '0.35rem 0.72rem', fontSize: '0.8rem' }}
                  >
                    <span>{s.label}</span>
                    <span style={{
                      fontSize: '0.7rem',
                      padding: '0.05rem 0.35rem',
                      borderRadius: '10px',
                      background: statusFilter === s.id ? 'rgba(255,255,255,0.24)' : 'var(--surface)',
                      color: statusFilter === s.id ? '#fff' : 'var(--text-tertiary)'
                    }} className="font-mono-numbers">
                      {s.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Active Results Summary & Quick Reset */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            <div>
              Showing <strong style={{ color: 'var(--text-primary)' }} className="font-mono-numbers">{filteredTournaments.length}</strong> of{' '}
              <strong style={{ color: 'var(--text-primary)' }} className="font-mono-numbers">{tournaments.length}</strong> loaded tournaments
              {(disciplineFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim()) && (
                <span style={{ color: 'var(--primary-text)', fontWeight: '600' }}> • Filters active</span>
              )}
            </div>
            {(disciplineFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setDisciplineFilter('all');
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                style={{
                  background: 'transparent',
                  border: '1px solid var(--border)',
                  borderRadius: '6px',
                  padding: '0.25rem 0.6rem',
                  fontSize: '0.76rem',
                  fontWeight: '600',
                  color: 'var(--primary-text)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem'
                }}
              >
                <X size={12} /> Clear Filters
              </button>
            )}
          </div>

          {/* Tournaments List Card */}
          <Card padding="0" style={{ overflow: 'hidden' }}>
            {/* Desktop & Tablet Structured Table View */}
            <div className="admin-desktop-table" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <div className="admin-table-wrap-inner">
                {/* Table Header */}
                <div className="admin-table-grid" style={{ 
                  padding: '0.8rem 1.25rem', 
                  background: 'var(--surface-2)', 
                  borderBottom: '1px solid var(--border)', 
                  fontWeight: '700', 
                  fontSize: '0.74rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  color: 'var(--text-tertiary)' 
                }}>
                  <div>Tournament</div>
                  <div>Access</div>
                  <div>Status</div>
                  <div>Schedule</div>
                  <div style={{ textAlign: 'right' }}>Actions</div>
                </div>

                {loading ? (
                  <div style={{ padding: '1.25rem' }}>
                    <SkeletonRows count={5} />
                  </div>
                ) : tournamentsError && tournaments.length === 0 ? (
                  <EmptyState
                    icon={<Calendar size={30} />}
                    title="Unable to load tournaments"
                    description={tournamentsError}
                    actions={(
                      <Button variant="secondary" size="sm" onClick={() => fetchTournaments()}>
                        <RotateCcw size={14} /> Retry
                      </Button>
                    )}
                  />
                ) : filteredTournaments.length === 0 ? (
                  <EmptyState
                    icon={<Calendar size={30} />}
                    title="No matching tournaments found"
                    description={
                      searchQuery || statusFilter !== 'all' || disciplineFilter !== 'all'
                        ? 'No competitions match your active search or filter criteria.'
                        : 'No tournaments have been created yet.'
                    }
                    actions={(searchQuery || statusFilter !== 'all' || disciplineFilter !== 'all') ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setDisciplineFilter('all');
                          setStatusFilter('all');
                          setSearchQuery('');
                        }}
                      >
                        <X size={14} /> Clear Filters
                      </Button>
                    ) : null}
                  />
                ) : (
                  <div>
                    {filteredTournaments.map((t, idx) => {
                      const status = getStatus(t.startTime, t.endTime);
                      const start = new Date(t.startTime);
                      const end = new Date(t.endTime);
                      const isRevealed = revealedCodes[t.id];
                      const isCopied = copiedId === t.id;
                      const gType = t.gameType || 'typing';
                      const isMenuOpen = actionMenuState?.id === t.id;

                      return (
                        <div 
                          key={t.id} 
                          className="admin-table-grid admin-table-row"
                          style={{ 
                            borderBottom: idx < filteredTournaments.length - 1 ? '1px solid var(--border)' : 'none',
                            fontSize: '0.88rem'
                          }}
                        >
                          {/* Column 1: Prominent Name + Format Badge + Host + ID */}
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: '750', fontSize: '0.96rem', color: 'var(--text-primary)', lineHeight: 1.3, marginBottom: '0.28rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={t.name}>
                              {t.name}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                              <span className={getBadgeClass(gType)}>
                                {getFormatLabel(gType, t)}
                              </span>
                              <span>Host: <strong style={{ color: 'var(--text-secondary)' }}>{t.creatorName || t.createdBy || 'Organizer'}</strong></span>
                              <span aria-hidden="true">•</span>
                              <span title={t.id}>ID: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>{t.id.slice(0, 8)}</code></span>
                            </div>
                          </div>

                          {/* Column 2: Access Type & PIN */}
                          <div>
                            {t.isPrivate ? (
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '7px', padding: '0.22rem 0.48rem', fontSize: '0.78rem' }}>
                                <Lock size={12} color="var(--primary-text)" aria-label="Private code room" />
                                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '700', letterSpacing: '0.04em', color: 'var(--text-primary)' }}>
                                  {isRevealed ? t.accessCode : '••••••'}
                                </span>
                                <button 
                                  type="button"
                                  onClick={() => toggleRevealCode(t.id)} 
                                  title={isRevealed ? "Hide access code" : "Reveal access code"}
                                  aria-label={isRevealed ? `Hide access code for ${t.name}` : `Reveal access code for ${t.name}`}
                                  style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center' }}
                                >
                                  {isRevealed ? <EyeOff size={12} /> : <Eye size={12} />}
                                </button>
                                <button 
                                  type="button"
                                  onClick={(e) => handleCopyCode(t.id, t.accessCode, e)} 
                                  title="Copy access code"
                                  aria-label={`Copy access code for ${t.name}`}
                                  style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', color: isCopied ? 'var(--success)' : 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center' }}
                                >
                                  {isCopied ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                                </button>
                              </div>
                            ) : (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.76rem', fontWeight: '600', color: 'var(--text-secondary)', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '7px', padding: '0.22rem 0.55rem' }}>
                                <Globe size={12} color="var(--text-tertiary)" /> Public
                              </span>
                            )}
                          </div>

                          {/* Column 3: Status (Icon + Label) */}
                          <div>
                            <span className={status.pillClass}>
                              {status.icon}
                              {status.label}
                            </span>
                          </div>

                          {/* Column 4: Schedule */}
                          <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', lineHeight: 1.35 }}>
                            <div className="font-mono-numbers" style={{ color: 'var(--text-primary)', fontWeight: '600' }}>
                              {start.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} • {start.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            <div className="font-mono-numbers" style={{ fontSize: '0.73rem', color: 'var(--text-tertiary)' }}>
                              Ends {end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} • {end.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>

                          {/* Column 5: Primary Actions + Three-Dot Overflow Menu */}
                          <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', justifyContent: 'flex-end' }}>
                            <Button 
                              variant="secondary" 
                              size="sm"
                              onClick={() => navigate(`/leaderboard/${t.id}`)} 
                              title="View leaderboard standings & manage retakes"
                            >
                              <Trophy size={13} /> Standings
                            </Button>
                            
                            <Button 
                              variant="secondary" 
                              size="sm"
                              onClick={() => navigate(`/admin/tournament/edit/${t.id}`)} 
                              title="Edit tournament details"
                            >
                              <Edit size={13} /> Edit
                            </Button>

                            <button
                              type="button"
                              className="admin-action-menu-trigger"
                              onClick={(e) => openActionMenu(e, t)}
                              title="More tournament actions"
                              aria-label={`More actions for ${t.name}`}
                              aria-haspopup="menu"
                              aria-expanded={isMenuOpen}
                              aria-controls={isMenuOpen ? 'admin-tournament-action-menu' : undefined}
                            >
                              <MoreVertical size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Tournaments Cards View */}
            <div className="admin-mobile-cards" style={{ padding: '0.75rem' }}>
              {loading ? (
                <div style={{ padding: '0.5rem 0' }}>
                  <SkeletonRows count={4} />
                </div>
              ) : tournamentsError && tournaments.length === 0 ? (
                <EmptyState
                  icon={<Calendar size={28} />}
                  title="Unable to load tournaments"
                  description={tournamentsError}
                  padding="2rem 1rem"
                  actions={(
                    <Button variant="secondary" size="sm" onClick={() => fetchTournaments()}>
                      <RotateCcw size={14} /> Retry
                    </Button>
                  )}
                />
              ) : filteredTournaments.length === 0 ? (
                <EmptyState
                  icon={<Calendar size={28} />}
                  title="No matching tournaments"
                  description={searchQuery || statusFilter !== 'all' || disciplineFilter !== 'all' ? 'Try adjusting filters or search query.' : 'No tournaments created.'}
                  padding="2rem 1rem"
                  actions={(searchQuery || statusFilter !== 'all' || disciplineFilter !== 'all') ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setDisciplineFilter('all');
                        setStatusFilter('all');
                        setSearchQuery('');
                      }}
                    >
                      <X size={14} /> Clear Filters
                    </Button>
                  ) : null}
                />
              ) : (
                filteredTournaments.map(t => {
                  const status = getStatus(t.startTime, t.endTime);
                  const start = new Date(t.startTime);
                  const end = new Date(t.endTime);
                  const isRevealed = revealedCodes[t.id];
                  const isCopied = copiedId === t.id;
                  const gType = t.gameType || 'typing';
                  const isMenuOpen = actionMenuState?.id === t.id;

                  return (
                    <div 
                      key={t.id}
                      style={{
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        borderRadius: '10px',
                        padding: '0.85rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.6rem'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: '750', fontSize: '0.96rem', color: 'var(--text-primary)', marginBottom: '0.25rem', lineHeight: 1.3 }}>
                            {t.name}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.74rem', color: 'var(--text-tertiary)' }}>
                            <span className={getBadgeClass(gType)}>
                              {getFormatLabel(gType, t)}
                            </span>
                            <span>Host: <strong style={{ color: 'var(--text-secondary)' }}>{t.creatorName || t.createdBy || 'Organizer'}</strong></span>
                            <span>•</span>
                            <code>{t.id.slice(0, 8)}</code>
                          </div>
                        </div>
                        <span className={status.pillClass}>
                          {status.icon}
                          {status.label}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', fontSize: '0.76rem', color: 'var(--text-secondary)', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', padding: '0.45rem 0' }}>
                        <div className="font-mono-numbers">
                          {start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} • {start.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })} — {end.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                        </div>
                        {t.isPrivate ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.15rem 0.4rem' }}>
                            <Lock size={10} color="var(--primary-text)" />
                            <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '700', fontSize: '0.74rem' }}>
                              {isRevealed ? t.accessCode : '••••••'}
                            </span>
                            <button 
                              type="button"
                              onClick={() => toggleRevealCode(t.id)} 
                              title={isRevealed ? "Hide access code" : "Reveal access code"}
                              aria-label={isRevealed ? `Hide access code for ${t.name}` : `Reveal access code for ${t.name}`}
                              style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', color: 'var(--text-tertiary)', display: 'inline-flex', alignItems: 'center' }}
                            >
                              {isRevealed ? <EyeOff size={11} /> : <Eye size={11} />}
                            </button>
                            <button 
                              type="button"
                              onClick={(e) => handleCopyCode(t.id, t.accessCode, e)} 
                              title="Copy access code"
                              aria-label={`Copy access code for ${t.name}`}
                              style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', color: isCopied ? 'var(--success)' : 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center' }}
                            >
                              {isCopied ? <Check size={11} color="var(--success)" /> : <Copy size={11} />}
                            </button>
                          </div>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>
                            <Globe size={11} /> Public
                          </span>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                        <Button 
                          variant="secondary" 
                          size="sm"
                          onClick={() => navigate(`/leaderboard/${t.id}`)} 
                          style={{ flex: 1 }}
                        >
                          <Trophy size={13} /> Standings
                        </Button>
                        <Button 
                          variant="secondary" 
                          size="sm"
                          onClick={() => navigate(`/admin/tournament/edit/${t.id}`)} 
                          style={{ flex: 1 }}
                        >
                          <Edit size={13} /> Edit
                        </Button>
                        <button
                          type="button"
                          className="admin-action-menu-trigger"
                          onClick={(e) => openActionMenu(e, t)}
                          title="More tournament actions"
                          aria-label={`More actions for ${t.name}`}
                          aria-haspopup="menu"
                          aria-expanded={isMenuOpen}
                          aria-controls={isMenuOpen ? 'admin-tournament-action-menu' : undefined}
                        >
                          <MoreVertical size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {tournamentsPage.hasMore && (
              <div style={{ padding: '1rem', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Showing <strong>{tournaments.length}</strong> loaded tournaments — more pages available.
                </span>
                <Button
                  variant="secondary"
                  onClick={() => fetchTournaments(true)}
                  disabled={loadingMoreTournaments}
                >
                  {loadingMoreTournaments ? 'Loading more tournaments...' : 'Load More Tournaments'}
                </Button>
              </div>
            )}
          </Card>

          {/* Anchored Three-Dot Secondary Action Menu */}
          {actionMenuState && (
            <div
              id="admin-tournament-action-menu"
              ref={actionMenuRef}
              data-admin-menu-root="true"
              role="menu"
              aria-label={`Actions for ${actionMenuState.tournament.name}`}
              className="admin-action-menu"
              style={{ top: `${actionMenuState.top}px`, right: `${actionMenuState.right}px` }}
            >
              {actionMenuState.tournament.typingMode === 'blind' && (
                <button
                  type="button"
                  role="menuitem"
                  className="admin-action-menuitem"
                  title="Preview or print official Blind Typing exam passage"
                  onClick={() => {
                    const target = actionMenuState.tournament;
                    setActionMenuState(null);
                    setPrintPassageTournament(target);
                  }}
                  onKeyDown={handleActionMenuKeyDown}
                >
                  <Printer size={14} />
                  <span>Print passage</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className="admin-action-menuitem"
                title="Copy direct contestant invite URL"
                onClick={(e) => {
                  handleCopyLink(actionMenuState.tournament.id, e);
                  setActionMenuState(null);
                }}
                onKeyDown={handleActionMenuKeyDown}
              >
                {copiedLinkId === actionMenuState.tournament.id ? <Check size={14} color="var(--success)" /> : <Link2 size={14} />}
                <span>{copiedLinkId === actionMenuState.tournament.id ? 'Link copied' : 'Copy link'}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="admin-action-menuitem is-warning"
                title="Reset leaderboard scores for this competition"
                onClick={() => {
                  const target = actionMenuState.tournament;
                  setActionMenuState(null);
                  handleResetLeaderboard(target.id, target.name);
                }}
                onKeyDown={handleActionMenuKeyDown}
              >
                <RotateCcw size={14} />
                <span>Restart</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="admin-action-menuitem is-danger"
                title="Permanently delete this tournament"
                onClick={() => {
                  const target = actionMenuState.tournament;
                  setActionMenuState(null);
                  handleDelete(target.id, target.name);
                }}
                onKeyDown={handleActionMenuKeyDown}
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================
          TAB 2: USER & ORGANIZER CONTROL
         ======================================================== */}
      {activeTab === 'users' && (() => {
        let filteredUsers = userList;
        if (userSearch.trim()) {
          const q = userSearch.toLowerCase();
          filteredUsers = filteredUsers.filter(u => 
            u.username.toLowerCase().includes(q) ||
            (u.displayName && u.displayName.toLowerCase().includes(q))
          );
        }
        if (userStatusFilter !== 'all') {
          filteredUsers = filteredUsers.filter(u => {
            if (userStatusFilter === 'active') {
              return u.status === 'active' || !u.status || (u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) <= new Date());
            }
            if (userStatusFilter === 'suspended') {
              return u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) > new Date();
            }
            if (userStatusFilter === 'banned') {
              return u.status === 'banned';
            }
            return true;
          });
        }

        const totalCount = userList.length;
        const activeCount = userList.filter(u => u.status === 'active' || !u.status || (u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) <= new Date())).length;
        const suspendedCount = userList.filter(u => u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) > new Date()).length;
        const bannedCount = userList.filter(u => u.status === 'banned').length;

        return (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h2 style={{ fontSize: '1.35rem', fontWeight: '800', fontFamily: 'var(--font-display)', margin: '0 0 0.25rem 0' }}>
                  User & Organizer Access Control
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: 0 }}>
                  Inspect registered organizers, enforce temporary contest cooldowns, or ban cheating accounts.
                </p>
              </div>

              <Button 
                variant="secondary" 
                onClick={fetchUsers} 
                disabled={userLoading}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem' }}
              >
                <RotateCcw size={14} /> Refresh Users
              </Button>
            </div>

            {/* Search & Status Filters */}
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              <div className="search-input-wrap" style={{ flex: '1', minWidth: '240px', maxWidth: '380px' }}>
                <Search size={16} />
                <input 
                  type="text"
                  className="input-ui"
                  placeholder="Search user by username or display name..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Filter size={14} /> Status:
                </span>
                {[
                  { id: 'all', label: `All (${totalCount})` },
                  { id: 'active', label: `Active (${activeCount})` },
                  { id: 'suspended', label: `Suspended (${suspendedCount})` },
                  { id: 'banned', label: `Banned (${bannedCount})` }
                ].map(s => (
                  <button
                    key={s.id}
                    onClick={() => setUserStatusFilter(s.id)}
                    style={{
                      padding: '0.35rem 0.75rem',
                      borderRadius: '6px',
                      border: userStatusFilter === s.id ? '1px solid var(--primary)' : '1px solid var(--border)',
                      background: userStatusFilter === s.id ? 'var(--primary)' : 'var(--surface-2)',
                      color: userStatusFilter === s.id ? '#FFFFFF' : 'var(--text-secondary)',
                      fontSize: '0.8rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Users Table */}
            <Card padding="0" style={{ overflow: 'hidden' }}>
              {/* Desktop Users Table */}
              <div className="admin-desktop-users" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                <div style={{ minWidth: '740px' }}>
                  <div style={{ 
                    padding: '0.85rem 1.25rem', 
                    background: 'var(--surface-2)', 
                    borderBottom: '1px solid var(--border)',
                    display: 'grid', 
                    gridTemplateColumns: 'minmax(220px, 2.5fr) minmax(110px, 1fr) minmax(140px, 1.4fr) minmax(220px, 2fr)',
                    fontSize: '0.78rem', 
                    fontWeight: '700', 
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: 'var(--text-tertiary)' 
                  }}>
                    <div>User Account</div>
                    <div>Role</div>
                    <div>Account Status</div>
                    <div style={{ textAlign: 'right' }}>Actions</div>
                  </div>

                  {userLoading ? (
                    <div style={{ padding: '1.25rem' }}>
                      <SkeletonRows count={5} />
                    </div>
                  ) : usersError && !usersLoaded ? (
                    <EmptyState
                      icon={<Users size={30} />}
                      title="Unable to load accounts"
                      description={usersError}
                      actions={(
                        <Button variant="secondary" size="sm" onClick={() => fetchUsers()}>
                          <RotateCcw size={14} /> Retry
                        </Button>
                      )}
                    />
                  ) : filteredUsers.length === 0 ? (
                    <EmptyState
                      icon={<Users size={30} />}
                      title="No matching users found"
                      description={userSearch || userStatusFilter !== 'all' ? 'Try adjusting your search query or filter.' : 'No registered users found.'}
                    />
                  ) : (
                    <div>
                      {filteredUsers.map((u, idx) => {
                        const isAdminUser = u.username.toLowerCase() === 'admin' || u.role === 'admin';
                        const isSuspendedNow = u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) > new Date();
                        const isBannedNow = u.status === 'banned';

                        let remainingHours = 0;
                        if (isSuspendedNow) {
                          remainingHours = Math.max(1, Math.ceil((new Date(u.suspendedUntil) - Date.now()) / (3600 * 1000)));
                        }

                        return (
                          <div
                            key={u.username}
                            style={{
                              padding: '1rem 1.25rem',
                              borderBottom: idx < filteredUsers.length - 1 ? '1px solid var(--border)' : 'none',
                              display: 'grid',
                              gridTemplateColumns: 'minmax(220px, 2.5fr) minmax(110px, 1fr) minmax(140px, 1.4fr) minmax(220px, 2fr)',
                              alignItems: 'center',
                              gap: '0.75rem',
                              fontSize: '0.9rem',
                              transition: 'background-color 0.15s ease'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--surface-hover)'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                          >
                            <div>
                              <div style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                {u.displayName || u.username}
                                {isAdminUser && (
                                  <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.4rem', background: 'var(--primary)', color: 'white', borderRadius: '4px', fontWeight: 'bold' }}>
                                    ADMIN
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                                @{u.username} {u.createdAt ? `• Joined ${new Date(u.createdAt).toLocaleDateString()}` : ''}
                              </div>
                              {(u.banReason && (isBannedNow || isSuspendedNow)) && (
                                <div style={{ fontSize: '0.75rem', color: isBannedNow ? 'var(--danger)' : 'var(--warning)', marginTop: '0.25rem', fontStyle: 'italic' }}>
                                  Note: "{u.banReason}"
                                </div>
                              )}
                            </div>

                            <div>
                              <span style={{ 
                                fontSize: '0.75rem', 
                                padding: '0.2rem 0.55rem', 
                                borderRadius: '6px', 
                                fontWeight: '700',
                                background: isAdminUser ? 'rgba(99, 102, 241, 0.15)' : 'var(--surface-2)',
                                color: isAdminUser ? 'var(--primary-text)' : 'var(--text-secondary)',
                                border: '1px solid var(--border)'
                              }}>
                                {isAdminUser ? 'ADMIN' : (u.role === 'organizer' ? 'ORGANIZER' : 'MEMBER')}
                              </span>
                            </div>

                            <div>
                              {isBannedNow ? (
                                <span style={{ 
                                  fontSize: '0.75rem', 
                                  padding: '0.25rem 0.6rem', 
                                  borderRadius: '6px', 
                                  fontWeight: '700',
                                  background: 'rgba(244, 63, 94, 0.15)',
                                  color: 'var(--danger)',
                                  border: '1px solid rgba(244, 63, 94, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem'
                                }}>
                                  <Ban size={12} /> BANNED
                                </span>
                              ) : isSuspendedNow ? (
                                <div>
                                  <span style={{ 
                                    fontSize: '0.75rem', 
                                    padding: '0.25rem 0.6rem', 
                                    borderRadius: '6px', 
                                    fontWeight: '700',
                                    background: 'rgba(245, 158, 11, 0.15)',
                                    color: 'var(--warning)',
                                    border: '1px solid rgba(245, 158, 11, 0.3)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.35rem'
                                  }}>
                                    <Clock size={12} /> SUSPENDED
                                  </span>
                                  <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                                    {remainingHours}h remaining
                                  </div>
                                </div>
                              ) : (
                                <span style={{ 
                                  fontSize: '0.75rem', 
                                  padding: '0.25rem 0.6rem', 
                                  borderRadius: '6px', 
                                  fontWeight: '700',
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: 'var(--success)',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.35rem'
                                }}>
                                  <Check size={12} /> ACTIVE
                                </span>
                              )}
                            </div>

                            <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                              {isAdminUser ? (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                                  <Shield size={14} color="var(--primary-text)" /> Protected
                                </div>
                              ) : (
                                <>
                                  {isSuspendedNow && (
                                    <button
                                      type="button"
                                      onClick={() => handleReactivateUser(u.username)}
                                      title="Lift suspension immediately"
                                      style={{
                                        padding: '0.35rem 0.65rem',
                                        background: 'rgba(16, 185, 129, 0.12)',
                                        border: '1px solid rgba(16, 185, 129, 0.3)',
                                        borderRadius: '6px',
                                        color: 'var(--success)',
                                        cursor: 'pointer',
                                        fontSize: '0.8rem',
                                        fontWeight: '600',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem'
                                      }}
                                    >
                                      <UserCheck size={13} /> Reactivate
                                    </button>
                                  )}

                                  {isBannedNow && (
                                    <button
                                      type="button"
                                      onClick={() => handleReactivateUser(u.username)}
                                      title="Unban account"
                                      style={{
                                        padding: '0.35rem 0.65rem',
                                        background: 'rgba(16, 185, 129, 0.12)',
                                        border: '1px solid rgba(16, 185, 129, 0.3)',
                                        borderRadius: '6px',
                                        color: 'var(--success)',
                                        cursor: 'pointer',
                                        fontSize: '0.8rem',
                                        fontWeight: '600',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '0.3rem'
                                      }}
                                    >
                                      <UserCheck size={13} /> Unban
                                    </button>
                                  )}

                                  {!isSuspendedNow && !isBannedNow && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenSuspendModal(u)}
                                        title="Apply cooldown suspension"
                                        style={{
                                          padding: '0.35rem 0.65rem',
                                          background: 'rgba(245, 158, 11, 0.12)',
                                          border: '1px solid rgba(245, 158, 11, 0.3)',
                                          borderRadius: '6px',
                                          color: 'var(--warning)',
                                          cursor: 'pointer',
                                          fontSize: '0.8rem',
                                          fontWeight: '600',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '0.3rem'
                                        }}
                                      >
                                        <Clock size={13} /> Suspend
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenBanModal(u)}
                                        title="Permanently ban user"
                                        style={{
                                          padding: '0.35rem 0.65rem',
                                          background: 'rgba(244, 63, 94, 0.12)',
                                          border: '1px solid rgba(244, 63, 94, 0.3)',
                                          borderRadius: '6px',
                                          color: 'var(--danger)',
                                          cursor: 'pointer',
                                          fontSize: '0.8rem',
                                          fontWeight: '600',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '0.3rem'
                                        }}
                                      >
                                        <Ban size={13} /> Ban
                                      </button>
                                    </>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUser(u.username)}
                                    title="Permanently delete user account"
                                    style={{
                                      padding: '0.35rem 0.5rem',
                                      background: 'transparent',
                                      border: '1px solid var(--border)',
                                      borderRadius: '6px',
                                      color: 'var(--danger)',
                                      cursor: 'pointer',
                                      display: 'inline-flex',
                                      alignItems: 'center'
                                    }}
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Users Cards View */}
              <div className="admin-mobile-users" style={{ padding: '0.75rem' }}>
                {userLoading ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    Loading registered users...
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    <Users size={32} style={{ color: 'var(--text-tertiary)', margin: '0 auto 0.5rem', opacity: 0.6 }} />
                    <p style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                      No matching users
                    </p>
                    <p style={{ fontSize: '0.8rem', margin: 0, color: 'var(--text-secondary)' }}>
                      {userSearch || userStatusFilter !== 'all' ? 'Try adjusting your search query or filter.' : 'No registered users found.'}
                    </p>
                  </div>
                ) : (
                  filteredUsers.map(u => {
                    const isAdminUser = u.username.toLowerCase() === 'admin' || u.role === 'admin';
                    const isSuspendedNow = u.status === 'suspended' && u.suspendedUntil && new Date(u.suspendedUntil) > new Date();
                    const isBannedNow = u.status === 'banned';

                    let remainingHours = 0;
                    if (isSuspendedNow) {
                      remainingHours = Math.max(1, Math.ceil((new Date(u.suspendedUntil) - Date.now()) / (3600 * 1000)));
                    }

                    return (
                      <div
                        key={u.username}
                        style={{
                          background: 'var(--surface-2)',
                          border: '1px solid var(--border)',
                          borderRadius: '10px',
                          padding: '0.85rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.65rem'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                          <div>
                            <div style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              {u.displayName || u.username}
                              {isAdminUser && (
                                <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: 'var(--primary)', color: 'white', borderRadius: '4px', fontWeight: 'bold' }}>
                                  ADMIN
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                              @{u.username} {u.createdAt ? `• Joined ${new Date(u.createdAt).toLocaleDateString()}` : ''}
                            </div>
                          </div>
                          <div>
                            {isBannedNow ? (
                              <span style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem', borderRadius: '6px', fontWeight: '700', background: 'rgba(244, 63, 94, 0.15)', color: 'var(--danger)', border: '1px solid rgba(244, 63, 94, 0.3)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Ban size={11} /> BANNED
                              </span>
                            ) : isSuspendedNow ? (
                              <span style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem', borderRadius: '6px', fontWeight: '700', background: 'rgba(245, 158, 11, 0.15)', color: 'var(--warning)', border: '1px solid rgba(245, 158, 11, 0.3)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Clock size={11} /> {remainingHours}h LEFT
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem', borderRadius: '6px', fontWeight: '700', background: 'rgba(16, 185, 129, 0.15)', color: 'var(--success)', border: '1px solid rgba(16, 185, 129, 0.3)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                <Check size={11} /> ACTIVE
                              </span>
                            )}
                          </div>
                        </div>

                        {(u.banReason && (isBannedNow || isSuspendedNow)) && (
                          <div style={{ fontSize: '0.75rem', color: isBannedNow ? 'var(--danger)' : 'var(--warning)', fontStyle: 'italic', background: 'var(--surface)', padding: '0.35rem 0.6rem', borderRadius: '6px', border: '1px solid var(--border)' }}>
                            Note: "{u.banReason}"
                          </div>
                        )}

                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: '0.5rem' }}>
                          {isAdminUser ? (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
                              <Shield size={13} color="var(--primary-text)" /> Protected
                            </div>
                          ) : (
                            <>
                              {isSuspendedNow && (
                                <button
                                  type="button"
                                  onClick={() => handleReactivateUser(u.username)}
                                  style={{ padding: '0.35rem 0.65rem', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '6px', color: 'var(--success)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                                >
                                  <UserCheck size={12} /> Reactivate
                                </button>
                              )}

                              {isBannedNow && (
                                <button
                                  type="button"
                                  onClick={() => handleReactivateUser(u.username)}
                                  style={{ padding: '0.35rem 0.65rem', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '6px', color: 'var(--success)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                                >
                                  <UserCheck size={12} /> Unban
                                </button>
                              )}

                              {!isSuspendedNow && !isBannedNow && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSuspendModal(u)}
                                    style={{ padding: '0.35rem 0.65rem', background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '6px', color: 'var(--warning)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                                  >
                                    <Clock size={12} /> Suspend
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenBanModal(u)}
                                    style={{ padding: '0.35rem 0.65rem', background: 'rgba(244, 63, 94, 0.12)', border: '1px solid rgba(244, 63, 94, 0.3)', borderRadius: '6px', color: 'var(--danger)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                                  >
                                    <Ban size={12} /> Ban
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u.username)}
                                title="Permanently delete user account"
                                style={{ padding: '0.35rem 0.5rem', background: 'transparent', border: '1px solid var(--border)', borderRadius: '6px', color: 'var(--danger)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              {usersPage.hasMore && (
                <div style={{ padding: '1rem', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'center' }}>
                  <Button
                    variant="secondary"
                    onClick={() => fetchUsers(true)}
                    disabled={loadingMoreUsers}
                  >
                    {loadingMoreUsers ? 'Loading more users...' : 'Load More Users'}
                  </Button>
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* ========================================================
          TAB 3: FEEDBACK & COMMUNITY REPORTS
         ======================================================== */}
      {activeTab === 'feedback' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: '800', fontFamily: 'var(--font-display)', margin: '0 0 0.25rem 0' }}>
                Feedback & Community Reports
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: 0 }}>
                Review bug tickets, platform suggestions, and community ratings submitted by contestants and hosts.
              </p>
            </div>

            <Button
              variant="secondary"
              onClick={fetchFeedback}
              disabled={feedbackLoading}
              style={{ fontSize: '0.85rem', padding: '0.4rem 0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <RotateCcw size={14} /> Refresh
            </Button>
          </div>

          {/* Search & Filter Bar */}
          <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="search-input-wrap" style={{ flex: '1', minWidth: '240px', maxWidth: '380px' }}>
              <Search size={16} />
              <input 
                type="text"
                className="input-ui"
                placeholder="Search feedback message, user, or category..."
                value={feedbackSearch}
                onChange={(e) => setFeedbackSearch(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Filter size={14} /> Type:
              </span>
              {[
                { id: 'all', label: `All (${feedbackList.length})` },
                { id: 'bug', label: `Bugs (${feedbackList.filter(f => f.type === 'bug').length})` },
                { id: 'suggestion', label: `Suggestions (${feedbackList.filter(f => f.type === 'suggestion').length})` },
                { id: 'review', label: `Reviews (${feedbackList.filter(f => f.type === 'review').length})` }
              ].map(f => (
                <button
                  key={f.id}
                  onClick={() => setFeedbackTypeFilter(f.id)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '6px',
                    border: feedbackTypeFilter === f.id ? '1px solid var(--primary)' : '1px solid var(--border)',
                    background: feedbackTypeFilter === f.id ? 'var(--primary)' : 'var(--surface-2)',
                    color: feedbackTypeFilter === f.id ? '#FFFFFF' : 'var(--text-secondary)',
                    fontSize: '0.8rem',
                    fontWeight: '600',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Feedback Items Grid */}
          {feedbackLoading ? (
            <Card padding="1.25rem">
              <SkeletonRows count={4} />
            </Card>
          ) : feedbackError && !feedbackLoaded ? (
            <Card padding="0">
              <EmptyState
                icon={<MessageSquare size={30} />}
                title="Unable to load community feedback"
                description={feedbackError}
                actions={(
                  <Button variant="secondary" size="sm" onClick={() => fetchFeedback()}>
                    <RotateCcw size={14} /> Retry
                  </Button>
                )}
              />
            </Card>
          ) : (() => {
            const filteredFeedback = feedbackList.filter(fb => {
              if (feedbackTypeFilter !== 'all' && fb.type !== feedbackTypeFilter) {
                return false;
              }
              if (feedbackSearch.trim()) {
                const q = feedbackSearch.toLowerCase();
                const matchTitle = (fb.title || '').toLowerCase().includes(q);
                const matchMessage = (fb.message || '').toLowerCase().includes(q);
                const matchUser = (fb.displayName || '').toLowerCase().includes(q);
                const matchCat = (fb.category || '').toLowerCase().includes(q);
                return matchTitle || matchMessage || matchUser || matchCat;
              }
              return true;
            });

            if (filteredFeedback.length === 0) {
              return (
                <Card padding="0">
                  <EmptyState
                    icon={<MessageSquare size={30} />}
                    title="No feedback items found"
                    description={feedbackSearch || feedbackTypeFilter !== 'all' ? 'Try adjusting your search terms or filter.' : 'No community feedback submitted yet.'}
                  />
                </Card>
              );
            }

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {filteredFeedback.map(fb => (
                  <Card key={fb.id} padding="1.25rem" style={{ border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        {/* Type Badge */}
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          fontSize: '0.75rem',
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '6px',
                          background: fb.type === 'bug' ? 'rgba(244, 63, 94, 0.15)' : fb.type === 'suggestion' ? 'rgba(139, 92, 246, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                          color: fb.type === 'bug' ? 'var(--danger)' : fb.type === 'suggestion' ? 'var(--disc-quiz)' : 'var(--gold)',
                          border: `1px solid ${fb.type === 'bug' ? 'rgba(244, 63, 94, 0.3)' : fb.type === 'suggestion' ? 'rgba(139, 92, 246, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`
                        }}>
                          {fb.type === 'bug' && <Bug size={12} />}
                          {fb.type === 'suggestion' && <Lightbulb size={12} />}
                          {fb.type === 'review' && <Star size={12} />}
                          {fb.type}
                        </span>

                        {fb.category && (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '6px', padding: '0.2rem 0.55rem' }}>
                            {fb.category}
                          </span>
                        )}
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: '700',
                          textTransform: 'uppercase',
                          padding: '0.2rem 0.55rem',
                          borderRadius: '6px',
                          background: fb.status === 'resolved'
                            ? 'rgba(16, 185, 129, 0.14)'
                            : fb.status === 'closed'
                              ? 'var(--surface-2)'
                              : 'rgba(245, 158, 11, 0.14)',
                          color: fb.status === 'resolved'
                            ? 'var(--success)'
                            : fb.status === 'closed'
                              ? 'var(--text-tertiary)'
                              : 'var(--gold)',
                          border: '1px solid var(--border)'
                        }}>
                          {fb.status || 'new'}
                        </span>

                        {fb.type === 'review' && fb.rating && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                            {[1, 2, 3, 4, 5].map(star => (
                              <Star 
                                key={star} 
                                size={14} 
                                fill={star <= fb.rating ? 'var(--gold)' : 'transparent'} 
                                color={star <= fb.rating ? 'var(--gold)' : 'var(--text-tertiary)'} 
                              />
                            ))}
                            <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--gold)', marginLeft: '0.35rem' }}>
                              {fb.rating}/5
                            </span>
                          </div>
                        )}
                      </div>

                      <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                        {fb.createdAt ? new Date(fb.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown date'}
                      </div>
                    </div>

                    {fb.title && (
                      <h3 style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)', margin: '0 0 0.5rem 0' }}>
                        {fb.title}
                      </h3>
                    )}

                    <p style={{ color: 'var(--text-primary)', fontSize: '0.925rem', lineHeight: '1.5', margin: '0 0 0.85rem 0', whiteSpace: 'pre-wrap' }}>
                      {fb.message}
                    </p>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', paddingTop: '0.65rem', borderTop: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                      <div>
                        Submitted by: <strong style={{ color: 'var(--text-secondary)' }}>{fb.displayName || 'Anonymous'}</strong>
                        {fb.submittedBy && fb.submittedBy !== 'anonymous' && (
                          <span style={{ opacity: 0.7, marginLeft: '0.35rem' }}>({fb.submittedBy})</span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {fb.deviceInfo && (
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={fb.deviceInfo}>
                            {fb.deviceInfo}
                          </div>
                        )}
                        {fb.status !== 'resolved' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => handleUpdateFeedbackStatus(fb.id, 'resolved')}
                            style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem' }}
                          >
                            Resolve
                          </Button>
                        )}
                        {fb.status !== 'closed' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => handleUpdateFeedbackStatus(fb.id, 'closed')}
                            style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem' }}
                          >
                            Close
                          </Button>
                        )}
                        {(fb.status === 'resolved' || fb.status === 'closed') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => handleUpdateFeedbackStatus(fb.id, 'new')}
                            style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem' }}
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
                {feedbackPage.hasMore && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '0.5rem' }}>
                    <Button
                      variant="secondary"
                      onClick={() => fetchFeedback(true)}
                      disabled={loadingMoreFeedback}
                    >
                      {loadingMoreFeedback ? 'Loading more feedback...' : 'Load More Feedback'}
                    </Button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ========================================================
          TAB 4: PRACTICE ARENAS HUB
         ======================================================== */}
      {activeTab === 'practice' && (
        <div>
          <div style={{ marginBottom: '1.25rem' }}>
            <h2 style={{ fontSize: '1.35rem', fontWeight: '800', fontFamily: 'var(--font-display)', margin: '0 0 0.25rem 0' }}>
              Permanent Practice Leaderboards
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: 0 }}>
              Inspect global scores and leaderboards for unseeded training arenas across all 6 disciplines.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
            {practiceModes.map(m => (
              <Card key={m.id} hoverEffect={true} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '1.25rem' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <span className={getBadgeClass(m.format)}>
                      {m.format.toUpperCase()}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1.05rem', marginBottom: '0.35rem', color: 'var(--text-primary)', fontWeight: '700' }}>
                    {m.name}
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: '1.4', margin: 0 }}>
                    {m.desc}
                  </p>
                </div>
                
                <Button 
                  variant="secondary"
                  onClick={() => navigate(`/leaderboard/${m.id}`)} 
                  style={{ width: '100%', marginTop: '1.25rem', fontWeight: '700', fontSize: '0.85rem', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                >
                  <Users size={14} /> View Leaderboard
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Suspend / Ban Modal Dialog */}
      {userActionModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.75)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem'
        }}>
          <Card style={{ maxWidth: '460px', width: '100%', padding: '2rem' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
              <div style={{ 
                width: '52px', height: '52px', borderRadius: '50%', 
                background: userActionModal.type === 'ban' ? 'rgba(244, 63, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)', 
                border: `1px solid ${userActionModal.type === 'ban' ? 'var(--danger)' : 'var(--warning)'}`, 
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 0.75rem',
                color: userActionModal.type === 'ban' ? 'var(--danger)' : 'var(--warning)'
              }}>
                {userActionModal.type === 'ban' ? <Ban size={26} /> : <Clock size={26} />}
              </div>
              <h3 style={{ fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                {userActionModal.type === 'ban' ? 'Permanently Ban User' : 'Suspend Account'}
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: 0 }}>
                Applying action to: <strong style={{ color: 'var(--text-primary)' }}>@{userActionModal.user.username}</strong> ({userActionModal.user.displayName || userActionModal.user.username})
              </p>
            </div>

            <form onSubmit={handleSubmitUserAction} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {userActionModal.type === 'suspend' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                    Suspension Duration
                  </label>
                  <select
                    value={suspendDurationHours}
                    onChange={(e) => setSuspendDurationHours(e.target.value)}
                    style={{
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      color: 'var(--text-primary)',
                      fontSize: '0.9rem',
                      outline: 'none',
                      fontFamily: 'inherit'
                    }}
                  >
                    <option value="1">1 Hour (Cooling off)</option>
                    <option value="6">6 Hours (Match day lockout)</option>
                    <option value="24">24 Hours (1 Day)</option>
                    <option value="72">72 Hours (3 Days)</option>
                    <option value="168">7 Days (1 Week)</option>
                    <option value="720">30 Days (1 Month)</option>
                    <option value="custom">Custom duration in hours...</option>
                  </select>

                  {suspendDurationHours === 'custom' && (
                    <Input
                      type="number"
                      placeholder="Enter hours (e.g. 12 or 48)..."
                      value={customHours}
                      onChange={(e) => setCustomHours(e.target.value)}
                      min="1"
                      required
                      style={{ marginTop: '0.35rem' }}
                    />
                  )}
                </div>
              )}

              {userActionModal.type === 'ban' && (
                <div style={{ padding: '0.85rem', background: 'rgba(244, 63, 94, 0.1)', border: '1px solid rgba(244, 63, 94, 0.3)', borderRadius: '8px', color: 'var(--danger)', fontSize: '0.825rem', lineHeight: '1.5' }}>
                  ⚠️ <strong>Permanent Action:</strong> The user will be immediately rejected from logging in or hosting tournaments until an admin explicitly unbans them.
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                  Reason (Optional)
                </label>
                <Input
                  placeholder={userActionModal.type === 'ban' ? 'e.g. Repeated cheating or anti-cheat violation' : 'e.g. Match misconduct or suspicious speed'}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.5rem' }}>
                <Button 
                  type="submit" 
                  disabled={actionLoading}
                  variant={userActionModal.type === 'ban' ? 'danger' : 'primary'}
                  style={{ flex: 1, padding: '0.75rem', fontWeight: '700' }}
                >
                  {actionLoading ? 'Processing...' : (userActionModal.type === 'ban' ? 'Ban Permanently' : 'Apply Suspension')}
                </Button>
                <Button 
                  type="button" 
                  variant="secondary" 
                  onClick={() => setUserActionModal(null)} 
                  disabled={actionLoading}
                  style={{ padding: '0.75rem 1rem' }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Themed In-Built Confirmation Dialog (Replaces Browser Dialog Boxes) */}
      {genericConfirm && (
        <ConfirmModal
          isOpen={!!genericConfirm}
          onClose={() => setGenericConfirm(null)}
          onConfirm={genericConfirm.onConfirm}
          title={genericConfirm.title}
          message={genericConfirm.message}
          confirmText={genericConfirm.confirmText}
          cancelText={genericConfirm.cancelText}
          variant={genericConfirm.variant}
          icon={genericConfirm.icon}
        />
      )}

      {printPassageTournament && (
        <BlindPassagePrintModal
          isOpen={true}
          onClose={() => setPrintPassageTournament(null)}
          tournamentName={printPassageTournament.name}
          language={printPassageTournament.type || 'English'}
          timeLimit={printPassageTournament.timeLimit || 0}
          passage={printPassageTournament.blindPassage || ''}
        />
      )}
    </div>
  );
};

export default AdminDashboard;
