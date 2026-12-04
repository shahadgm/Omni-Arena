import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { toast } from '../components/ui/Toast';
import {
  Grid, Sparkles, Trophy, Zap, CheckSquare, ChevronRight, Hash, Compass, Crown, Cpu, Users, Globe
} from 'lucide-react';
import { sessionService } from '../services/session';

const PuzzlesLanding = () => {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  const startPlaying = async (targetPath = '/arena/practice-crossword') => {
    if (starting) return;
    setStarting(true);
    try {
      const isLoggedIn = sessionService.isAuthenticated();
      if (!isLoggedIn) {
        const { authService } = await import('../services/db');
        const finalName = `Solver-${Math.floor(1000 + Math.random() * 9000)}`;
        await authService.setGuestContestant(finalName);
      }
      navigate(targetPath);
    } catch (err) {
      toast.error(err?.message || 'Unable to launch puzzle arena.');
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
        <span style={{ color: 'var(--disc-puzzle)', fontWeight: '600' }}>Logic &amp; Word Puzzles</span>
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
          <Grid size={16} /> Omni Arena Word &amp; Spatial Deduction
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(2rem, 5vw, 3.2rem)',
          fontWeight: '800',
          lineHeight: '1.15',
          marginBottom: '1rem',
          letterSpacing: '-0.02em'
        }}>
          Online <span style={{ color: 'var(--disc-puzzle)' }}>Crosswords, Sudoku, Nonograms &amp; Shikaku</span> — Omni Arena
        </h1>

        <p style={{
          fontSize: '1.1rem',
          color: 'var(--text-secondary)',
          maxWidth: '720px',
          margin: '0 auto 2rem auto',
          lineHeight: 1.6
        }}>
          Challenge your vocabulary, numerical reasoning, and spatial deduction on the official Omni Arena platform with free interactive crosswords, 9x9 Sudoku, Nonograms, and Shikaku puzzles.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            onClick={() => startPlaying('/arena/practice-crossword')}
            style={{
              padding: '0.85rem 1.75rem',
              fontSize: '1rem',
              fontWeight: '700',
              backgroundColor: 'var(--disc-puzzle-solid)',
              borderColor: 'var(--disc-puzzle-solid)',
              color: '#FFFFFF'
            }}
          >
            Play Crossword Free <Zap size={18} />
          </Button>

          <Button
            variant="secondary"
            onClick={() => {
              const el = document.getElementById('disciplines-section');
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
            style={{ padding: '0.85rem 1.5rem', fontSize: '1rem', fontWeight: '600' }}
          >
            Explore Puzzle Types <ChevronRight size={18} />
          </Button>
        </div>
      </header>

      {/* Logic Disciplines */}
      <section id="disciplines-section" style={{ marginBottom: '4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: '800', marginBottom: '0.5rem' }}>
            4 Interactive Puzzle Formats
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Pure deductive problem solving with touch-friendly boards, keyboard navigation, and live timers.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.35rem' }}>
          {/* Crossword Card */}
          <Card hoverEffect style={{ padding: '1.75rem', justifyContent: 'space-between' }}>
            <div>
              <div style={{
                width: '46px', height: '46px', borderRadius: '12px',
                background: 'color-mix(in srgb, var(--disc-crossword) 14%, transparent)',
                border: '1px solid color-mix(in srgb, var(--disc-crossword) 30%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem'
              }}>
                <Sparkles size={24} color="var(--disc-crossword)" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <span className="badge-disc badge-disc-crossword">Word Grid</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Across &amp; Down</span>
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.55rem', color: 'var(--text-primary)' }}>
                Interactive Crosswords
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.55, margin: 0 }}>
                Solve intersecting letter grids with highlighted clues, automatic directional advance, and instant grading.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => startPlaying('/arena/practice-crossword')}
              style={{ width: '100%', padding: '0.7rem', fontSize: '0.9rem', fontWeight: '700' }}
            >
              Solve Crossword <ChevronRight size={16} />
            </Button>
          </Card>

          {/* Sudoku Card */}
          <Card hoverEffect style={{ padding: '1.75rem', justifyContent: 'space-between' }}>
            <div>
              <div style={{
                width: '46px', height: '46px', borderRadius: '12px',
                background: 'var(--primary-glow)',
                border: '1px solid var(--border-focus)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem'
              }}>
                <Hash size={24} color="var(--primary-text)" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <span style={{ padding: '0.2rem 0.6rem', borderRadius: '12px', background: 'var(--primary-glow)', color: 'var(--primary-text)', fontSize: '0.75rem', fontWeight: '700' }}>Number Logic</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>9x9 Grids</span>
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.55rem', color: 'var(--text-primary)' }}>
                Sudoku Master
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.55, margin: 0 }}>
                Classic 9x9 number logic with candidate notes mode, undo history, conflict checking, and difficulty tiers.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => startPlaying('/arena/practice-sudoku-easy')}
              style={{ width: '100%', padding: '0.7rem', fontSize: '0.9rem', fontWeight: '700' }}
            >
              Play Sudoku <ChevronRight size={16} />
            </Button>
          </Card>

          {/* Nonogram Card */}
          <Card hoverEffect style={{ padding: '1.75rem', justifyContent: 'space-between' }}>
            <div>
              <div style={{
                width: '46px', height: '46px', borderRadius: '12px',
                background: 'color-mix(in srgb, var(--disc-puzzle) 14%, transparent)',
                border: '1px solid color-mix(in srgb, var(--disc-puzzle) 30%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem'
              }}>
                <Grid size={24} color="var(--disc-puzzle)" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <span className="badge-disc badge-disc-puzzle">Picross</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>5x5 to 15x15</span>
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.55rem', color: 'var(--text-primary)' }}>
                Nonograms
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.55, margin: 0 }}>
                Deduce hidden grid patterns using numeric row and column clues, with dedicated Fill and X-mark modes.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => startPlaying('/arena/practice-nonogram-5x5')}
              style={{ width: '100%', padding: '0.7rem', fontSize: '0.9rem', fontWeight: '700' }}
            >
              Solve Nonogram <ChevronRight size={16} />
            </Button>
          </Card>

          {/* Shikaku Card */}
          <Card hoverEffect style={{ padding: '1.75rem', justifyContent: 'space-between' }}>
            <div>
              <div style={{
                width: '46px', height: '46px', borderRadius: '12px',
                background: 'color-mix(in srgb, var(--disc-map) 14%, transparent)',
                border: '1px solid color-mix(in srgb, var(--disc-map) 30%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem'
              }}>
                <CheckSquare size={24} color="var(--disc-map)" />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <span className="badge-disc badge-disc-map">Spatial</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Rectangles</span>
              </div>
              <h3 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.55rem', color: 'var(--text-primary)' }}>
                Shikaku Area Grid
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.55, margin: 0 }}>
                Partition the grid into non-overlapping rectangles where each rectangle covers the exact area of its number clue.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => startPlaying('/arena/practice-shikaku-7x7')}
              style={{ width: '100%', padding: '0.7rem', fontSize: '0.9rem', fontWeight: '700' }}
            >
              Play Shikaku <ChevronRight size={16} />
            </Button>
          </Card>
        </div>
      </section>

      {/* Strategy Games */}
      <section style={{ marginBottom: '3.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: '800', marginBottom: '0.3rem' }}>
              Strategy Games
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', margin: 0 }}>
              Original barricade and route-control arenas with AI, local pass-and-play, and online multiplayer rooms.
            </p>
          </div>
          <Link to="/strategy" style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--disc-strategy)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
            Strategy Hub <ChevronRight size={15} />
          </Link>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem' }}>
          {[
            {
              key: 'pathlock',
              title: 'PATHLOCK',
              badge: '2-Player Race',
              boardLabel: '9×9 Board · 10 Walls Each',
              description: 'Duel across opposite edges on a 9×9 grid. Jump adjacent pawns and place 2-cell barricades while preserving an open path.',
              route: '/arena/practice-pathlock',
              localLabel: 'Local 2P',
              accent: 'var(--disc-strategy)',
              Icon: Compass
            },
            {
              key: 'crownlock',
              title: 'CROWNLOCK',
              badge: '4-Player Arena',
              boardLabel: '11×11 Board · Central Crown',
              description: 'Four challengers converge from all sides toward the center Crown. Defend routes with multi-player BFS checks and timed turns.',
              route: '/arena/practice-crownlock',
              localLabel: 'Local 4P',
              accent: 'var(--gold)',
              Icon: Crown
            }
          ].map(({ key, title, badge, boardLabel, description, route, localLabel, accent, Icon }) => (
            <Card key={key} hoverEffect style={{ padding: '1.75rem', justifyContent: 'space-between', gap: '1rem' }}>
              <div>
                <div style={{
                  width: '46px', height: '46px', borderRadius: '12px',
                  background: `color-mix(in srgb, ${accent} 14%, transparent)`,
                  border: `1px solid color-mix(in srgb, ${accent} 32%, transparent)`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem'
                }}>
                  <Icon size={24} color={accent} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                  <span style={{
                    padding: '0.2rem 0.6rem', borderRadius: '12px',
                    background: `color-mix(in srgb, ${accent} 16%, transparent)`,
                    color: accent, fontSize: '0.75rem', fontWeight: '700'
                  }}>
                    {badge}
                  </span>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{boardLabel}</span>
                </div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: '700', marginBottom: '0.55rem', color: 'var(--text-primary)' }}>
                  {title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.55, margin: 0 }}>
                  {description}
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                <Button
                  variant="primary"
                  onClick={() => navigate(route)}
                  style={{ width: '100%', padding: '0.7rem', fontSize: '0.9rem', fontWeight: '700' }}
                >
                  Play {title} <ChevronRight size={16} />
                </Button>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <Button variant="secondary" size="sm" onClick={() => navigate(`${route}?mode=bot`)} style={{ flex: 1 }}>
                    <Cpu size={13} /> vs AI
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => navigate(`${route}?mode=local`)} style={{ flex: 1 }}>
                    <Users size={13} /> {localLabel}
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => startPlaying(`${route}?mode=online`)} style={{ flex: 1 }}>
                    <Globe size={13} /> Online
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Competitive Solving Mechanics */}
      <section style={{
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        borderRadius: '16px',
        padding: '2.25rem 1.75rem',
        marginBottom: '4rem'
      }}>
        <div style={{ maxWidth: '800px', margin: '0 auto' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: '800', textAlign: 'center', marginBottom: '2rem' }}>
            Competitive Tournament Scoring System
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.35rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <CheckSquare size={22} color="var(--success)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', margin: '0 0 0.25rem 0' }}>Completion Accuracy</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0, lineHeight: 1.5 }}>
                  Earn credit for accurate crossword words, valid Sudoku digits, Nonogram tiles, and Shikaku partitions.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Zap size={22} color="var(--warning)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', margin: '0 0 0.25rem 0' }}>Speed Tie-Breaking</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0, lineHeight: 1.5 }}>
                  Fastest elapsed finish times break scoring ties on competitive tournament leaderboards.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Trophy size={22} color="var(--gold)" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', margin: '0 0 0.25rem 0' }}>Olympic Podiums</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0, lineHeight: 1.5 }}>
                  Instant tournament rankings awarding Gold, Silver, and Bronze podium placements.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section style={{ marginBottom: '4rem' }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: '800', textAlign: 'center', marginBottom: '2rem' }}>
          Frequently Asked Questions
        </h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '850px', margin: '0 auto' }}>
          {[
            {
              q: 'Can I play crosswords, Sudoku, and logic grids on phones or tablets?',
              a: 'Yes. All puzzle boards support touch interaction, responsive numpads/controls, and horizontal scrolling where large grids need breathing room.'
            },
            {
              q: 'Are these puzzles suitable for school competitions and clubs?',
              a: 'Yes. Organizers can configure custom Crossword, Sudoku, Nonogram, or Shikaku tournaments with live timers and instant standings.'
            },
            {
              q: 'What is a Nonogram and how do I solve it?',
              a: 'A Nonogram (Picross) is a picture logic puzzle where grid cells are filled or marked empty (X) according to the numeric run clues on each row and column.'
            },
            {
              q: 'Do I need an account to solve practice puzzles?',
              a: 'No account is required. Click any puzzle button to jump in immediately as a guest contestant.'
            }
          ].map((faq, idx) => (
            <Card key={idx} style={{ padding: '1.5rem' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: '0 0 0.45rem 0', color: 'var(--text-primary)' }}>
                {faq.q}
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.55, margin: 0 }}>
                {faq.a}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <div style={{
        textAlign: 'center',
        padding: '2.75rem 1.5rem',
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        borderRadius: '16px'
      }}>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: '800', marginBottom: '0.65rem' }}>
          Train Your Deduction &amp; Word Recall
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', maxWidth: '580px', margin: '0 auto 1.5rem auto' }}>
          Jump directly into interactive crosswords, Sudoku, Nonograms, or Shikaku right in your browser.
        </p>
        <Button
          variant="primary"
          onClick={() => startPlaying('/arena/practice-crossword')}
          style={{
            padding: '0.85rem 1.75rem',
            fontSize: '1rem',
            fontWeight: '700',
            backgroundColor: 'var(--disc-puzzle-solid)',
            borderColor: 'var(--disc-puzzle-solid)',
            color: '#FFFFFF'
          }}
        >
          Play Free Logic Puzzles <Zap size={18} />
        </Button>
      </div>

      {/* Schema.org Structured Data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          "name": "Omni Arena Crosswords, Sudoku & Logic Puzzles",
          "url": "https://omni-arena.vercel.app/puzzles",
          "applicationCategory": "GameApplication",
          "operatingSystem": "All modern web browsers",
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD"
          },
          "featureList": [
            "Interactive crossword puzzles with clue highlighting",
            "Sudoku 9x9 logic number grids with conflict detection",
            "Nonogram Picross picture deduction logic games",
            "Shikaku geometric rectangle partition challenges",
            "Timed competitive scoring and live Olympic podiums"
          ]
        })
      }} />
    </div>
  );
};

export default PuzzlesLanding;
