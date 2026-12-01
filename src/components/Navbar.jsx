import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { sessionService, SESSION_EVENT } from '../services/session';
import soundEngine from '../utils/soundEffects';
import { Keyboard, LogOut, Shield, Sun, Moon, PlusCircle, Trophy, User, Menu, X, Clock, MessageSquare, Volume2, VolumeX, MapPin, Grid, Award } from 'lucide-react';

const Navbar = ({ theme, toggleTheme }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(() => soundEngine.isMuted());
  const [, setSessionTick] = useState(0);

  useEffect(() => {
    const onSession = () => setSessionTick(t => t + 1);
    window.addEventListener(SESSION_EVENT, onSession);
    return () => window.removeEventListener(SESSION_EVENT, onSession);
  }, []);

  useEffect(() => {
    return soundEngine.subscribe(setIsMuted);
  }, []);

  const isAdmin = sessionService.isAdmin();
  const isGuest = sessionService.isGuest();
  const currentUser = sessionService.getCurrentUser();
  const isAuthenticated = sessionService.isAuthenticated();
  const rawDisplayName = currentUser?.displayName || localStorage.getItem('displayName') || currentUser?.username || localStorage.getItem('studentId');
  const displayName = rawDisplayName
    ? rawDisplayName.replace(/^guest:/, '').replace(/_[a-f0-9]{6,16}$/i, '').replace(/_[a-z0-9]{5,8}$/, '')
    : 'Contestant';

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Close mobile menu on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const handleLogout = () => {
    sessionService.logout();
    setMobileMenuOpen(false);
    navigate('/');
  };

  const navStyle = {
    padding: '0 1.25rem',
    height: '64px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: 'var(--surface)',
    borderBottom: '1px solid var(--border)',
    position: 'sticky',
    top: 0,
    zIndex: 100,
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
  };

  const logoStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.65rem',
    textDecoration: 'none',
    color: 'var(--text-primary)',
    fontWeight: '700',
    fontSize: '1.2rem',
    flexShrink: 0
  };

  const linkItemStyle = {
    textDecoration: 'none',
    color: 'var(--text-secondary)',
    fontWeight: '500',
    transition: 'color 0.2s',
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
    fontSize: '0.9rem',
    whiteSpace: 'nowrap'
  };

  const mobileLinkItemStyle = {
    textDecoration: 'none',
    color: 'var(--text-primary)',
    fontWeight: '600',
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.75rem 1rem',
    borderRadius: '8px',
    background: 'var(--surface-2)',
    border: '1px solid var(--border)',
    fontSize: '0.95rem',
    transition: 'background-color 0.15s ease, border-color 0.15s ease',
  };

  const logoLink = '/';

  return (
    <>
      <nav style={navStyle} aria-label="Main navigation">
        <Link to={logoLink} style={logoStyle} title="Omni Arena — Official Website" aria-label="Omni Arena Homepage">
          <div style={{ padding: '0.45rem', background: 'var(--primary-solid)', borderRadius: '8px', display: 'flex' }}>
            <Keyboard size={20} color="white" />
          </div>
          <span className="text-gradient">Omni Arena</span>
        </Link>
        
        {/* Desktop Links */}
        <div className="desktop-nav-links" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <button 
            type="button"
            className="theme-toggle-btn"
            onClick={toggleTheme}
            style={{
              background: 'none', border: 'none', color: 'var(--text-primary)',
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem',
              padding: '0.5rem', borderRadius: '50%'
            }}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
          </button>

          <button 
            type="button"
            onClick={() => soundEngine.toggleMute()}
            style={{
              background: 'none', border: 'none', color: isMuted ? 'var(--text-tertiary)' : 'var(--primary)',
              cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem',
              padding: '0.5rem', borderRadius: '50%',
              transition: 'color 0.15s ease'
            }}
            aria-label={isMuted ? 'Unmute game sounds' : 'Mute game sounds'}
            title={isMuted ? 'Unmute game sounds' : 'Mute game sounds'}
          >
            {isMuted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>

          {/* Quick Arena Navigation Links */}
          <Link to="/geography" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--disc-map)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
            <MapPin size={15} /> Geography
          </Link>
          <Link to="/typing" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--disc-typing)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
            <Keyboard size={15} /> Typing
          </Link>
          <Link to="/puzzles" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--disc-puzzle)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
            <Grid size={15} /> Puzzles
          </Link>

          {isAuthenticated ? (
            <>
              <Link to="/dashboard" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--primary-text)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                <Trophy size={15} /> Tournaments
              </Link>

              <Link to="/leaderboard" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--gold)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                <Award size={15} /> Standings
              </Link>
              
              {isAdmin && (
                <Link to="/tournament/create" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--primary-text)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                  <PlusCircle size={15} /> Create
                </Link>
              )}

              {!isGuest && (
                <Link to="/history" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--primary-text)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                  <Clock size={15} /> History
                </Link>
              )}

              <Link to="/feedback" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--primary-text)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                <MessageSquare size={15} /> Feedback
              </Link>

              {isAdmin && (
                <Link to="/admin/dashboard" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--primary-text)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                  <Shield size={15} /> Admin
                </Link>
              )}

              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.4rem', 
                background: 'var(--surface-2)', 
                padding: '0.3rem 0.65rem', 
                borderRadius: '20px',
                border: '1px solid var(--border)',
                fontSize: '0.825rem',
                color: 'var(--text-primary)',
                whiteSpace: 'nowrap'
              }}>
                <User size={13} color="var(--primary-text)" />
                <span style={{ fontWeight: '600', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayName}</span>
                {isAdmin ? (
                  <span style={{ fontSize: '0.625rem', padding: '0.1rem 0.35rem', background: 'var(--primary-solid)', color: '#fff', borderRadius: '4px', fontWeight: '700' }}>
                    ADMIN
                  </span>
                ) : isGuest ? (
                  <span style={{ fontSize: '0.625rem', padding: '0.1rem 0.35rem', background: 'var(--surface)', color: 'var(--text-secondary)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: '700' }}>
                    GUEST
                  </span>
                ) : (
                  <span style={{ fontSize: '0.625rem', padding: '0.1rem 0.35rem', background: 'rgba(16, 185, 129, 0.16)', color: 'var(--success)', borderRadius: '4px', fontWeight: '700' }}>
                    MEMBER
                  </span>
                )}
              </div>

              <button 
                type="button"
                onClick={handleLogout}
                style={{
                  background: 'none', border: 'none', color: 'var(--danger)', 
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem',
                  fontWeight: '600', fontSize: '0.875rem', fontFamily: 'inherit', whiteSpace: 'nowrap'
                }}
                title={isGuest ? "Exit guest session" : "Log out of account"}
              >
                <LogOut size={15} /> {isGuest ? 'Exit' : 'Logout'}
              </button>
            </>
          ) : (
            <>
              <Link to="/leaderboard" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--gold)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                <Award size={15} /> Standings
              </Link>
              <Link to="/feedback" style={linkItemStyle} onMouseOver={e => e.currentTarget.style.color = 'var(--primary-text)'} onMouseOut={e => e.currentTarget.style.color = 'var(--text-secondary)'}>
                <MessageSquare size={15} /> Feedback
              </Link>
              <Link to="/" className="btn-ui btn-ui-primary" style={{ padding: '0.45rem 0.9rem', fontSize: '0.85rem', textDecoration: 'none' }}>
                Enter Arena
              </Link>
            </>
          )}

          {/* Hamburger toggle for small screens */}
          <button
            type="button"
            className="mobile-menu-toggle"
            onClick={() => setMobileMenuOpen(prev => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="omni-mobile-nav"
            style={{
              display: 'none',
              background: 'none',
              border: 'none',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              padding: '0.35rem',
              borderRadius: '6px'
            }}
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </nav>

      {/* Mobile Menu Backdrop & Scrollable Dropdown */}
      {mobileMenuOpen && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            style={{
              position: 'fixed',
              top: '64px',
              left: 0,
              right: 0,
              bottom: 0,
              background: 'rgba(0, 0, 0, 0.45)',
              zIndex: 98
            }}
          />
          <div
            id="omni-mobile-nav"
            style={{
              position: 'fixed',
              top: '64px',
              left: 0,
              right: 0,
              maxHeight: 'calc(100vh - 64px)',
              overflowY: 'auto',
              background: 'var(--surface)',
              borderBottom: '1px solid var(--border)',
              padding: '1.15rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
              zIndex: 99,
              boxShadow: 'var(--shadow-lg)'
            }}
          >
            {/* Main Disciplines (Mobile) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
              <Link to="/geography" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                <MapPin size={18} color="var(--disc-map)" /> Geography Arena
              </Link>
              <Link to="/typing" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                <Keyboard size={18} color="var(--disc-typing)" /> Speed Typing
              </Link>
              <Link to="/puzzles" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                <Grid size={18} color="var(--disc-puzzle)" /> Logic &amp; Crosswords
              </Link>
            </div>

            {isAuthenticated ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0', borderBottom: '1px solid var(--border)', marginBottom: '0.25rem' }}>
                  <User size={18} color="var(--primary-text)" />
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{displayName}</span>
                  {isAdmin ? (
                    <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: 'var(--primary-solid)', color: 'white', borderRadius: '4px', fontWeight: 'bold' }}>ADMIN</span>
                  ) : isGuest ? (
                    <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: 'var(--surface-2)', color: 'var(--text-secondary)', border: '1px solid var(--border)', borderRadius: '4px', fontWeight: '700' }}>GUEST</span>
                  ) : (
                    <span style={{ fontSize: '0.65rem', padding: '0.1rem 0.35rem', background: 'rgba(16, 185, 129, 0.2)', color: 'var(--success)', borderRadius: '4px', fontWeight: '700' }}>MEMBER</span>
                  )}
                </div>

                <Link to="/dashboard" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                  <Trophy size={18} color="var(--primary-text)" /> Tournaments
                </Link>
                <Link to="/leaderboard" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                  <Award size={18} color="var(--gold)" /> Standings &amp; Leaderboards
                </Link>
                {isAdmin && (
                  <Link to="/tournament/create" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                    <PlusCircle size={18} color="var(--primary-text)" /> Create Tournament
                  </Link>
                )}
                {!isGuest && (
                  <Link to="/history" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                    <Clock size={18} color="var(--primary-text)" /> My History
                  </Link>
                )}
                <Link to="/feedback" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                  <MessageSquare size={18} color="var(--primary-text)" /> Feedback &amp; Reports
                </Link>
                {isAdmin && (
                  <Link to="/admin/dashboard" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                    <Shield size={18} color="var(--primary-text)" /> Admin Console
                  </Link>
                )}
                <button 
                  type="button"
                  onClick={handleLogout}
                  style={{
                    ...mobileLinkItemStyle,
                    background: 'var(--danger-bg)',
                    color: 'var(--danger)',
                    borderColor: 'var(--danger-border)',
                    cursor: 'pointer',
                    width: '100%',
                    marginTop: '0.25rem'
                  }}
                >
                  <LogOut size={18} /> {isGuest ? 'Exit Arena' : 'Logout'}
                </button>
              </>
            ) : (
              <>
                <Link to="/" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                  <User size={18} color="var(--primary-text)" /> Enter Arena
                </Link>
                <Link to="/leaderboard" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                  <Award size={18} color="var(--gold)" /> Standings &amp; Leaderboards
                </Link>
                <Link to="/feedback" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                  <MessageSquare size={18} color="var(--primary-text)" /> Feedback &amp; Reports
                </Link>
              </>
            )}

            {/* Quick Controls: Theme & Sound (Mobile) */}
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.25rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border)' }}>
              <button
                type="button"
                onClick={toggleTheme}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  padding: '0.65rem',
                  borderRadius: '8px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '0.85rem'
                }}
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              </button>
              <button
                type="button"
                onClick={() => soundEngine.toggleMute()}
                style={{
                  flex: 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  padding: '0.65rem',
                  borderRadius: '8px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: isMuted ? 'var(--text-tertiary)' : 'var(--primary-text)',
                  cursor: 'pointer',
                  fontWeight: '600',
                  fontSize: '0.85rem'
                }}
              >
                {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                {isMuted ? 'Sound Off' : 'Sound On'}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default Navbar;
