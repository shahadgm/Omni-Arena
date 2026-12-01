import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { dbService, authService } from '../services/db';
import { Clock, ArrowLeft, Trophy, UserPlus, LogIn, Award } from 'lucide-react';

const PRACTICE_TITLE_MAP = {
  'practice-english': 'English Typing Solo Practice',
  'practice-arabic': 'Arabic Typing Solo Practice',
  'practice-urdu': 'Nastaliq Urdu Typing Solo Practice',
  'practice-quiz-gk': 'General Knowledge Quiz Practice',
  'practice-nonogram-5x5': 'Nonogram (5x5) Practice',
  'practice-shikaku-5x5': 'Shikaku (5x5) Practice',
  'practice-shikaku-7x7': 'Shikaku (7x7) Practice',
  'practice-sudoku-easy': 'Sudoku (Easy) Practice',
  'practice-sudoku-medium': 'Sudoku (Medium) Practice',
  'practice-crossword': 'Crossword Puzzle Practice',
  'practice-map': 'Map Trainer Practice'
};

const StudentHistory = () => {
  const isGuest = authService.isGuest();
  const [history, setHistory] = useState([]);
  const [tournamentsMap, setTournamentsMap] = useState({});
  const [loading, setLoading] = useState(!isGuest);
  const navigate = useNavigate();
  const studentId = localStorage.getItem('studentId');
  const currentUser = authService.getCurrentUser();
  const displayName = currentUser?.displayName || 'Contestant';

  useEffect(() => {
    if (!studentId) {
      navigate('/');
      return;
    }

    if (isGuest) {
      return;
    }

    const fetchHistory = async () => {
      try {
        const [data, tournaments] = await Promise.all([
          dbService.getStudentHistory(studentId),
          dbService.getTournaments()
        ]);
        const map = {};
        tournaments.forEach(t => {
          map[t.id] = {
            name: t.name,
            gameType: t.gameType || 'typing'
          };
        });
        setTournamentsMap(map);
        setHistory(data);
      } catch (err) {
        console.error("Error fetching history:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
  }, [navigate, studentId, isGuest]);

  const getFormatLabel = (entry) => {
    const tInfo = tournamentsMap[entry.competitionId];
    if (tInfo?.gameType) {
      const type = tInfo.gameType;
      if (type === 'typing') return 'Typing';
      if (type === 'quiz') return 'Quiz';
      if (type === 'logic-puzzle' || type === 'nonogram' || type === 'shikaku' || type === 'sudoku') return 'Logic Puzzle';
      if (type === 'crossword') return 'Crossword';
      if (type === 'map') return 'Map Spotting';
      return type;
    }
    if (entry.competitionId?.startsWith('practice-')) {
      if (entry.competitionId.includes('quiz')) return 'Quiz';
      if (entry.competitionId.includes('crossword')) return 'Crossword';
      if (entry.competitionId.includes('map')) return 'Map Spotting';
      if (entry.competitionId.includes('nonogram') || entry.competitionId.includes('shikaku') || entry.competitionId.includes('sudoku')) return 'Logic Puzzle';
      return 'Typing Practice';
    }
    if (entry.wpm !== undefined) return 'Typing';
    if (entry.puzzlesSolved !== undefined) return 'Logic Puzzle';
    if (entry.wordsFound !== undefined) return 'Crossword';
    return 'Competition';
  };

  const getTournamentTitle = (entry) => {
    const tInfo = tournamentsMap[entry.competitionId];
    if (tInfo?.name) return tInfo.name;
    if (entry.competitionId?.startsWith('practice-')) {
      const baseId = entry.competitionId.replace(/-[0-9]+m$/, '').replace(/-free$/, '');
      const baseName = PRACTICE_TITLE_MAP[baseId] || `${baseId.replace('practice-', '').replace(/-/g, ' ')} Practice`;
      const drillLabel = entry.drillMinutes ? ` (${entry.drillMinutes}m)` : '';
      return `${baseName}${drillLabel}`;
    }
    return `Match #${entry.competitionId.slice(0, 8)}`;
  };

  const getScoreDisplay = (entry) => {
    if (entry.abandoned) return { main: '0', sub: 'Voided', isDanger: true };
    if (entry.displayScore !== undefined) return { main: `${entry.displayScore}`, sub: 'pts' };
    if (entry.wpm !== undefined) {
      return { main: `${Math.round(entry.wpm)}`, sub: 'Net WPM' };
    }
    return { main: `${entry.score ?? 0}`, sub: 'pts' };
  };

  if (isGuest) {
    return (
      <div className="container" style={{ maxWidth: '640px', margin: '2rem auto', padding: '1rem' }}>
        <Link
          to="/dashboard"
          style={{
            color: 'var(--text-secondary)',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '1.5rem',
            fontSize: '0.9rem',
            fontWeight: '600'
          }}
        >
          <ArrowLeft size={16} /> Back to Tournaments
        </Link>

        <Card padding="2.5rem 1.75rem" style={{ textAlign: 'center', border: '1px solid var(--border)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
            <Clock size={32} style={{ color: 'var(--primary-text)' }} />
          </div>
          <h1 style={{ fontSize: '1.55rem', fontWeight: '800', margin: 0, color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
            History Is Saved for Registered Accounts
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: '1.6', maxWidth: '480px', margin: '0 auto' }}>
            You are currently competing as guest contestant <strong>{displayName}</strong>. Tournament scores post to live leaderboards, while personal match history and WPM logs require a free account.
          </p>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button
              onClick={() => { authService.logout(); navigate('/?tab=account&mode=register'); }}
            >
              <UserPlus size={16} /> Create Free Account
            </Button>
            <Button
              variant="secondary"
              onClick={() => { authService.logout(); navigate('/?tab=account&mode=login'); }}
            >
              <LogIn size={16} /> Log In
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate('/dashboard')}
            >
              Browse Tournaments
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: '960px', margin: '0 auto', padding: '1rem 1rem 3rem' }}>
      <div style={{ marginBottom: '2rem' }}>
        <Link
          to="/dashboard"
          style={{
            color: 'var(--text-secondary)',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '1rem',
            fontSize: '0.9rem',
            fontWeight: '500'
          }}
        >
          <ArrowLeft size={16} /> Back to Dashboard
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.9rem', display: 'flex', alignItems: 'center', gap: '0.65rem', margin: 0, fontWeight: '700', fontFamily: 'var(--font-display)' }}>
              <Clock style={{ color: 'var(--primary-text)' }} size={28} /> Competition History
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.35rem', marginBottom: 0 }}>
              Performance summary across your tournament matches and practice drills.
            </p>
          </div>
          {history.length > 0 && (
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem 1rem',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              borderRadius: '9999px',
              fontSize: '0.85rem',
              color: 'var(--text-secondary)'
            }}>
              <Trophy size={16} style={{ color: 'var(--gold)' }} />
              <span><strong>{history.length}</strong> total matches</span>
            </div>
          )}
        </div>
      </div>

      {loading ? (
        <Card style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          Loading match history...
        </Card>
      ) : history.length === 0 ? (
        <Card style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
          <div style={{ maxWidth: '420px', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-secondary)'
            }}>
              <Clock size={28} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: '600', marginBottom: '0.35rem' }}>No match records yet</h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.5', margin: 0 }}>
                Jump into an active tournament or train in the Solo Practice Hub. Your scores will appear here automatically.
              </p>
            </div>
            <Button variant="primary" onClick={() => navigate('/dashboard')} style={{ marginTop: '0.5rem' }}>
              Browse Tournaments
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* Desktop Table View */}
          <Card padding="0" className="history-desktop-table" style={{ overflow: 'hidden' }}>
            <div style={{ width: '100%', overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '640px' }}>
                <thead>
                  <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <th style={{ padding: '0.875rem 1.25rem', fontWeight: '600' }}>Competition / Match</th>
                    <th style={{ padding: '0.875rem 1rem', fontWeight: '600' }}>Format</th>
                    <th style={{ padding: '0.875rem 1rem', fontWeight: '600' }}>Date</th>
                    <th style={{ padding: '0.875rem 1rem', fontWeight: '600', textAlign: 'right' }}>Score</th>
                    <th style={{ padding: '0.875rem 1.25rem', fontWeight: '600', textAlign: 'right' }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((entry, idx) => {
                    const score = getScoreDisplay(entry);
                    const isLast = idx === history.length - 1;
                    return (
                      <tr
                        key={entry.id || idx}
                        style={{
                          borderBottom: isLast ? 'none' : '1px solid var(--border)',
                          transition: 'background 0.15s ease'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.background = 'var(--surface-2)'}
                        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                        <td style={{ padding: '1rem 1.25rem' }}>
                          <div style={{ fontWeight: '600', color: 'var(--text)', fontSize: '0.95rem' }}>
                            {getTournamentTitle(entry)}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.2rem' }}>
                            <Link to={`/leaderboard/${entry.competitionId}`} style={{ color: 'var(--primary-text)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              <Award size={12} /> View Standings
                            </Link>
                          </div>
                        </td>

                        <td style={{ padding: '1rem 1rem' }}>
                          <span style={{
                            display: 'inline-block',
                            padding: '0.25rem 0.65rem',
                            borderRadius: '6px',
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                            fontSize: '0.775rem',
                            fontWeight: '600',
                            color: 'var(--text-secondary)'
                          }}>
                            {getFormatLabel(entry)}
                          </span>
                        </td>

                        <td className="font-mono-numbers" style={{ padding: '1rem 1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                          {new Date(entry.date).toLocaleString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </td>

                        <td style={{ padding: '1rem 1rem', textAlign: 'right' }}>
                          <div className="font-mono-numbers" style={{
                            fontWeight: '700',
                            fontSize: '1.1rem',
                            color: score.isDanger ? 'var(--danger)' : 'var(--primary-text)'
                          }}>
                            {score.main}
                          </div>
                          <div style={{ fontSize: '0.725rem', color: 'var(--text-tertiary)' }}>
                            {score.sub}
                          </div>
                        </td>

                        <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                          <div className="font-mono-numbers" style={{ display: 'inline-flex', gap: '0.75rem', justifyContent: 'flex-end', fontSize: '0.825rem' }}>
                            {entry.accuracy !== undefined && (
                              <span title="Accuracy" style={{ color: 'var(--success)' }}>
                                <strong>{entry.accuracy}%</strong> acc
                              </span>
                            )}
                            {entry.correctAnswers !== undefined && (
                              <span title="Correct Answers">
                                <span style={{ color: 'var(--text-tertiary)' }}>Correct: </span>
                                <strong>{entry.correctAnswers}</strong>
                              </span>
                            )}
                            {entry.puzzlesSolved !== undefined && (
                              <span title="Puzzles Solved">
                                <span style={{ color: 'var(--text-tertiary)' }}>Solved: </span>
                                <strong>{entry.puzzlesSolved}</strong>
                              </span>
                            )}
                            {entry.progress !== undefined && (
                              <span title="Completion Progress" style={{ color: 'var(--text-secondary)' }}>
                                {entry.progress}%
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards View (<= 640px) */}
          <div className="history-mobile-cards">
            {history.map((entry, idx) => {
              const score = getScoreDisplay(entry);
              return (
                <Card key={entry.id || idx} style={{ padding: '1rem', gap: '0.65rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                        {getTournamentTitle(entry)}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)', marginTop: '0.15rem' }}>
                        {getFormatLabel(entry)} · {new Date(entry.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div className="font-mono-numbers" style={{ fontWeight: '800', fontSize: '1.1rem', color: score.isDanger ? 'var(--danger)' : 'var(--primary-text)' }}>
                        {score.main}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-tertiary)' }}>{score.sub}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border)', paddingTop: '0.55rem', fontSize: '0.8rem' }}>
                    <div className="font-mono-numbers" style={{ display: 'flex', gap: '0.65rem', color: 'var(--text-secondary)' }}>
                      {entry.accuracy !== undefined && <span style={{ color: 'var(--success)', fontWeight: '600' }}>{entry.accuracy}% acc</span>}
                      {entry.progress !== undefined && <span>{entry.progress}% done</span>}
                    </div>
                    <Link to={`/leaderboard/${entry.competitionId}`} style={{ color: 'var(--primary-text)', textDecoration: 'none', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Award size={13} /> Standings
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

export default StudentHistory;
