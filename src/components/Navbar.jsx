import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { sessionService, SESSION_EVENT } from '../services/session';
import soundEngine from '../utils/soundEffects';
import { getPrefetchHandlers, prefetchRoute } from '../utils/routePrefetch';
import {
  Keyboard, LogOut, Shield, Sun, Moon, PlusCircle, Trophy, User, Menu, X,
  Clock, MessageSquare, Volume2, VolumeX, MapPin, Sparkles, Award, ChevronDown, Radio
} from 'lucide-react';

const Navbar = ({ theme, toggleTheme }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(() => soundEngine.isMuted());
  const [, setSessionTick] = useState(0);

  const navRef = useRef(null);
  const logoRef = useRef(null);
  const controlsLeftRef = useRef(null);
  const accountRightRef = useRef(null);
  const measureWrapRef = useRef(null);
  const moreDropdownRef = useRef(null);
  const moreBtnRef = useRef(null);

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

  // Priority-ordered navigation items; secondary items overflow into "More" when horizontal space is tight
  const navItems = useMemo(() => {
    if (isAuthenticated) {
      const items = [
        { id: 'dashboard', to: '/dashboard', label: 'Tournaments', icon: <Trophy size={15} /> },
        { id: 'leaderboard', to: '/leaderboard', label: 'Standings', prefixMatch: true, icon: <Award size={15} color="var(--gold)" /> },
        { id: 'geography', to: '/geography', label: 'Geography', icon: <MapPin size={15} color="var(--disc-map)" /> },
        { id: 'typing', to: '/typing', label: 'Typing', icon: <Keyboard size={15} color="var(--disc-typing)" /> },
        { id: 'crossword', to: '/crossword', label: 'Crossword', icon: <Sparkles size={15} color="var(--disc-puzzle)" /> },
        { id: 'live-quiz', to: '/live-quiz', label: 'Live Show', prefixMatch: true, icon: <Radio size={15} color="#ec4899" /> }
      ];
      if (!isGuest) {
        items.push({ id: 'create', to: '/tournament/create', label: 'Create', icon: <PlusCircle size={15} /> });
        items.push({ id: 'history', to: '/history', label: 'History', icon: <Clock size={15} /> });
      }
      items.push({ id: 'feedback', to: '/feedback', label: 'Feedback', icon: <MessageSquare size={15} /> });
      return items;
    }

    return [
      { id: 'leaderboard', to: '/leaderboard', label: 'Standings', prefixMatch: true, icon: <Award size={15} color="var(--gold)" /> },
      { id: 'geography', to: '/geography', label: 'Geography', icon: <MapPin size={15} color="var(--disc-map)" /> },
      { id: 'typing', to: '/typing', label: 'Typing', icon: <Keyboard size={15} color="var(--disc-typing)" /> },
      { id: 'crossword', to: '/crossword', label: 'Crossword', icon: <Sparkles size={15} color="var(--disc-puzzle)" /> },
      { id: 'live-quiz', to: '/live-quiz', label: 'Live Show', prefixMatch: true, icon: <Radio size={15} color="#ec4899" /> },
      { id: 'feedback', to: '/feedback', label: 'Feedback', icon: <MessageSquare size={15} /> }
    ];
  }, [isAuthenticated, isAdmin, isGuest]);

  const [visibleNavCount, setVisibleNavCount] = useState(() => navItems.length);

  const recalcVisibleItems = useCallback(() => {
    const navEl = navRef.current;
    const logoEl = logoRef.current;
    const controlsEl = controlsLeftRef.current;
    const accountEl = accountRightRef.current;
    const measureEl = measureWrapRef.current;

    if (!navEl || !logoEl || !controlsEl || !accountEl || !measureEl) return;
    if (window.innerWidth < 768) {
      setVisibleNavCount(0);
      return;
    }

    const navStyles = window.getComputedStyle(navEl);
    const padX = (parseFloat(navStyles.paddingLeft) || 0) + (parseFloat(navStyles.paddingRight) || 0);
    const navInnerWidth = navEl.clientWidth - padX;

    const logoWidth = logoEl.getBoundingClientRect().width;
    const controlsWidth = controlsEl.getBoundingClientRect().width;
    const accountWidth = accountEl.getBoundingClientRect().width;
    // Account for outer gaps between Logo, Controls, Nav items, and Account cluster + safety margin
    const availWidth = Math.max(0, navInnerWidth - logoWidth - controlsWidth - accountWidth - 28);

    const itemNodes = measureEl.querySelectorAll('[data-measure-item]');
    const moreNode = measureEl.querySelector('[data-measure-more]');
    const gap = 6; // matches 0.35rem (~5.6px) flex gap
    const widths = Array.from(itemNodes).map(el => Math.ceil(el.getBoundingClientRect().width));
    const moreWidth = moreNode ? Math.ceil(moreNode.getBoundingClientRect().width) : 84;

    const totalAllWidth = widths.reduce((sum, w, idx) => sum + w + (idx > 0 ? gap : 0), 0);
    if (totalAllWidth <= availWidth) {
      setVisibleNavCount(widths.length);
      return;
    }

    let used = 0;
    let count = 0;
    const limitWithMore = Math.max(0, availWidth - moreWidth - gap);
    for (let i = 0; i < widths.length; i++) {
      const nextCost = widths[i] + (count > 0 ? gap : 0);
      if (used + nextCost <= limitWithMore) {
        used += nextCost;
        count++;
      } else {
        break;
      }
    }
    setVisibleNavCount(count);
  }, []);

  useLayoutEffect(() => {
    recalcVisibleItems();
    const navEl = navRef.current;
    let observer;
    if (navEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => recalcVisibleItems());
      observer.observe(navEl);
    }
    window.addEventListener('resize', recalcVisibleItems);
    if (document.fonts?.ready) {
      document.fonts.ready.then(recalcVisibleItems).catch(() => {});
    }
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener('resize', recalcVisibleItems);
    };
  }, [recalcVisibleItems, navItems, displayName, isAdmin, isGuest, isAuthenticated]);

  // Close menus on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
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

  // Close "More" dropdown on outside pointer click or Escape
  useEffect(() => {
    if (!moreMenuOpen) return undefined;
    const handlePointerDown = (e) => {
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(e.target)) {
        setMoreMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        moreBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreMenuOpen]);

  const handleLogout = () => {
    sessionService.logout();
    setMobileMenuOpen(false);
    setMoreMenuOpen(false);
    navigate('/');
  };

  const logoStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.65rem',
    textDecoration: 'none',
    color: 'var(--text-primary)',
    fontWeight: '800',
    fontSize: '1.15rem',
    fontFamily: 'var(--font-display)',
    flexShrink: 0
  };

  const isPathActive = (target, prefixMatch = false) => {
    if (prefixMatch) return location.pathname.startsWith(target);
    return location.pathname === target;
  };

  const getDesktopLinkClass = (target, prefixMatch = false) =>
    `nav-link-pill ${isPathActive(target, prefixMatch) ? 'is-active' : ''}`.trim();

  const mobileLinkItemStyle = {
    textDecoration: 'none',
    color: 'var(--text-primary)',
    fontWeight: '600',
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.78rem 1rem',
    minHeight: '46px',
    borderRadius: '8px',
    background: 'var(--surface-2)',
    border: '1px solid var(--border)',
    fontSize: '0.95rem',
    transition: 'background-color 0.15s ease, border-color 0.15s ease'
  };

  const logoLink = '/';
  const visibleItems = navItems.slice(0, visibleNavCount);
  const overflowItems = navItems.slice(visibleNavCount);
  const hasActiveOverflow = overflowItems.some(item => isPathActive(item.to, item.prefixMatch));

  const handleMoreTriggerKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!moreMenuOpen) {
        setMoreMenuOpen(true);
        requestAnimationFrame(() => {
          const firstItem = moreDropdownRef.current?.querySelector('[role="menuitem"]');
          firstItem?.focus();
        });
      } else {
        const firstItem = moreDropdownRef.current?.querySelector('[role="menuitem"]');
        firstItem?.focus();
      }
    }
  };

  const handleMenuItemKeyDown = (e) => {
    const menuItems = Array.from(moreDropdownRef.current?.querySelectorAll('[role="menuitem"]') || []);
    const idx = menuItems.indexOf(e.currentTarget);
    if (idx === -1) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      menuItems[(idx + 1) % menuItems.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      menuItems[(idx - 1 + menuItems.length) % menuItems.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      menuItems[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      menuItems[menuItems.length - 1]?.focus();
    } else if (e.key === 'Tab') {
      setMoreMenuOpen(false);
    }
  };

  return (
    <>
      <nav ref={navRef} className="omni-navbar" aria-label="Main navigation">
        <Link ref={logoRef} to={logoLink} style={logoStyle} title="Omni Arena — Official Website" aria-label="Omni Arena Homepage">
          <div style={{ padding: '0.45rem', background: 'var(--primary-solid)', borderRadius: '8px', display: 'flex' }}>
            <Keyboard size={20} color="white" />
          </div>
          <span className="text-gradient">Omni Arena</span>
        </Link>

        {/* Offscreen measurement clones to compute exact Priority+ overflow count at 100% zoom */}
        <div
          ref={measureWrapRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: '-9999px',
            left: '-9999px',
            visibility: 'hidden',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            whiteSpace: 'nowrap'
          }}
        >
          {navItems.map(item => (
            <span key={`measure-${item.id}`} data-measure-item={item.id} className="nav-link-pill">
              {item.icon} {item.label}
            </span>
          ))}
          <span data-measure-more="true" className="nav-link-pill">
            More <ChevronDown size={14} />
          </span>
        </div>
        
        {/* Desktop & Tablet Navigation */}
        <div className="desktop-nav-links" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, flex: '1', justifyContent: 'flex-end' }}>
          <div ref={controlsLeftRef} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
            <button 
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              style={{
                background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text-primary)',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: '38px', height: '38px', borderRadius: '8px'
              }}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <button 
              type="button"
              className="sound-toggle-btn"
              onClick={() => soundEngine.toggleMute()}
              style={{
                background: 'var(--surface-2)', border: '1px solid var(--border)',
                color: isMuted ? 'var(--text-tertiary)' : 'var(--primary-text)',
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: '38px', height: '38px', borderRadius: '8px',
                transition: 'color 0.15s ease'
              }}
              aria-label={isMuted ? 'Unmute game sounds' : 'Mute game sounds'}
              title={isMuted ? 'Unmute game sounds' : 'Mute game sounds'}
            >
              {isMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
          </div>

          {/* Priority Navigation Links + Adaptive "More" Dropdown */}
          <div className="nav-overflow-hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0 }}>
            {visibleItems.map(item => (
              <Link
                key={item.id}
                to={item.to}
                className={getDesktopLinkClass(item.to, item.prefixMatch)}
                aria-current={isPathActive(item.to, item.prefixMatch) ? 'page' : undefined}
                {...getPrefetchHandlers(item.to)}
              >
                {item.icon} {item.label}
              </Link>
            ))}

            {overflowItems.length > 0 && (
              <div className="omni-more-wrap" ref={moreDropdownRef}>
                <button
                  ref={moreBtnRef}
                  type="button"
                  onClick={() => setMoreMenuOpen(prev => !prev)}
                  onMouseEnter={() => overflowItems.forEach(item => prefetchRoute(item.to))}
                  onFocus={() => overflowItems.forEach(item => prefetchRoute(item.to))}
                  onKeyDown={handleMoreTriggerKeyDown}
                  className={`nav-link-pill ${hasActiveOverflow || moreMenuOpen ? 'is-active' : ''}`.trim()}
                  aria-haspopup="menu"
                  aria-expanded={moreMenuOpen}
                  aria-controls="omni-more-nav"
                  style={{ border: 'none', background: hasActiveOverflow || moreMenuOpen ? undefined : 'transparent', cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  <span>More</span>
                  <ChevronDown size={14} style={{ transform: moreMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.12s ease' }} />
                </button>

                {moreMenuOpen && (
                  <div id="omni-more-nav" role="menu" aria-label="Secondary navigation" className="omni-more-menu">
                    {overflowItems.map(item => (
                      <Link
                        key={item.id}
                        to={item.to}
                        role="menuitem"
                        className={getDesktopLinkClass(item.to, item.prefixMatch)}
                        aria-current={isPathActive(item.to, item.prefixMatch) ? 'page' : undefined}
                        onClick={() => setMoreMenuOpen(false)}
                        onKeyDown={handleMenuItemKeyDown}
                        {...getPrefetchHandlers(item.to)}
                      >
                        {item.icon} {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Pinned Essential Controls: Admin (admins), User Profile, Logout / Enter Arena */}
          <div ref={accountRightRef} className="nav-overflow-hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
            {isAuthenticated ? (
              <>
                {isAdmin && (
                  <Link
                    to="/admin/dashboard"
                    className={getDesktopLinkClass('/admin', true)}
                    aria-current={isPathActive('/admin', true) ? 'page' : undefined}
                    {...getPrefetchHandlers('/admin/dashboard')}
                  >
                    <Shield size={15} /> Admin
                  </Link>
                )}

                <div style={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.4rem', 
                  background: 'var(--surface-2)', 
                  padding: '0.32rem 0.65rem', 
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  fontSize: '0.825rem',
                  color: 'var(--text-primary)',
                  whiteSpace: 'nowrap'
                }}>
                  <User size={13} color="var(--primary-text)" />
                  <span className="nav-user-name" style={{ fontWeight: '600', maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{displayName}</span>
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
                  className="btn-ui btn-ui-danger btn-ui-sm"
                  style={{ whiteSpace: 'nowrap' }}
                  title={isGuest ? "Exit guest session" : "Log out of account"}
                >
                  <LogOut size={14} /> {isGuest ? 'Exit' : 'Logout'}
                </button>
              </>
            ) : (
              <Link to="/" className="btn-ui btn-ui-primary btn-ui-sm" style={{ textDecoration: 'none', whiteSpace: 'nowrap' }}>
                Enter Arena
              </Link>
            )}
          </div>

        </div>

        {/* Hamburger toggle for mobile screens (< 768px) placed outside desktop-nav-links so mobile media query shows it cleanly */}
        <button
          type="button"
          className="mobile-menu-toggle"
          onClick={() => setMobileMenuOpen(prev => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
          aria-controls="omni-mobile-nav"
          style={{
            display: 'none',
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            color: 'var(--text-primary)',
            cursor: 'pointer',
            width: '40px',
            height: '40px',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: '8px',
            flexShrink: 0,
            marginLeft: 'auto'
          }}
        >
          {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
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
              <Link to="/crossword" style={mobileLinkItemStyle} onClick={() => setMobileMenuOpen(false)}>
                <Sparkles size={18} color="var(--disc-puzzle)" /> Interactive Crosswords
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
                {!isGuest && (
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
