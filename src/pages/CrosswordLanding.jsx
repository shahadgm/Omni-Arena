import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { toast } from '../components/ui/Toast';
import {
  Sparkles, Grid, Trophy, ChevronRight, Zap, Shield, Clock, Keyboard
} from 'lucide-react';
import { sessionService } from '../services/session';

const CrosswordLanding = () => {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  const startPlaying = async (targetPath = '/arena/practice-crossword') => {
    if (starting) return;
    setStarting(true);
    try {
      const isLoggedIn = sessionService.isAuthenticated();
      if (!isLoggedIn) {
        const { authService } = await import('../services/db');
        const finalName = `Wordsmith-${Math.floor(1000 + Math.random() * 9000)}`;
        await authService.setGuestContestant(finalName);
      }
      navigate(targetPath);
    } catch (err) {
      toast.error(err?.message || 'Unable to start crossword session.');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '2rem 1rem' }}>

      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" style={{ marginBottom: '1.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
        <Link to="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Omni Arena Home</Link>
        <span style={{ margin: '0 0.5rem' }}>/</span>
        <span style={{ color: 'var(--disc-puzzle)', fontWeight: '600' }}>Crossword Arena</span>
      </nav>

      {/* Hero Section */}
      <header style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.4rem 1rem',
          borderRadius: '24px',
          background: 'color-mix(in srgb, var(--disc-puzzle) 12%, transparent)',
          border: '1px solid color-mix(in srgb, var(--disc-puzzle) 30%, transparent)',
          marginBottom: '1.25rem',
          color: 'var(--disc-puzzle)',
          fontSize: '0.85rem',
          fontWeight: '700',
          letterSpacing: '0.04em',
          textTransform: 'uppercase'
        }}>
          <Sparkles size={16} /> Omni Arena Interactive Crosswords
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(2rem, 5vw, 3.2rem)',
          fontWeight: '800',
          lineHeight: '1.15',
          marginBottom: '1rem',
          letterSpacing: '-0.02em'
        }}>
          Interactive <span style={{ color: 'var(--disc-puzzle)' }}>Crossword</span> Arena &amp; Competitions
        </h1>

        <p style={{
          fontSize: '1.1rem',
          color: 'var(--text-secondary)',
          maxWidth: '720px',
          margin: '0 auto 2rem auto',
          lineHeight: 1.6
        }}>
          Solve dynamic intersecting Across &amp; Down clue grids with smart keyboard navigation, auto-advance typing, zoom controls, and server-verified competitive scoring.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            onClick={() => startPlaying('/arena/practice-crossword')}
            disabled={starting}
            style={{
              padding: '0.85rem 1.75rem',
              fontSize: '1rem',
              fontWeight: '700',
              backgroundColor: 'var(--disc-puzzle-solid)',
              borderColor: 'var(--disc-puzzle-solid)',
              color: '#FFFFFF'
            }}
          >
            <Zap size={18} /> {starting ? 'Launching…' : 'Play Practice Crossword'}
          </Button>
          <Link to="/leaderboard/practice-crossword" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none', padding: '0.85rem 1.5rem' }}>
            <Trophy size={18} /> Practice Standings
          </Link>
          <Link to="/tournament/create" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none', padding: '0.85rem 1.5rem' }}>
            Create Crossword Tournament <ChevronRight size={16} />
          </Link>
        </div>
      </header>

      {/* Feature Highlights */}
      <section style={{ marginBottom: '3.5rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
          <Card style={{ padding: '1.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem' }}>
              <Grid size={22} color="var(--disc-puzzle)" />
              <h2 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>Auto-Intersecting Grid</h2>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, margin: 0 }}>
              Organizers enter word-and-clue pairs and Omni Arena automatically builds an intersecting crossword grid numbered in reading order.
            </p>
          </Card>

          <Card style={{ padding: '1.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem' }}>
              <Keyboard size={22} color="var(--disc-puzzle)" />
              <h2 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>Fluid Keyboard Controls</h2>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, margin: 0 }}>
              Click any Across or Down clue to jump straight to that word, navigate squares with arrow keys, and zoom the grid cleanly on desktop or mobile.
            </p>
          </Card>

          <Card style={{ padding: '1.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem' }}>
              <Clock size={22} color="var(--disc-puzzle)" />
              <h2 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>Timed &amp; Proctored Scoring</h2>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.6, margin: 0 }}>
              Answers are validated exclusively on the server against stored solutions, ranking contestants by words solved, accuracy, and elapsed time.
            </p>
          </Card>
        </div>
      </section>

      {/* Bottom CTA */}
      <Card style={{
        padding: '2rem',
        textAlign: 'center',
        background: 'color-mix(in srgb, var(--disc-puzzle) 6%, var(--bg-surface))',
        border: '1px solid color-mix(in srgb, var(--disc-puzzle) 25%, var(--border-color))'
      }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', color: 'var(--disc-puzzle)', fontWeight: '700', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
          <Shield size={16} /> Built for Classrooms, Quizzes &amp; Vocabulary Events
        </div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', marginBottom: '0.75rem' }}>
          Ready to host a custom Crossword competition?
        </h2>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '600px', margin: '0 auto 1.5rem auto', fontSize: '0.95rem', lineHeight: 1.6 }}>
          Paste your subject-specific words and clues, generate a unique 6-character room code, and track live participant standings in real time.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Button variant="primary" onClick={() => startPlaying('/arena/practice-crossword')} disabled={starting}>
            Start Free Practice
          </Button>
          <Link to="/guides" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>
            Read Hosting Guides
          </Link>
        </div>
      </Card>
    </div>
  );
};

export default CrosswordLanding;
