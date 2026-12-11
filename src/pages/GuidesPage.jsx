import React from 'react';
import { Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';
import { Radio, Keyboard, HelpCircle, MapPin, Compass, ArrowRight, FileText } from 'lucide-react';

const GuidesPage = () => (
  <div className="container" style={{ maxWidth: '960px', paddingTop: '1.5rem', paddingBottom: '4rem' }}>
    <PageHeader
      backTo="/"
      backLabel="Back to Omni Arena"
      eyebrow="Organizer & Contestant Playbooks"
      title="Omni Arena Competition Guides"
      subtitle="Step-by-step instructions for hosting Reality Show Live Quizzes, conducting printed-passage Blind Typing exams, importing multi-format questions, and training on maps & strategy boards."
    />

    {/* Quick Jump Navigation */}
    <Card className="glass-panel" style={{ padding: '1.15rem 1.35rem', marginBottom: '1.75rem' }}>
      <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem' }}>
        Jump to Guide
      </div>
      <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
        <a href="#live-quiz" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>Reality Show Live Quiz</a>
        <a href="#typing-blind" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>Blind Typing Exams</a>
        <a href="#quiz-syntax" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>5-Type Quiz Block Syntax</a>
        <a href="#geography" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>India &amp; World Maps</a>
        <a href="#strategy" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>PATHLOCK &amp; CROWNLOCK</a>
      </div>
    </Card>

    <div style={{ display: 'grid', gap: '1.5rem' }}>
      {/* Guide 1: Live Quiz */}
      <Card id="live-quiz" style={{ padding: '1.75rem' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Radio size={20} color="#ec4899" /> 1. How to Host a Reality Show Live Quiz on TV &amp; Mobile
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.7, marginBottom: '1rem' }}>
          Omni Arena&apos;s Live Show Quiz splits the event across three real-time synchronized views: the <strong>Organizer Control Desk</strong>,
          a distraction-free <strong>TV / Projector Presentation Stage</strong>, and mobile-first <strong>Contestant Phones</strong>. No contestant
          needs an admin account—participants join on their phones with the 6-character code.
        </p>
        <ol style={{ margin: '0 0 1.15rem', paddingLeft: '1.35rem', color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.8 }}>
          <li>Open <Link to="/live-quiz/create" style={{ color: 'var(--primary-text)', fontWeight: 600 }}>Create Live Show Quiz</Link>, name your show, set default clock seconds, and add your questions.</li>
          <li>Launch the <strong>Host Control Desk</strong> and click <strong>Open TV Screen</strong> to project the full-screen lobby with your 6-character join code.</li>
          <li>While <strong>Registration Open</strong> is active, verify contestants as they join—you can click <strong>CLOSE REGISTRATION</strong> before starting to lock out latecomers, <strong>REOPEN REGISTRATION</strong> pre-start if needed, or approve/remove/disqualify individual entries.</li>
          <li>Click <strong>START QUIZ</strong> (this permanently locks registration while keeping admitted contestants connected). Use <strong>Start Timer</strong>, <strong>Pause/Resume</strong>, <strong>+5s/+15s</strong>, <strong>Reveal Answer</strong>, and <strong>Show/Hide Leaderboard</strong> without losing scores.</li>
          <li>Questions never auto-advance—click <strong>NEXT QUESTION</strong> only when the audience is ready.</li>
        </ol>
        <Link to="/live-quiz" className="btn-ui btn-ui-primary btn-ui-sm" style={{ textDecoration: 'none' }}>
          Open Live Show Quiz Lobby <ArrowRight size={14} />
        </Link>
      </Card>

      {/* Guide 2: Blind Typing */}
      <Card id="typing-blind" style={{ padding: '1.75rem' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <FileText size={20} color="var(--disc-typing)" /> 2. How Printed-Passage Blind Typing Examinations Work
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.7, marginBottom: '1rem' }}>
          For physical typing examinations where students read from a printed paper sheet, <strong>Blind Typing Mode</strong> stores the
          authoritative reference passage in a server-protected Firestore secrets collection. The reference passage is never transmitted
          in contestant API responses or HTML state.
        </p>
        <ul style={{ margin: '0 0 1.15rem', paddingLeft: '1.35rem', color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.75 }}>
          <li><strong>Step 1 — Configure &amp; Print:</strong> In Tournament Create, choose <em>Typing</em> → <em>Blind Typing (Printed Passage)</em>, paste the exact exam text (English, Arabic RTL, or Nastaliq Urdu), and print clean paper copies directly from the organizer print sheet.</li>
          <li><strong>Step 2 — Blank Exam Screen:</strong> Contestants see only the tournament title, server countdown timer, and a clean writing box with autocorrect hints suppressed—no live WPM or error leakage during the exam.</li>
          <li><strong>Step 3 — Alignment-Based Server Scoring:</strong> When submitted or timed out, the server scores the typed submission against the protected reference text using character-level edit-distance alignment so one missed word never cascades errors across the rest of the passage. Results remain private to authorized organizers.</li>
        </ul>
        <Link to="/typing" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>
          Open Speed &amp; Blind Typing Hub <ArrowRight size={14} />
        </Link>
      </Card>

      {/* Guide 3: 5-Type Quiz Block Syntax */}
      <Card id="quiz-syntax" style={{ padding: '1.75rem' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 800, marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <HelpCircle size={20} color="var(--disc-quiz)" /> 3. Multi-Format Quiz Block Import Syntax (Including Images)
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: 1.7, marginBottom: '1rem' }}>
          In both standard Quiz Tournaments and Live Show Quizzes, you can paste plain-text blocks separated by an empty line to import
          all five question types—and attach optional images with <code>IMG:</code> or direct compressed uploads:
        </p>
        <pre
          style={{
            margin: '0 0 1rem',
            padding: '1rem',
            borderRadius: '10px',
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.82rem',
            overflowX: 'auto',
            lineHeight: 1.6,
            color: 'var(--text-primary)'
          }}
        >{`Q: Which monument is shown in this photograph?
IMG: https://example.com/monument.jpg
* Taj Mahal
- Red Fort
- Qutub Minar

Q: Who developed the theory of relativity?
= Albert Einstein
= Einstein

TRUE: Sound travels faster in water than in air.

MATCH: Match each country to its capital (shown mixed up)
India = New Delhi
Japan = Tokyo
France = Paris

BLANK: A century contains [100/hundred] years and a week has [7/seven] days.`}</pre>
      </Card>

      {/* Guide 4 & 5: Geography & Strategy */}
      <div className="responsive-2col" style={{ gap: '1.25rem' }}>
        <Card id="geography" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 800, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <MapPin size={18} color="var(--disc-map)" /> 4. Geography Map Arena
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.65, marginBottom: '1rem' }}>
            Train on unlabeled D3 vector maps covering all 28 Indian States &amp; 8 UTs, 60 major cities, 60 monuments, and 176 world countries. Switch between Spot Location (pin drop) and Name the Place modes, or build custom lat/lng map sets for school quizzes.
          </p>
          <Link to="/geography" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>
            Practice Geography Maps <ArrowRight size={14} />
          </Link>
        </Card>

        <Card id="strategy" style={{ padding: '1.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 800, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Compass size={18} color="var(--disc-strategy)" /> 5. PATHLOCK &amp; CROWNLOCK Rules
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.65, marginBottom: '1rem' }}>
            In <strong>PATHLOCK</strong> (9×9, 2 players) race to the opposite border; in <strong>CROWNLOCK</strong> (11×11, 4 players) race to the central Crown. Each player starts with 10 walls, and server-side BFS route validation prevents any wall from trapping a player without a path.
          </p>
          <Link to="/strategy" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>
            Open Strategy Hub <ArrowRight size={14} />
          </Link>
        </Card>
      </div>
    </div>

    <div style={{ marginTop: '2rem', textAlign: 'center' }}>
      <Link to="/typing" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--primary-text)', fontWeight: 700, textDecoration: 'none', marginRight: '1.5rem' }}>
        <Keyboard size={16} /> Typing Arena
      </Link>
      <Link to="/compare" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--primary-text)', fontWeight: 700, textDecoration: 'none' }}>
        Compare Omni Arena vs Alternatives <ArrowRight size={15} />
      </Link>
    </div>
  </div>
);

export default GuidesPage;
