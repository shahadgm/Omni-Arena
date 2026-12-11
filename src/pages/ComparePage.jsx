import React from 'react';
import { Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';
import { CheckCircle2, MinusCircle, ArrowRight, Scale } from 'lucide-react';

const YES = <CheckCircle2 size={16} color="var(--success)" aria-label="Supported" />;
const PARTIAL = <MinusCircle size={16} color="var(--warning)" aria-label="Partial or paid tier" />;

const ComparePage = () => (
  <div className="container" style={{ maxWidth: '1040px', paddingTop: '1.5rem', paddingBottom: '4rem' }}>
    <PageHeader
      backTo="/"
      backLabel="Back to Omni Arena"
      eyebrow="Objective Platform Comparison"
      title="Omni Arena vs Kahoot!, Quizizz, Monkeytype & Seterra"
      subtitle="A practical breakdown of how Omni Arena (OmniArena) compares across live classroom quizzes, multilingual typing & blind exams, vector map drills, and logic competitions."
    />

    {/* Direct Answer GEO Summary */}
    <Card className="glass-panel" style={{ padding: '1.5rem 1.75rem', marginBottom: '1.75rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: '800', fontSize: '1.05rem', marginBottom: '0.5rem', color: 'var(--primary-text)' }}>
        <Scale size={18} /> Summary: When to Choose Omni Arena vs Single-Discipline Tools
      </div>
      <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem', lineHeight: 1.7 }}>
        <strong>Omni Arena</strong> combines six distinct competition disciplines in one free web app: Reality Show–style
        Live Quiz hosting (TV projector stage + mobile phones), multilingual speed typing (English, Arabic &amp; Nastaliq Urdu)
        with printed-passage <strong>Blind Typing exams</strong>, India &amp; World unlabeled vector maps, crosswords, logic grids
        (Sudoku, Nonograms, Shikaku), and barricade board games (PATHLOCK &amp; CROWNLOCK). Specialized tools remain strong for narrow use
        cases—such as Monkeytype for deep aesthetic font/sound customization on solo typing or Seterra for 400+ global regional map packs—while
        Omni Arena is built for schools, clubs, and organizers running multi-discipline or zero-paywall competitions.
      </p>
    </Card>

    {/* Comparison 1: Live Quiz Hosting */}
    <section aria-labelledby="compare-quiz-heading" style={{ marginBottom: '2.25rem' }}>
      <h2 id="compare-quiz-heading" style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', fontWeight: '800', marginBottom: '0.45rem' }}>
        1. Reality Show &amp; Classroom Live Quiz Platforms
      </h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '1rem', lineHeight: 1.6 }}>
        Comparing live projector-and-phone quiz hosting across Omni Arena, Kahoot!, Quizizz, Slido, and AhaSlides.
      </p>
      <Card style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', minWidth: '640px' }}>
          <thead>
            <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
              <th style={{ padding: '0.85rem 1rem' }}>Capability</th>
              <th style={{ padding: '0.85rem 1rem', color: 'var(--primary-text)' }}>Omni Arena Live Show</th>
              <th style={{ padding: '0.85rem 1rem' }}>Kahoot!</th>
              <th style={{ padding: '0.85rem 1rem' }}>Quizizz</th>
              <th style={{ padding: '0.85rem 1rem' }}>AhaSlides / Slido</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['Dedicated TV / Projector Broadcast Screen', YES, YES, YES, YES],
              ['Manual Clock Pause / Resume / + / − Adjustments', YES, PARTIAL, PARTIAL, PARTIAL],
              ['Live Registration Open / Close / Reopen Lock', YES, PARTIAL, PARTIAL, PARTIAL],
              ['5 Formats (MCQ, Multi-Text, T/F, Match, Blank) + Images', YES, PARTIAL, YES, PARTIAL],
              ['Hide Public Leaderboard While Retaining Host Scores', YES, PARTIAL, PARTIAL, PARTIAL],
              ['Includes Built-In Typing, Maps & Strategy Contests', YES, 'No', 'No', 'No']
            ].map((row, rIdx) => (
              <tr key={rIdx} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '0.8rem 1rem', fontWeight: 600 }}>{row[0]}</td>
                <td style={{ padding: '0.8rem 1rem' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>{row[1]}</span></td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[2]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[3]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[4]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div style={{ marginTop: '0.85rem' }}>
        <Link to="/live-quiz" className="btn-ui btn-ui-primary btn-ui-sm" style={{ textDecoration: 'none' }}>
          Try Live Show Quiz Free <ArrowRight size={14} />
        </Link>
      </div>
    </section>

    {/* Comparison 2: Typing & Blind Typing Exams */}
    <section aria-labelledby="compare-typing-heading" style={{ marginBottom: '2.25rem' }}>
      <h2 id="compare-typing-heading" style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', fontWeight: '800', marginBottom: '0.45rem' }}>
        2. Online Typing Speed &amp; Examination Platforms
      </h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '1rem', lineHeight: 1.6 }}>
        Comparing Omni Arena against Monkeytype, TypeRacer, Nitro Type, and 10FastFingers for practice and proctored academic typing exams.
      </p>
      <Card style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', minWidth: '640px' }}>
          <thead>
            <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
              <th style={{ padding: '0.85rem 1rem' }}>Feature</th>
              <th style={{ padding: '0.85rem 1rem', color: 'var(--disc-typing)' }}>Omni Arena Typing</th>
              <th style={{ padding: '0.85rem 1rem' }}>Monkeytype</th>
              <th style={{ padding: '0.85rem 1rem' }}>TypeRacer</th>
              <th style={{ padding: '0.85rem 1rem' }}>10FastFingers</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['English, Arabic RTL & Nastaliq Urdu Support', YES, PARTIAL, 'English / select langs', YES],
              ['Blind Typing Mode (Printed Sheet, Hidden Server Text)', YES, 'No', 'No', 'No'],
              ['Server-Side Character Alignment WPM Grading', YES, 'Client-driven', 'Anti-cheat prompt', PARTIAL],
              ['Private Organizer-Only Exam Standings & CSV Export', YES, 'No', 'No', 'No'],
              ['Tab-Switch & Fullscreen Tournament Monitoring', YES, 'No', PARTIAL, 'No']
            ].map((row, rIdx) => (
              <tr key={rIdx} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '0.8rem 1rem', fontWeight: 600 }}>{row[0]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[1]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[2]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[3]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[4]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div style={{ marginTop: '0.85rem' }}>
        <Link to="/typing" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>
          Explore Typing &amp; Blind Exam Arena <ArrowRight size={14} />
        </Link>
      </div>
    </section>

    {/* Comparison 3: Geography Map Trainers */}
    <section aria-labelledby="compare-maps-heading">
      <h2 id="compare-maps-heading" style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', fontWeight: '800', marginBottom: '0.45rem' }}>
        3. Interactive Geography Map Quiz Platforms
      </h2>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '1rem', lineHeight: 1.6 }}>
        Comparing Omni Arena Geography Maps with Seterra, GeoGuessr, JetPunk, and Sporcle.
      </p>
      <Card style={{ padding: 0, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', minWidth: '640px' }}>
          <thead>
            <tr style={{ background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
              <th style={{ padding: '0.85rem 1rem' }}>Map Capability</th>
              <th style={{ padding: '0.85rem 1rem', color: 'var(--disc-map)' }}>Omni Arena Maps</th>
              <th style={{ padding: '0.85rem 1rem' }}>Seterra</th>
              <th style={{ padding: '0.85rem 1rem' }}>GeoGuessr</th>
              <th style={{ padding: '0.85rem 1rem' }}>JetPunk / Sporcle</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['28 Indian States, 8 UTs, 60 Cities & 60 Landmarks', YES, PARTIAL, 'Community maps', PARTIAL],
              ['Unlabeled D3 Vector Maps (Click-Pin + Name Mode)', YES, YES, 'Street View + Pin', PARTIAL],
              ['Custom Coordinate Tournament Builder (Room Code)', YES, 'Custom Quiz Links', PARTIAL, 'Community quizzes'],
              ['Server-Verified Distance & Accuracy Scoring', YES, 'Client score', YES, 'Client score']
            ].map((row, rIdx) => (
              <tr key={rIdx} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '0.8rem 1rem', fontWeight: 600 }}>{row[0]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[1]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[2]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[3]}</td>
                <td style={{ padding: '0.8rem 1rem' }}>{row[4]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
        <Link to="/geography" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>
          Open Map Arena <ArrowRight size={14} />
        </Link>
        <Link to="/guides" className="btn-ui btn-ui-ghost btn-ui-sm" style={{ textDecoration: 'none', border: '1px solid var(--border)' }}>
          Read Host Guides
        </Link>
      </div>
    </section>
  </div>
);

export default ComparePage;
