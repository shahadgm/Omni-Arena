import React from 'react';
import { Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';
import {
  Shield, Award, Globe, Keyboard, Compass, Mail, MessageSquare,
  Eye, CheckCircle2, Lock
} from 'lucide-react';

export const AboutPage = () => (
  <div className="container" style={{ maxWidth: '880px', paddingTop: '1.5rem', paddingBottom: '4rem' }}>
    <PageHeader
      backTo="/dashboard"
      backLabel="Back to Dashboard"
      eyebrow="Platform Overview"
      title="About Omni Arena"
      subtitle="Multi-discipline timed competitions, solo training arenas, and tamper-resistant live leaderboards."
    />

    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <Card style={{ padding: '1.75rem' }}>
        <h2 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Award size={20} color="var(--gold)" /> Built for Fair Competition &amp; Skill Mastery
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.7, margin: 0 }}>
          Omni Arena (OmniArena) brings together 8 competitive formats under one roof: Reality Show Live Quiz stages
          with projector presentation and phone buzzers, multilingual speed typing (English, Arabic, and Urdu Nastaliq),
          organizer-monitored Blind Typing exams, timed multi-format knowledge quizzes (MCQ, Typed Answer, True/False,
          Match Pairs, Fill-in-the-Blank, and Image Questions), interactive geography map spotting, intersecting crosswords,
          deduction logic puzzles (Nonogram, Shikaku, Sudoku), and strategic barricade games (PATHLOCK &amp; CROWNLOCK).
        </p>
      </Card>

      <div className="responsive-3col" style={{ gap: '1rem' }}>
        <Card style={{ padding: '1.35rem' }}>
          <Keyboard size={22} color="var(--disc-typing)" style={{ marginBottom: '0.6rem' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.35rem' }}>Server-Verified Scoring</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            Competitive match timers, quiz answer keys, crossword layouts, typing accuracy, and strategy
            move histories are verified server-side.
          </p>
        </Card>
        <Card style={{ padding: '1.35rem' }}>
          <Globe size={22} color="var(--disc-map)" style={{ marginBottom: '0.6rem' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.35rem' }}>6-Character Room Codes</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            Registered organizers and members can host public or private tournaments using instant 6-character access codes.
          </p>
        </Card>
        <Card style={{ padding: '1.35rem' }}>
          <Compass size={22} color="var(--disc-strategy)" style={{ marginBottom: '0.6rem' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: '700', marginBottom: '0.35rem' }}>Always-Free Practice</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            Jump straight into any practice mode or play PATHLOCK and CROWNLOCK online or against AI without installing software.
          </p>
        </Card>
      </div>
    </div>
  </div>
);

export const ContactPage = () => (
  <div className="container" style={{ maxWidth: '820px', paddingTop: '1.5rem', paddingBottom: '4rem' }}>
    <PageHeader
      backTo="/dashboard"
      backLabel="Back to Dashboard"
      eyebrow="Support & Community"
      title="Contact Omni Arena"
      subtitle="Reach out for competition support, bug reports, academic hosting questions, or feature suggestions."
    />

    <div className="responsive-2col" style={{ gap: '1.25rem' }}>
      <Card style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '700', fontSize: '1.1rem' }}>
          <MessageSquare size={20} color="var(--primary-text)" /> In-App Feedback Desk
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6, margin: 0, flex: 1 }}>
          The fastest way to report a match issue, request a feature, or submit a review is via the Feedback portal.
          Messages are reviewed directly by platform maintainers.
        </p>
        <Link to="/feedback" className="btn-ui btn-ui-primary" style={{ textDecoration: 'none', alignSelf: 'flex-start' }}>
          Open Feedback Form
        </Link>
      </Card>

      <Card style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '700', fontSize: '1.1rem' }}>
          <Mail size={20} color="var(--disc-typing)" /> Open-Source Maintainers
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.6, margin: 0, flex: 1 }}>
          For technical issues, pull requests, or institutional deployments, inspect the public repository or file an issue on GitHub.
        </p>
        <a
          href="https://github.com/shahadgm/Omni-Arena/issues"
          target="_blank"
          rel="noopener noreferrer"
          className="btn-ui btn-ui-secondary"
          style={{ textDecoration: 'none', alignSelf: 'flex-start' }}
        >
          GitHub Issue Tracker
        </a>
      </Card>
    </div>
  </div>
);

