import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { toast } from '../components/ui/Toast';
import {
  MapPin, Globe, Compass, Mountain, Waves, Sun, Trees,
  Landmark, Trophy, ChevronRight, Zap, Shield, Eye
} from 'lucide-react';
import { sessionService } from '../services/session';

const GeographyLanding = () => {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  const startPlaying = async (targetPath = '/arena/practice-map') => {
    if (starting) return;
    setStarting(true);
    try {
      const isLoggedIn = sessionService.isAuthenticated();
      if (!isLoggedIn) {
        const { authService } = await import('../services/db');
        const finalName = `Explorer-${Math.floor(1000 + Math.random() * 9000)}`;
        await authService.setGuestContestant(finalName);
      }
      navigate(targetPath);
    } catch (err) {
      toast.error(err?.message || 'Unable to start map session.');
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
        <span style={{ color: 'var(--disc-map)', fontWeight: '600' }}>Geography Map Arena</span>
      </nav>

      {/* Hero Section */}
      <header style={{ textAlign: 'center', marginBottom: '3.5rem' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.4rem 1rem',
          borderRadius: '24px',
          background: 'color-mix(in srgb, var(--disc-map) 12%, transparent)',
          border: '1px solid color-mix(in srgb, var(--disc-map) 30%, transparent)',
          marginBottom: '1.25rem',
          color: 'var(--disc-map)',
          fontSize: '0.85rem',
          fontWeight: '700',
          letterSpacing: '0.04em',
          textTransform: 'uppercase'
        }}>
          <MapPin size={16} /> Omni Arena Interactive Vector Maps
        </div>

        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(2rem, 5vw, 3.2rem)',
          fontWeight: '800',
          lineHeight: '1.15',
          marginBottom: '1rem',
          letterSpacing: '-0.02em'
        }}>
          India &amp; World Map <span style={{ color: 'var(--disc-map)' }}>Geography Quiz</span> — Omni Arena
        </h1>

        <p style={{
          fontSize: '1.1rem',
          color: 'var(--text-secondary)',
          maxWidth: '720px',
          margin: '0 auto 2rem auto',
          lineHeight: 1.6
        }}>
          Sharpen your geographical precision on the official Omni Arena platform with unlabeled vector maps. Identify all 28 Indian States &amp; 8 Union Territories, 60 major Indian cities, 60 heritage landmarks, 176 countries &amp; territories, and major global landforms.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            onClick={() => startPlaying('/arena/practice-map')}
            style={{
              padding: '0.85rem 1.75rem',
              fontSize: '1rem',
              fontWeight: '700',
              backgroundColor: 'var(--disc-map-solid)',
              borderColor: 'var(--disc-map-solid)',
              color: '#FFFFFF'
            }}
          >
            Launch Map Arena <Zap size={18} />
          </Button>

          <Button
            variant="secondary"
            onClick={() => {
              const el = document.getElementById('categories-section');
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
            style={{ padding: '0.85rem 1.5rem', fontSize: '1rem', fontWeight: '600' }}
          >
            Explore Map Topics <ChevronRight size={18} />
          </Button>
        </div>
      </header>

      {/* Feature Highlights Grid */}
      <section style={{ marginBottom: '4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: '800', marginBottom: '0.5rem' }}>
            Designed for Competitive Map Mastery
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Clean vector SVG basemaps built for classroom geography competitions and solo study.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1.35rem' }}>
          {[
            {
              icon: <Eye size={24} color="var(--disc-map)" />,
              title: 'Zero-Spoiler Unlabeled Basemap',
              desc: 'Place names stay hidden while you zoom and pan so every challenge tests genuine spatial recall.'
            },
            {
              icon: <MapPin size={24} color="var(--disc-map)" />,
              title: 'Dual Gameplay Modes',
              desc: 'Switch between "Find on Map" clicking challenges and side-by-side "Name the Place" identification quizzes.'
            },
            {
              icon: <Compass size={24} color="var(--disc-map)" />,
              title: 'Smooth D3 Vector Zoom & Pan',
              desc: 'Scroll, pinch, and drag smoothly across TopoJSON borders and coordinate pins with instant feedback.'
            },
            {
              icon: <Trophy size={24} color="var(--gold)" />,
              title: 'Live Olympic Podiums',
              desc: 'Join geography tournaments and track accuracy and speed on the live podium leaderboard.'
            },
            {
              icon: <Shield size={24} color="var(--success)" />,
              title: 'Classroom & Anti-Cheat Ready',
              desc: 'Organizers can create private events with 6-character room codes, custom map sets, and tab-switch telemetry.'
            },
            {
              icon: <Globe size={24} color="var(--disc-map)" />,
              title: 'India & Global Coverage',
              desc: 'Dedicated India states, cities, and landmark maps alongside world countries and physical geography regions.'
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

      {/* Map Categories Showcase Section */}
      <section id="categories-section" style={{ marginBottom: '4rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: '800', marginBottom: '0.5rem' }}>
            All 9 Geography Datasets
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Launch any map category directly in Practice Mode.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
          {[
            {
              id: 'india-states',
              icon: <MapPin size={22} color="var(--disc-map)" />,
              title: 'India: States & Union Territories',
              count: '36 Regions',
              desc: 'All 28 Indian States and 8 Union Territories with interactive political borders.'
            },
            {
              id: 'india-cities',
              icon: <Landmark size={22} color="var(--disc-crossword)" />,
              title: 'India: Major Cities',
              count: '60 Cities',
              desc: 'Locate major cities across India including Delhi, Mumbai, Bengaluru, Hyderabad, Kolkata, Chennai, and Jaipur.'
            },
            {
              id: 'india-tourist-places',
              icon: <Landmark size={22} color="var(--disc-puzzle)" />,
              title: 'India: Tourist & Heritage Sites',
              count: '60 Landmarks',
              desc: 'Famous heritage destinations including Taj Mahal, Hawa Mahal, Ajanta Caves, Golden Temple, and Hampi.'
            },
            {
              id: 'countries',
              icon: <Globe size={22} color="var(--primary-text)" />,
              title: 'Countries & Territories of the World',
              count: '176 Countries',
              desc: 'Identify sovereign nation borders across Europe, Asia, Africa, Oceania, and the Americas.'
            },
            {
              id: 'oceans',
              icon: <Waves size={22} color="var(--disc-typing)" />,
              title: 'Oceans, Seas & Bays',
              count: 'Physical Water Bodies',
              desc: 'Arabian Sea, Bay of Bengal, Mediterranean, Caspian Sea, Indian Ocean, and major marine basins.'
            },
            {
              id: 'mountains',
              icon: <Mountain size={22} color="var(--disc-quiz)" />,
              title: 'Mountain Ranges & Peaks',
              count: 'Global Ranges',
              desc: 'Himalayas, Western Ghats, Eastern Ghats, Karakoram, Alps, Andes, Rockies, and Urals.'
            },
            {
              id: 'deserts',
              icon: <Sun size={22} color="var(--warning)" />,
              title: 'Deserts of the World',
              count: 'Arid Regions',
              desc: 'Thar Desert, Sahara, Arabian, Gobi, Atacama, and Kalahari regions.'
            },
            {
              id: 'grasslands',
              icon: <Trees size={22} color="var(--disc-map)" />,
              title: 'Grasslands & Plains',
              count: '13 Regions',
              desc: 'Indo-Gangetic Plain, Great Plains, Pampas, Steppes, Prairies, and Savannas.'
            },
            {
              id: 'plateaus',
              icon: <Compass size={22} color="var(--disc-crossword)" />,
              title: 'Plateaus & Basins',
              count: '31 Regions',
              desc: 'Deccan Plateau, Tibetan Plateau, Malwa Plateau, Colorado Plateau, and major basins.'
            }
          ].map((cat, idx) => (
            <Card key={idx} hoverEffect style={{ padding: '1.5rem', justifyContent: 'space-between', height: '100%' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '10px',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {cat.icon}
                  </div>
                  <span style={{
                    fontSize: '0.75rem',
                    fontWeight: '700',
                    padding: '0.2rem 0.6rem',
                    borderRadius: '12px',
                    background: 'var(--surface-2)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border)'
                  }}>
                    {cat.count}
                  </span>
                </div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-primary)' }}>
                  {cat.title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', lineHeight: 1.5, margin: 0 }}>
                  {cat.desc}
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => startPlaying(`/arena/practice-map?category=${cat.id}`)}
                style={{ width: '100%', padding: '0.55rem', fontSize: '0.85rem', fontWeight: '700' }}
              >
                Play This Category <ChevronRight size={14} />
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section style={{
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        borderRadius: '16px',
        padding: '2.25rem 1.75rem',
        marginBottom: '4rem'
      }}>
        <div style={{ maxWidth: '800px', margin: '0 auto' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: '800', textAlign: 'center', marginBottom: '2rem' }}>
            How to Play Omni Arena Geography Match
          </h2>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
            {[
              { num: 1, title: 'Read the Challenge Prompt', desc: 'Follow prompts such as "Find this state: Chhattisgarh" or switch to Name the Place to identify the highlighted region.' },
              { num: 2, title: 'Zoom, Pan & Select on the Map', desc: 'Use mouse wheel, touch pinch, or on-screen zoom controls to inspect the unlabeled vector map and click the matching region or pin.' },
              { num: 3, title: 'Review Accuracy & Completion Time', desc: 'Track correct answers, instant visual highlights when reviewing, and tournament podium rankings.' }
            ].map((step) => (
              <div key={step.num} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--disc-map-solid)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', flexShrink: 0 }}>
                  {step.num}
                </div>
                <div>
                  <h3 style={{ fontSize: '1.08rem', fontWeight: '700', margin: '0 0 0.25rem 0' }}>{step.title}</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0, lineHeight: 1.5 }}>{step.desc}</p>
                </div>
              </div>
            ))}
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
              q: 'Is the Omni Arena Geography Map Quiz completely free?',
              a: 'Yes, Omni Arena Geography is free to play directly in any modern browser without downloads or subscriptions.'
            },
            {
              q: 'Does Omni Arena include Indian states, union territories, and cities?',
              a: 'Yes. It includes all 28 Indian States and 8 Union Territories, 60 major Indian cities, and 60 heritage landmarks.'
            },
            {
              q: 'Can teachers or organizers host private geography tournaments?',
              a: 'Yes. Organizers can build custom map question sets or select curated categories and share a generated 6-character room code.'
            },
            {
              q: 'How does Omni Arena prevent map spoilers?',
              a: 'Vector SVG basemaps render boundaries cleanly without text labels, and live tournaments enforce anti-cheat window-blur checks.'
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
          Ready to Test Your Geography Knowledge?
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', maxWidth: '580px', margin: '0 auto 1.5rem auto' }}>
          Launch an unlabeled vector map quiz now in Find on Map or Name the Place mode.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Button
            variant="primary"
            onClick={() => startPlaying('/arena/practice-map')}
            style={{
              padding: '0.85rem 1.75rem',
              fontSize: '1rem',
              fontWeight: '700',
              backgroundColor: 'var(--disc-map-solid)',
              borderColor: 'var(--disc-map-solid)',
              color: '#FFFFFF'
            }}
          >
            Play Free Map Quiz Now <Zap size={18} />
          </Button>
          <Link to="/guides#geography" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>
            Map Quiz Guide
          </Link>
          <Link to="/compare" className="btn-ui btn-ui-ghost" style={{ textDecoration: 'none', border: '1px solid var(--border)' }}>
            Compare vs Seterra &amp; GeoGuessr
          </Link>
        </div>
      </div>

      {/* Schema.org Structured Data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebApplication",
          "name": "Omni Arena Geography Map Quiz",
          "url": "https://omni-arena.vercel.app/geography",
          "applicationCategory": "EducationalApplication, GameApplication",
          "operatingSystem": "All modern web browsers",
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD"
          },
          "educationalLevel": "Beginner to Advanced",
          "learningResourceType": "Interactive Map Quiz Game",
          "about": [
            "India States and Union Territories",
            "Indian Cities and Monuments",
            "World Countries and Territories",
            "Physical Geography and Landforms"
          ]
        })
      }} />
    </div>
  );
};

export default GeographyLanding;
