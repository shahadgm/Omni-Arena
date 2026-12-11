import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { toast } from '../components/ui/Toast';
import {
  Keyboard, Trophy, Zap, Shield, BarChart3, Clock, Languages, ChevronRight, Lock
} from 'lucide-react';
import { sessionService } from '../services/session';

const TypingLanding = () => {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  const startPlaying = async (targetPath = '/arena/practice-english?duration=1') => {
    if (starting) return;
    setStarting(true);
    try {
      const isLoggedIn = sessionService.isAuthenticated();
      if (!isLoggedIn) {
        const { authService } = await import('../services/db');
        const finalName = `Typist-${Math.floor(1000 + Math.random() * 9000)}`;
        await authService.setGuestContestant(finalName);
      }
      navigate(targetPath);
    } catch (err) {
      toast.error(err?.message || 'Unable to start practice session.');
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
        <span style={{ color: 'var(--disc-typing)', fontWeight: '600' }}>Speed Typing Arena</span>
      </nav>

      {/* Hero Section */}
      <header style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.4rem 1rem',
          borderRadius: '24px',
          background: 'color-mix(in srgb, var(--disc-typing) 12%, transparent)',
          border: '1px solid color-mix(in srgb, var(--disc-typing) 30%, transparent)',
          marginBottom: '1.25rem',
          color: 'var(--disc-typing)',
          fontSize: '0.85rem',
          fontWeight: '700',
          letterSpacing: '0.04em',
          textTransform: 'uppercase'
        }}>
          <Keyboard size={16} /> Omni Arena Typing Sprints
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(2rem, 5vw, 3.2rem)',
          fontWeight: '800',
          lineHeight: '1.15',
          marginBottom: '1rem',
          letterSpacing: '-0.02em'
        }}>
          Free Online <span style={{ color: 'var(--disc-typing)' }}>Speed Typing Competition</span> — Omni Arena
        </h1>

        <p style={{
          fontSize: '1.1rem',
          color: 'var(--text-secondary)',
          maxWidth: '720px',
          margin: '0 auto 2rem auto',
          lineHeight: 1.6
        }}>
          Race against the clock or live tournament opponents on the official Omni Arena platform. Built for English, Arabic, and Nastaliq Urdu with real-time Net WPM, anti-cheat telemetry, and Olympic podiums.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            onClick={() => startPlaying('/arena/practice-english?duration=1')}
            style={{
              padding: '0.85rem 1.75rem',
              fontSize: '1rem',
              fontWeight: '700',
              backgroundColor: 'var(--disc-typing-solid)',
              borderColor: 'var(--disc-typing-solid)',
              color: '#FFFFFF'
            }}
          >
            Start 60-Second Sprint <Zap size={18} />
          </Button>

          <Button
            variant="secondary"
            onClick={() => {
              const el = document.getElementById('benchmarks-section');
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
            style={{ padding: '0.85rem 1.5rem', fontSize: '1rem', fontWeight: '600' }}
          >
            WPM Benchmarks <ChevronRight size={18} />
          </Button>
        </div>
      </header>

      {/* Core Strengths */}
      <section style={{ marginBottom: '4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: '800', marginBottom: '0.5rem' }}>
            Built for Competitive Typing &amp; Classroom Drills
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Accurate WPM scoring, multilingual typography, and fair tournament monitoring.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.35rem' }}>
          {[
            {
              icon: <BarChart3 size={24} color="var(--disc-typing)" />,
              title: 'Live Net & Gross WPM Engine',
              desc: 'Calculates words per minute using the standard 5-character word formula with real-time error subtraction.'
            },
            {
              icon: <Languages size={24} color="var(--disc-quiz)" />,
              title: 'English, Arabic & Nastaliq Urdu',
              desc: 'Multilingual support with right-to-left text alignment, Nastaliq typography, and curated native passages.'
            },
            {
              icon: <Shield size={24} color="var(--success)" />,
              title: 'Anti-Cheat Telemetry Guard',
              desc: 'Monitors window blur, tab switching, and clipboard paste events during live tournaments.'
            },
            {
              icon: <Trophy size={24} color="var(--gold)" />,
              title: 'Real-Time Olympic Podiums',
              desc: 'Leaderboards rank finishers by Net WPM, accuracy, and completion progress with instant medal awards.'
            },
            {
              icon: <Lock size={24} color="var(--primary-text)" />,
              title: 'Private 6-Character Room Codes',
              desc: 'Organizers can create private tournaments with a 6-character alphanumeric room code for quick classroom entry.'
            },
            {
              icon: <Clock size={24} color="var(--disc-typing)" />,
              title: 'Flexible Practice Durations',
              desc: 'Choose 1m, 2m, 5m, 10m, 15m, or 30m drills, or run an untimed free-pace typing session.'
            }
          ].map((item, idx) => (
            <Card key={idx} hoverEffect style={{ padding: '1.65rem', height: '100%' }}>
              <div style={{
                width: '46px',
                height: '46px',
                borderRadius: '12px',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {item.icon}
              </div>
              <h3 style={{ fontSize: '1.12rem', fontWeight: '700', margin: 0, color: 'var(--text-primary)' }}>
                {item.title}
              </h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.55, margin: 0 }}>
                {item.desc}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* Multilingual Corpus Section */}
      <section style={{ marginBottom: '4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: '800', marginBottom: '0.5rem' }}>
            Multilingual Typing Arenas
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Pick a language arena to jump straight into a 60-second sprint.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.35rem' }}>
          <Card hoverEffect style={{ padding: '1.65rem', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <span className="badge-disc badge-disc-typing">EN</span>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>English Speed Drills</h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>QWERTY, Dvorak &amp; Colemak</span>
                </div>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6, margin: 0 }}>
                Curated English prose, punctuation drills, and multi-paragraph speed passages.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => startPlaying('/arena/practice-english?duration=1')}
              style={{ width: '100%', padding: '0.65rem', fontSize: '0.9rem', fontWeight: '700' }}
            >
              Start English Sprint <ChevronRight size={16} />
            </Button>
          </Card>

          <Card hoverEffect style={{ padding: '1.65rem', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <span className="badge-disc badge-disc-typing">AR</span>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>Arabic Speed Sprints</h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>العربية الفصحى والكلاسيكية</span>
                </div>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6, margin: 0 }}>
                Native right-to-left typography and classical Arabic text corpuses for precision speed drills.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => startPlaying('/arena/practice-arabic?duration=1')}
              style={{ width: '100%', padding: '0.65rem', fontSize: '0.9rem', fontWeight: '700' }}
            >
              Start Arabic Sprint <ChevronRight size={16} />
            </Button>
          </Card>

          <Card hoverEffect style={{ padding: '1.65rem', justifyContent: 'space-between' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <span className="badge-disc badge-disc-typing">UR</span>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>Nastaliq Urdu Drills</h3>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>اردو نستعلیق اسپیڈ ٹیسٹ</span>
                </div>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6, margin: 0 }}>
                Nastaliq Urdu script rendering and curated literary passages for competitive speed events.
              </p>
            </div>
            <Button
              variant="secondary"
              onClick={() => startPlaying('/arena/practice-urdu?duration=1')}
              style={{ width: '100%', padding: '0.65rem', fontSize: '0.9rem', fontWeight: '700' }}
            >
              Start Urdu Sprint <ChevronRight size={16} />
            </Button>
          </Card>
        </div>
      </section>

      {/* Typing Speed Benchmarks Table */}
      <section id="benchmarks-section" style={{ marginBottom: '4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: '800', marginBottom: '0.5rem' }}>
            Typing Speed Tiers &amp; WPM Benchmarks
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Reference WPM benchmarks used to evaluate competitive typing rounds.
          </p>
        </div>

        <div style={{ overflowX: 'auto', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '12px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem', minWidth: '520px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
                <th style={{ padding: '1rem 1.25rem', color: 'var(--text-primary)', fontWeight: '700' }}>Tier Rank</th>
                <th style={{ padding: '1rem 1.25rem', color: 'var(--text-primary)', fontWeight: '700' }}>WPM Range</th>
                <th style={{ padding: '1rem 1.25rem', color: 'var(--text-primary)', fontWeight: '700' }}>Accuracy Goal</th>
                <th style={{ padding: '1rem 1.25rem', color: 'var(--text-primary)', fontWeight: '700' }}>Skill Classification</th>
              </tr>
            </thead>
            <tbody>
              {[
                { rank: 'Grandmaster', wpm: '110+ WPM', acc: '98%+', desc: 'Elite competitive tournament speed.' },
                { rank: 'Master Typist', wpm: '85 - 109 WPM', acc: '96%+', desc: 'Professional transcription & programmer speed.' },
                { rank: 'Advanced Pro', wpm: '65 - 84 WPM', acc: '95%+', desc: 'Fast, fluent touch typing.' },
                { rank: 'Intermediate', wpm: '45 - 64 WPM', acc: '92%+', desc: 'Consistent classroom and everyday speed.' },
                { rank: 'Novice Learner', wpm: '20 - 44 WPM', acc: '90%+', desc: 'Building muscle memory and finger positioning.' }
              ].map((tier, idx) => (
                <tr key={idx} style={{ borderBottom: idx < 4 ? '1px solid var(--border)' : 'none' }}>
                  <td style={{ padding: '0.95rem 1.25rem', fontWeight: '700', color: 'var(--text-primary)' }}>{tier.rank}</td>
                  <td className="font-mono-numbers" style={{ padding: '0.95rem 1.25rem', color: 'var(--disc-typing)', fontWeight: '700' }}>{tier.wpm}</td>
                  <td className="font-mono-numbers" style={{ padding: '0.95rem 1.25rem', color: 'var(--success)' }}>{tier.acc}</td>
                  <td style={{ padding: '0.95rem 1.25rem', color: 'var(--text-secondary)' }}>{tier.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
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
              q: 'How does Omni Arena calculate WPM (Words Per Minute)?',
              a: 'Net WPM is calculated using the standard 5-character word formula: ((Characters Typed - Uncorrected Errors) / 5) divided by Elapsed Minutes.'
            },
            {
              q: 'Can I practice typing without signing up or downloading software?',
              a: 'Yes. Omni Arena runs directly in your browser. Click any practice button to enter immediately as a guest contestant.'
            },
            {
              q: 'How does the anti-cheat system work in live typing tournaments?',
              a: 'Live tournaments monitor window blur events, tab switches, and clipboard paste blocks to keep leaderboards fair.'
            },
            {
              q: 'How do I host a private typing tournament for my students or team?',
              a: 'Sign in with a free account, open Host Tournament, select Typing Sprint, configure duration or custom text, and share the generated 6-character room code.'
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
          Ready to Test Your Keystroke Speed?
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', maxWidth: '580px', margin: '0 auto 1.5rem auto' }}>
          Start a 60-second sprint or check the practice leaderboard to compare your Net WPM.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            onClick={() => startPlaying('/arena/practice-english?duration=1')}
            style={{
              padding: '0.85rem 1.75rem',
              fontSize: '1rem',
              fontWeight: '700',
              backgroundColor: 'var(--disc-typing-solid)',
              borderColor: 'var(--disc-typing-solid)',
              color: '#FFFFFF'
            }}
          >
            Play Free Typing Sprint <Zap size={18} />
          </Button>
          <Link to="/leaderboard/practice-english" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>
            <Trophy size={16} color="var(--gold)" /> Practice Standings
          </Link>
          <Link to="/guides#typing-blind" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>
            Blind Typing Exam Guide
          </Link>
          <Link to="/compare" className="btn-ui btn-ui-ghost" style={{ textDecoration: 'none', border: '1px solid var(--border)' }}>
            Compare vs Monkeytype
          </Link>
        </div>
      </div>

      {/* Schema.org Structured Data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          "name": "Omni Arena Speed Typing Competition",
          "url": "https://omni-arena.vercel.app/typing",
          "applicationCategory": "GameApplication",
          "operatingSystem": "All modern web browsers",
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD"
          },
          "featureList": [
            "Live speed typing sprints",
            "Blind Typing Exams with printed passage secrecy and server alignment scoring",
            "Multilingual typing in English, Arabic, and Nastaliq Urdu",
            "Standardized Net WPM and accuracy metrics calculation",
            "Anti-cheat telemetry with tab-switch guard",
            "Live Olympic podiums and instant medal rankings"
          ]
        })
      }} />
    </div>
  );
};

export default TypingLanding;