export const PrivacyPage = () => (
  <div className="container" style={{ maxWidth: '880px', paddingTop: '1.5rem', paddingBottom: '4rem' }}>
    <PageHeader
      backTo="/dashboard"
      backLabel="Back to Dashboard"
      eyebrow="Transparency & Integrity"
      title="Privacy & Anti-Cheat Telemetry Disclosure"
      subtitle="Clear summary of what account data, competition scores, and proctoring signals Omni Arena collects."
    />

    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <Card style={{ padding: '1.75rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: '700', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Shield size={20} color="var(--success)" /> Exact Anti-Cheat Telemetry Collected
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.65, marginBottom: '0.9rem' }}>
          During live competitive tournaments (disabled in Solo Practice modes), Omni Arena enforces browser integrity checks:
        </p>
        <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.75, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <li><strong>Tab visibility &amp; focus switches:</strong> Detects when the contestant switches browser tabs or clicks outside the tournament window (<code>visibilitychange</code> and window <code>blur</code>).</li>
          <li><strong>Fullscreen state:</strong> Prompts desktop tournament participants to remain in fullscreen during active competitive rounds.</li>
          <li><strong>Authoritative server timestamps:</strong> Records server start and finish times per attempt to prevent client-clock manipulation and duplicate submissions.</li>
          <li><strong>Clipboard restrictions:</strong> Blocks copy, cut, paste, and right-click context menus inside active arena inputs.</li>
        </ul>
      </Card>

      <Card style={{ padding: '1.75rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: '700', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Lock size={20} color="var(--primary-text)" /> What We Never Collect
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={16} color="var(--success)" style={{ flexShrink: 0 }} />
            <span>No webcam, microphone, or screen video recording.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={16} color="var(--success)" style={{ flexShrink: 0 }} />
            <span>No OS-level tracking or activity monitoring outside Omni Arena tabs.</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle2 size={16} color="var(--success)" style={{ flexShrink: 0 }} />
            <span>No background keylogging once a session ends or outside arena editors.</span>
          </div>
        </div>
      </Card>

      <Card style={{ padding: '1.75rem' }}>
        <h2 style={{ fontSize: '1.15rem', fontWeight: '700', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Eye size={20} color="var(--gold)" /> Accounts, Stored Data &amp; Removal Requests
        </h2>
        <ul style={{ margin: '0 0 0.9rem 0', paddingLeft: '1.25rem', color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.75, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <li><strong>Guest sessions:</strong> Store only your display name and anonymous Firebase session identifier locally in browser storage so you can join rooms and submit scores.</li>
          <li><strong>Registered &amp; Google accounts:</strong> Store username, display name, hashed credentials (PBKDF2-SHA256 for password sign-ups) or Google UID/verified email, hosted tournaments, and match score records in Firebase Firestore.</li>
          <li><strong>Server protection &amp; rate limiting:</strong> Private room codes, Blind Typing reference passages, and quiz answer keys stay server-side. Short-lived hashed IP rate-limit counters guard login, registration, room-code joins, and feedback endpoints.</li>
          <li><strong>Optional analytics:</strong> When Google Analytics 4 (<code>G-KCRK1N14F3</code>) runs for aggregate traffic metrics, IP anonymization is active and <code>Do Not Track</code> requests are opted out automatically.</li>
        </ul>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.65, margin: 0 }}>
          <strong>Data removal requests:</strong> To request deletion of an account, hosted event, or public leaderboard entry, submit a request via the{' '}
          <Link to="/feedback" style={{ color: 'var(--primary-text)', fontWeight: '600', textDecoration: 'none' }}>Feedback &amp; Support Form</Link>{' '}
          or open an issue on the{' '}
          <a href="https://github.com/shahadgm/Omni-Arena/issues" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary-text)', fontWeight: '600', textDecoration: 'none' }}>GitHub Repository</a>.
        </p>
      </Card>
    </div>
  </div>
);
