import React, { useEffect, useMemo, useState } from 'react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import EmptyState from '../ui/EmptyState';
import { SkeletonRows } from '../ui/Skeleton';
import { ConfirmModal, Modal } from '../ui/Modal';
import { toast } from '../ui/Toast';
import { dbService } from '../../services/db';
import BlindPassagePrintModal from './BlindPassagePrintModal';
import {
  Shield, Printer, Download, RotateCcw, Eye, EyeOff, Search,
  ArrowUpDown, CheckCircle2, Clock, AlertTriangle, FileText
} from 'lucide-react';

const EVENT_LABELS = {
  attempt_started: 'Attempt started',
  paste_blocked: 'Paste blocked',
  contextmenu_blocked: 'Context menu blocked',
  tab_blur: 'Tab / window unfocused',
  fullscreen_exit: 'Exited full screen',
  auto_submitted_timeout: 'Auto-submitted on timer expiry',
  manual_submitted: 'Manually submitted',
  attempt_submitted: 'Recorded by server',
  attempt_abandoned: 'Voided (exit / anti-cheat)'
};

const formatDuration = (secs) => {
  const n = Math.max(0, Math.round(Number(secs) || 0));
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

const sanitizeCsvCell = (val) => {
  const s = String(val ?? '');
  const escaped = s.replace(/"/g, '""');
  return `"${/^[=+\-@\t\r]/.test(escaped) ? `'${escaped}` : escaped}"`;
};

/**
 * Private Organizer & Admin Standings View for Blind Typing Examinations.
 * Fetched strictly via `adminGetBlindTypingResults` RPC (never readable by normal contestants).
 */
const BlindTypingStandings = ({ tournamentId, onResetComplete }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('rank'); // 'rank' | 'netWpm' | 'accuracy' | 'totalErrors' | 'timeElapsed'
  const [inspectedRow, setInspectedRow] = useState(null);
  const [showPrintPassage, setShowPrintPassage] = useState(false);
  const [confirmModal, setConfirmModal] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  const loadStandings = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dbService.adminGetBlindTypingResults(tournamentId);
      setData(res);
    } catch (err) {
      setError(err?.message || 'Unable to load Blind Typing results.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStandings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tournamentId]);

  const results = data?.results || [];
  const tournament = data?.tournament || {};
  const referencePassage = data?.referencePassage || '';
  const referenceSections = Array.isArray(data?.referenceSections) ? data.referenceSections : [];
  const resultsReleased = Boolean(tournament.resultsReleased);

  const sortedAndFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? results.filter((r) =>
          (r.displayName || '').toLowerCase().includes(q) ||
          (r.studentId || '').toLowerCase().includes(q)
        )
      : [...results];

    filtered.sort((a, b) => {
      if (sortBy === 'rank') return (a.rank || 999) - (b.rank || 999);
      if (sortBy === 'netWpm') return (Number(b.netWpm) || 0) - (Number(a.netWpm) || 0);
      if (sortBy === 'accuracy') return (Number(b.accuracy) || 0) - (Number(a.accuracy) || 0);
      if (sortBy === 'totalErrors') return (Number(a.totalErrors) || 0) - (Number(b.totalErrors) || 0);
      if (sortBy === 'timeElapsed') return (Number(a.timeElapsed) || 0) - (Number(b.timeElapsed) || 0);
      return 0;
    });

    return filtered;
  }, [results, search, sortBy]);

  const handleExportCsv = () => {
    if (results.length === 0) return;
    const headers = [
      'Rank', 'Student Name', 'Student ID', 'Gross WPM', 'Net WPM', 'Accuracy (%)',
      'Total Errors', 'Substitutions', 'Insertions', 'Deletions', 'Correct Chars',
      'Total Typed Chars', 'Elapsed (s)', 'Status', 'Submitted At', 'Language Sections'
    ];
    const csvRows = [
      headers.map(sanitizeCsvCell).join(','),
      ...sortedAndFiltered.map((r) => [
        r.rank,
        r.displayName || 'Contestant',
        r.studentId || '',
        r.grossWpm ?? 0,
        r.netWpm ?? 0,
        r.accuracy ?? 0,
        r.totalErrors ?? 0,
        r.substitutions ?? 0,
        r.insertions ?? 0,
        r.deletions ?? 0,
        r.correctChars ?? 0,
        r.charsTyped ?? 0,
        r.timeElapsed ?? 0,
        r.completionStatus || (r.abandoned ? 'voided' : 'completed'),
        r.date || '',
        Array.isArray(r.sectionResults) && r.sectionResults.length > 0
          ? r.sectionResults.map((s) => `${s.label || s.language}: ${Number(s.netWpm ?? 0).toFixed(1)} WPM (${s.accuracy ?? 0}%, ${s.totalErrors ?? 0} err)`).join(' | ')
          : ''
      ].map(sanitizeCsvCell).join(','))
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(tournament.name || 'blind-typing').replace(/[^a-z0-9-_]+/gi, '_').toLowerCase()}_results.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleToggleRelease = () => {
    const nextReleased = !resultsReleased;
    setConfirmModal({
      title: nextReleased ? 'Release Individual Scores to Contestants?' : 'Lock Individual Scores Again?',
      message: nextReleased
        ? 'Registered contestants will be able to view their own personal Net WPM and accuracy in Match History. Other contestants’ scores and full standings remain hidden.'
        : 'Hide individual Blind Typing scores from all contestants’ personal histories.',
      confirmText: nextReleased ? 'Release Individual Scores' : 'Lock Scores',
      variant: nextReleased ? 'warning' : 'primary',
      onConfirm: async () => {
        setBusyAction(true);
        try {
          await dbService.adminToggleBlindResultsRelease(tournamentId, nextReleased);
          toast.success(nextReleased ? 'Individual scores released to participants.' : 'Individual scores locked to organizers only.');
          setConfirmModal(null);
          await loadStandings();
        } catch (err) {
          toast.error(err?.message || 'Could not update release setting.');
        } finally {
          setBusyAction(false);
        }
      }
    });
  };

  const handleAllowRetake = (row) => {
    const label = (row.displayName || row.studentId || 'Contestant');
    setConfirmModal({
      title: 'Reset Attempt & Allow Retake?',
      message: `Clear ${label}'s Blind Typing submission and grant one fresh attempt?`,
      confirmText: 'Allow Retake',
      variant: 'warning',
      onConfirm: async () => {
        setBusyAction(true);
        try {
          await dbService.allowStudentRetake(tournamentId, row.studentId);
          toast.success(`Retake enabled for ${label}.`);
          setConfirmModal(null);
          await loadStandings();
        } catch (err) {
          toast.error(err?.message || 'Failed to allow retake.');
        } finally {
          setBusyAction(false);
        }
      }
    });
  };

  const handleResetAll = () => {
    setConfirmModal({
      title: 'Reset All Blind Typing Results?',
      message: 'This will permanently clear every submission and attempt lock for this examination.',
      confirmText: 'Reset Examination',
      variant: 'danger',
      onConfirm: async () => {
        setBusyAction(true);
        try {
          await dbService.resetLeaderboard(tournamentId);
          toast.success('All Blind Typing results cleared.');
          setConfirmModal(null);
          await loadStandings();
          if (onResetComplete) onResetComplete();
        } catch (err) {
          toast.error(err?.message || 'Failed to reset results.');
        } finally {
          setBusyAction(false);
        }
      }
    });
  };

  if (loading) {
    return (
      <Card padding="1.25rem">
        <SkeletonRows count={5} />
      </Card>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<AlertTriangle size={28} color="var(--danger)" />}
        title="Unable to Load Blind Typing Standings"
        description={error}
        actions={<Button variant="secondary" onClick={loadStandings}>Retry</Button>}
      />
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Organizer Control Toolbar */}
      <Card padding="1.1rem 1.25rem" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <span className="status-pill status-pill-warning">
              <Shield size={12} /> Organizer-Only Standings
            </span>
            <span className="status-pill" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              {results.length} Submission{results.length === 1 ? '' : 's'}
            </span>
            <span className={`status-pill ${resultsReleased ? 'status-pill-live' : 'status-pill-ended'}`}>
              {resultsReleased ? 'Own Scores Released' : 'Contestant Scores Locked'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowPrintPassage(true)}>
              <Printer size={14} /> Print Passage
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleExportCsv} disabled={results.length === 0}>
              <Download size={14} /> Export CSV
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={handleToggleRelease}>
              {resultsReleased ? <><EyeOff size={14} /> Lock Personal Scores</> : <><Eye size={14} /> Release Personal Scores</>}
            </Button>
            <Button type="button" variant="danger" size="sm" onClick={handleResetAll} disabled={results.length === 0}>
              <RotateCcw size={14} /> Reset
            </Button>
          </div>
        </div>

        {/* Documented Scoring & Tie-Break Methodology */}
        <div style={{ padding: '0.65rem 0.85rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
          <strong style={{ color: 'var(--text-primary)' }}>Scoring &amp; Ranking Policy:</strong>{' '}
          Gross WPM = <code>(Typed Chars / 5) / Minutes</code> · Net WPM = <code>max(0, Gross WPM − Errors/Min)</code> · Accuracy = <code>(Matched / Typed) × 100</code>.
          Rankings sort by <strong>Net WPM (desc) → Accuracy (desc) → Total Errors (asc) → Elapsed Time (asc)</strong>.
        </div>

        {/* Search & Sort Controls */}
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="search-input-wrap" style={{ flex: '1 1 240px', maxWidth: '340px' }}>
            <Search size={15} />
            <input
              type="text"
              className="input-ui"
              placeholder="Search student name or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <ArrowUpDown size={13} /> Sort:
            </span>
            <select
              className="select-ui"
              aria-label="Sort Blind Typing standings"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{ width: 'auto', minWidth: '175px', padding: '0.4rem 0.65rem', fontSize: '0.82rem' }}
            >
              <option value="rank">Official Rank (Tie-Broken)</option>
              <option value="netWpm">Net WPM (Highest)</option>
              <option value="accuracy">Accuracy % (Highest)</option>
              <option value="totalErrors">Total Errors (Lowest)</option>
              <option value="timeElapsed">Completion Time (Fastest)</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Results Table */}
      {sortedAndFiltered.length === 0 ? (
        <EmptyState
          icon={<FileText size={28} />}
          title={results.length === 0 ? 'No Blind Typing Submissions Yet' : 'No Matching Contestants'}
          description={results.length === 0 ? 'Submissions evaluated by the server will appear here for organizer review.' : 'Try clearing the search query.'}
        />
      ) : (
        <Card padding="0" style={{ overflow: 'hidden' }}>
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '920px', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', fontSize: '0.73rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
                  <th style={{ padding: '0.75rem 0.9rem' }}>Rank</th>
                  <th style={{ padding: '0.75rem 0.9rem' }}>Contestant</th>
                  <th style={{ padding: '0.75rem 0.7rem', textAlign: 'right' }}>Net WPM</th>
                  <th style={{ padding: '0.75rem 0.7rem', textAlign: 'right' }}>Gross WPM</th>
                  <th style={{ padding: '0.75rem 0.7rem', textAlign: 'right' }}>Accuracy</th>
                  <th style={{ padding: '0.75rem 0.7rem', textAlign: 'right' }}>Errors (S/I/D)</th>
                  <th style={{ padding: '0.75rem 0.7rem', textAlign: 'right' }}>Chars (OK/Typed)</th>
                  <th style={{ padding: '0.75rem 0.7rem' }}>Status &amp; Time</th>
                  <th style={{ padding: '0.75rem 0.9rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {sortedAndFiltered.map((r, idx) => (
                  <tr key={r.id || idx} style={{ borderBottom: idx < sortedAndFiltered.length - 1 ? '1px solid var(--border)' : 'none' }}>
                    <td style={{ padding: '0.75rem 0.9rem', fontWeight: '800' }} className="font-mono-numbers">
                      #{r.rank}
                    </td>
                    <td style={{ padding: '0.75rem 0.9rem' }}>
                      <div style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{r.displayName || r.studentId}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                        {r.studentId}
                      </div>
                    </td>
                    <td style={{ padding: '0.75rem 0.7rem', textAlign: 'right', fontWeight: '800', color: 'var(--disc-typing)' }} className="font-mono-numbers">
                      {Number(r.netWpm ?? r.wpm ?? 0).toFixed(1)}
                    </td>
                    <td style={{ padding: '0.75rem 0.7rem', textAlign: 'right', color: 'var(--text-secondary)' }} className="font-mono-numbers">
                      {Number(r.grossWpm ?? 0).toFixed(1)}
                    </td>
                    <td style={{ padding: '0.75rem 0.7rem', textAlign: 'right', fontWeight: '700', color: 'var(--success)' }} className="font-mono-numbers">
                      {r.accuracy ?? 0}%
                    </td>
                    <td style={{ padding: '0.75rem 0.7rem', textAlign: 'right' }} className="font-mono-numbers">
                      <span style={{ fontWeight: '700', color: (r.totalErrors || 0) > 0 ? 'var(--danger)' : 'var(--text-primary)' }}>
                        {r.totalErrors ?? 0}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginLeft: '0.3rem' }}>
                        ({r.substitutions ?? 0}/{r.insertions ?? 0}/{r.deletions ?? 0})
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 0.7rem', textAlign: 'right' }} className="font-mono-numbers">
                      {r.correctChars ?? 0} / {r.charsTyped ?? 0}
                    </td>
                    <td style={{ padding: '0.75rem 0.7rem' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: '700', color: r.abandoned ? 'var(--danger)' : (r.completionStatus === 'completed' ? 'var(--success)' : 'var(--warning)') }}>
                          {r.abandoned ? 'Voided' : r.completionStatus === 'completed' ? 'Completed' : 'Partial / Time Up'}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }} className="font-mono-numbers">
                          {formatDuration(r.timeElapsed)} · {r.date ? new Date(r.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: '0.75rem 0.9rem', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                        <Button type="button" variant="secondary" size="sm" onClick={() => setInspectedRow(r)}>
                          Inspect
                        </Button>
                        <Button type="button" variant="ghost" size="sm" onClick={() => handleAllowRetake(r)} title="Allow retake">
                          <RotateCcw size={13} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Attempt Detail Inspection Modal */}
      <Modal
        isOpen={Boolean(inspectedRow)}
        onClose={() => setInspectedRow(null)}
        title={inspectedRow ? `Attempt Review — ${inspectedRow.displayName || inspectedRow.studentId}` : ''}
        maxWidth="820px"
      >
        {inspectedRow && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.6rem' }}>
              {[
                { label: 'Net WPM', value: Number(inspectedRow.netWpm ?? 0).toFixed(2) },
                { label: 'Gross WPM', value: Number(inspectedRow.grossWpm ?? 0).toFixed(2) },
                { label: 'Accuracy', value: `${inspectedRow.accuracy ?? 0}%` },
                { label: 'Errors (S/I/D)', value: `${inspectedRow.totalErrors ?? 0} (${inspectedRow.substitutions ?? 0}/${inspectedRow.insertions ?? 0}/${inspectedRow.deletions ?? 0})` },
                { label: 'Chars (OK/Typed)', value: `${inspectedRow.correctChars ?? 0} / ${inspectedRow.charsTyped ?? 0}` },
                { label: 'Elapsed', value: formatDuration(inspectedRow.timeElapsed) }
              ].map((m) => (
                <div key={m.label} style={{ padding: '0.65rem 0.75rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontWeight: '700' }}>{m.label}</div>
                  <div className="font-mono-numbers" style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: '0.15rem' }}>{m.value}</div>
                </div>
              ))}
            </div>

            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: '0.4rem' }}>
                Recorded Attempt Events ({(inspectedRow.events || []).length})
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {(inspectedRow.events || []).length === 0 ? (
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>No audit events recorded.</span>
                ) : (
                  inspectedRow.events.map((ev, i) => (
                    <span
                      key={i}
                      style={{
                        fontSize: '0.74rem',
                        padding: '0.25rem 0.55rem',
                        borderRadius: '6px',
                        background: ['paste_blocked', 'tab_blur', 'fullscreen_exit', 'attempt_abandoned'].includes(ev.type)
                          ? 'var(--warning-bg)'
                          : 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-primary)'
                      }}
                    >
                      {EVENT_LABELS[ev.type] || ev.type} · {ev.atMs ? new Date(ev.atMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}
                    </span>
                  ))
                )}
              </div>
            </div>

            {Array.isArray(inspectedRow.sectionResults) && inspectedRow.sectionResults.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-tertiary)' }}>
                  Language Section Breakdown ({inspectedRow.sectionResults.length})
                </div>
                {inspectedRow.sectionResults.map((sec, sIdx) => {
                  const secRef = referenceSections[sIdx] || {};
                  const secLang = sec.language || secRef.language || 'English';
                  const secDir = sec.dir || secRef.dir || ((secLang === 'Arabic' || secLang === 'Urdu') ? 'rtl' : 'ltr');
                  const secFont = secLang === 'Kannada'
                    ? 'var(--font-kannada)'
                    : (secLang === 'Arabic' || secLang === 'Urdu')
                      ? '"Noto Naskh Arabic", Arial, sans-serif'
                      : 'inherit';
                  return (
                    <div key={sec.id || sIdx} style={{ padding: '0.85rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                          Part {sIdx + 1}: {sec.label || secLang} {sec.label && sec.label !== secLang ? `(${secLang})` : ''}
                        </strong>
                        <div className="font-mono-numbers" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          <span>Net WPM: <strong>{Number(sec.netWpm ?? 0).toFixed(1)}</strong></span>
                          <span>Accuracy: <strong>{sec.accuracy ?? 0}%</strong></span>
                          <span>Errors: <strong>{sec.totalErrors ?? 0}</strong> ({sec.substitutions ?? 0}/{sec.insertions ?? 0}/{sec.deletions ?? 0})</span>
                          <span>Chars: <strong>{sec.correctChars ?? 0}/{sec.charsTyped ?? 0}</strong></span>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.65rem' }}>
                        <div style={{ padding: '0.7rem', borderRadius: '8px', background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                            <CheckCircle2 size={12} color="var(--success)" /> Reference ({sec.referenceChars ?? (secRef.passage || '').length} chars)
                          </div>
                          <pre dir={secDir} style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: secFont, fontSize: '0.84rem', lineHeight: 1.6, maxHeight: '160px', overflowY: 'auto' }}>
                            {secRef.passage || '—'}
                          </pre>
                        </div>
                        <div style={{ padding: '0.7rem', borderRadius: '8px', background: 'var(--surface-1)', border: '1px solid var(--border)' }}>
                          <div style={{ fontSize: '0.72rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                            <Clock size={12} color="var(--primary-text)" /> Submitted ({sec.charsTyped ?? 0} chars)
                          </div>
                          <pre dir={secDir} style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: secFont, fontSize: '0.84rem', lineHeight: 1.6, maxHeight: '160px', overflowY: 'auto' }}>
                            {sec.submittedText || '(Empty submission)'}
                          </pre>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
                <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <CheckCircle2 size={13} color="var(--success)" /> Reference Passage ({inspectedRow.referenceChars ?? referencePassage.length} chars)
                  </div>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'inherit', fontSize: '0.84rem', lineHeight: 1.55, maxHeight: '220px', overflowY: 'auto' }}>
                    {referencePassage}
                  </pre>
                </div>
                <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Clock size={13} color="var(--primary-text)" /> Contestant Submission ({inspectedRow.charsTyped ?? 0} chars)
                  </div>
                  <pre style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'inherit', fontSize: '0.84rem', lineHeight: 1.55, maxHeight: '220px', overflowY: 'auto' }}>
                    {inspectedRow.submittedText || '(Empty submission)'}
                  </pre>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <BlindPassagePrintModal
        isOpen={showPrintPassage}
        onClose={() => setShowPrintPassage(false)}
        tournamentName={tournament.name}
        language={tournament.type || 'English'}
        timeLimit={tournament.timeLimit || 0}
        passage={referencePassage}
        sections={referenceSections}
      />

      {confirmModal && (
        <ConfirmModal
          isOpen={true}
          onClose={() => !busyAction && setConfirmModal(null)}
          onConfirm={confirmModal.onConfirm}
          loading={busyAction}
          title={confirmModal.title}
          message={confirmModal.message}
          confirmText={confirmModal.confirmText}
          variant={confirmModal.variant}
        />
      )}
    </div>
  );
};

export default BlindTypingStandings;
