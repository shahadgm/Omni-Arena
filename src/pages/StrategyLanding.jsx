import React from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { Crown, Shield, Cpu, Users, Globe, Compass, ChevronRight, Zap } from 'lucide-react';

const StrategyLanding = () => {
  const navigate = useNavigate();

  const launchStrategy = (path) => {
    navigate(path);
  };

  return (
    <div className="container" style={{ maxWidth: '1100px', margin: '0 auto', padding: '2rem 1rem 3.5rem' }}>
      <nav aria-label="Breadcrumb" style={{ marginBottom: '1.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
        <Link to="/" style={{ color: 'var(--text-secondary)', textDecoration: 'none' }}>Omni Arena Home</Link>
        <span style={{ margin: '0 0.5rem' }}>/</span>
        <span style={{ color: 'var(--disc-strategy)', fontWeight: '600' }}>Tactical Strategy Boards</span>
      </nav>

      <header style={{ textAlign: 'center', marginBottom: '3rem' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.4rem 1rem',
          borderRadius: '24px',
          background: 'color-mix(in srgb, var(--disc-strategy) 12%, transparent)',
          border: '1px solid color-mix(in srgb, var(--disc-strategy) 30%, transparent)',
          marginBottom: '1.25rem',
          color: 'var(--disc-strategy)',
          fontSize: '0.85rem',
          fontWeight: '700',
          letterSpacing: '0.04em',
          textTransform: 'uppercase'
        }}>
          <Compass size={16} /> Original Tactical Board Engines
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(2rem, 5vw, 3.15rem)',
          fontWeight: '800',
          lineHeight: 1.15,
          marginBottom: '1rem',
          letterSpacing: '-0.02em'
        }}>
          <span style={{ color: 'var(--disc-strategy)' }}>PATHLOCK</span> &amp; <span style={{ color: 'var(--gold)' }}>CROWNLOCK</span> Strategy Arenas
        </h1>

        <p style={{
          fontSize: '1.08rem',
          color: 'var(--text-secondary)',
          maxWidth: '720px',
          margin: '0 auto 1.75rem',
          lineHeight: 1.6
        }}>
          Outmaneuver opponents on precision barricade grids. Every move validates shortest-path BFS reachability so no player is ever illegally sealed in. Play solo against tactical AI, pass-and-play locally, or host live online rooms.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <Button
            type="button"
            variant="primary"
            onClick={() => launchStrategy('/arena/practice-pathlock?mode=bot')}
            style={{
              padding: '0.85rem 1.65rem',
              fontWeight: '700',
              backgroundColor: 'var(--disc-strategy-solid)',
              borderColor: 'var(--disc-strategy-solid)',
              color: '#ffffff'
            }}
          >
            Play PATHLOCK (2P) <Zap size={17} />
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => launchStrategy('/arena/practice-crownlock?mode=bot')}
            style={{ padding: '0.85rem 1.65rem', fontWeight: '700' }}
          >
            Play CROWNLOCK (4P) <Crown size={17} />
          </Button>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.5rem', marginBottom: '2.5rem' }}>
        <Card className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-disc-strategy">9×9 · 2 PLAYERS</span>
            <Shield size={22} color="var(--disc-strategy)" />
          </div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: '800', margin: 0 }}>
            PATHLOCK
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.93rem', lineHeight: 1.6, margin: 0 }}>
            Duel on a 9×9 grid starting from opposite edges. Advance step by step, leap straight or diagonally around blocked pawns, and spend your 10 barricades to force detours without ever cutting off a valid route.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: 'auto', paddingTop: '0.5rem' }}>
            <Button type="button" size="sm" variant="primary" onClick={() => launchStrategy('/arena/practice-pathlock?mode=bot')}>
              <Cpu size={14} /> Vs AI
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => launchStrategy('/arena/practice-pathlock?mode=local')}>
              <Users size={14} /> Local 2P
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => launchStrategy('/arena/practice-pathlock?mode=online')}>
              <Globe size={14} /> Online Room
            </Button>
          </div>
        </Card>

        <Card className="glass-panel" style={{ padding: '1.75rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-warning">11×11 · 4 PLAYERS</span>
            <Crown size={22} color="var(--gold)" />
          </div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: '800', margin: 0 }}>
            CROWNLOCK
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.93rem', lineHeight: 1.6, margin: 0 }}>
            Red, Blue, Yellow, and Green deploy from all four edge centers toward the single central Crown square. Every wall placement verifies paths for all active contenders, with real-time turn clocks and graceful elimination handling.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: 'auto', paddingTop: '0.5rem' }}>
            <Button type="button" size="sm" variant="primary" onClick={() => launchStrategy('/arena/practice-crownlock?mode=bot')}>
              <Cpu size={14} /> Vs 3 AI
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => launchStrategy('/arena/practice-crownlock?mode=local')}>
              <Users size={14} /> Local 4P
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => launchStrategy('/arena/practice-crownlock?mode=online')}>
              <Globe size={14} /> Online Room
            </Button>
          </div>
        </Card>
      </div>

      <Card className="glass-panel" style={{ padding: '1.5rem 1.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: '800', margin: '0 0 0.25rem' }}>
              Competing in an Official Tournament?
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
              Open the Student Dashboard to join active scheduled PATHLOCK and CROWNLOCK brackets or review standings on the Leaderboard.
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={() => navigate('/dashboard')}>
            Go to Dashboard <ChevronRight size={15} />
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default StrategyLanding;
