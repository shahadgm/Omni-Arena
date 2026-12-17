import { useEffect, useState, useRef } from 'react';
import { dbService } from '../services/db';
import { toast } from '../components/ui/Toast';

// In-built themed alertdialog overlay for anti-cheat warnings
const showThemedAntiCheatAlert = ({ title, message, isFinal, onAcknowledge }) => {
  const existing = document.getElementById('omni-anticheat-modal');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.id = 'omni-anticheat-modal';
  backdrop.setAttribute('role', 'alertdialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'omni-anticheat-title');
  backdrop.setAttribute('aria-describedby', 'omni-anticheat-desc');
  Object.assign(backdrop.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    right: '0',
    bottom: '0',
    backgroundColor: 'var(--overlay-bg, rgba(0, 0, 0, 0.78))',
    backdropFilter: 'blur(8px)',
    zIndex: '999999',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '1.25rem',
    animation: 'fadeIn 0.15s ease-out'
  });

  const card = document.createElement('div');
  Object.assign(card.style, {
    maxWidth: '460px',
    width: '100%',
    padding: '2rem 1.75rem',
    borderRadius: '16px',
    border: '1.5px solid var(--danger)',
    boxShadow: 'var(--shadow-lg, 0 25px 50px -12px rgba(239, 68, 68, 0.25))',
    background: 'var(--surface)',
    textAlign: 'center',
    color: 'var(--text-primary)',
    fontFamily: 'var(--font-main, system-ui, sans-serif)'
  });

  const iconCircle = document.createElement('div');
  iconCircle.textContent = '!';
  iconCircle.setAttribute('aria-hidden', 'true');
  Object.assign(iconCircle.style, {
    fontSize: '1.6rem',
    fontWeight: '800',
    color: 'var(--danger)',
    width: '56px',
    height: '56px',
    borderRadius: '14px',
    background: 'var(--danger-bg, rgba(244, 63, 94, 0.14))',
    border: '1px solid var(--danger-border, rgba(244, 63, 94, 0.35))',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: '1.25rem'
  });

  const h2 = document.createElement('h2');
  h2.id = 'omni-anticheat-title';
  h2.textContent = title;
  Object.assign(h2.style, {
    fontSize: '1.35rem',
    fontWeight: '700',
    color: 'var(--text-primary)',
    margin: '0 0 0.65rem 0',
    fontFamily: 'var(--font-display, inherit)'
  });

  const p = document.createElement('p');
  p.id = 'omni-anticheat-desc';
  p.textContent = message;
  Object.assign(p.style, {
    fontSize: '0.925rem',
    color: 'var(--text-secondary)',
    lineHeight: '1.55',
    margin: '0 0 1.75rem 0'
  });

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = isFinal ? 'View Result' : 'I Understand & Return to Match';
  Object.assign(btn.style, {
    background: isFinal ? 'var(--danger)' : 'var(--primary-solid, var(--primary))',
    color: '#ffffff',
    border: 'none',
    borderRadius: '10px',
    padding: '0.85rem 1.5rem',
    fontWeight: '700',
    fontSize: '0.95rem',
    cursor: 'pointer',
    width: '100%',
    transition: 'opacity 0.15s ease',
    boxShadow: 'var(--shadow-sm, 0 4px 12px rgba(0, 0, 0, 0.15))'
  });

  btn.onclick = () => {
    backdrop.remove();
    if (onAcknowledge) onAcknowledge();
  };

  card.appendChild(iconCircle);
  card.appendChild(h2);
  card.appendChild(p);
  card.appendChild(btn);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
  btn.focus();
};

const dispatchServerTelemetry = (eventType, optionsRef) => {
  try {
    optionsRef?.current?.onEvent?.(eventType);
  } catch (_e) {}

  try {
    const raw = sessionStorage.getItem('omni_active_attempt');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.competitionId && parsed?.attemptId) {
      dbService.logTournamentEvent(parsed.competitionId, parsed.attemptId, eventType).catch(() => {});
    }
  } catch (_e) {}
};

export const useAntiCheat = (onViolation, isPractice, options = {}) => {
  const [strikes, setStrikes] = useState(0);
  const callbackRef = useRef(onViolation);
  const optionsRef = useRef(options);
  const hasAutoSubmittedRef = useRef(false);

  useEffect(() => {
    callbackRef.current = onViolation;
  }, [onViolation]);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  useEffect(() => {
    if (isPractice || optionsRef.current?.active === false) return undefined;

    let isProcessingViolation = false;
    let lastViolationTime = 0;
    let lastClipboardToastMs = 0;

    const notifyBlocked = (msg, eventType) => {
      dispatchServerTelemetry(eventType, optionsRef);
      const now = Date.now();
      if (now - lastClipboardToastMs > 2500) {
        lastClipboardToastMs = now;
        toast.warning(msg);
      }
    };

    const handleBlur = () => {
      if (isProcessingViolation) return;
      if (Date.now() - lastViolationTime < 2500) return;
      handleViolation('You clicked outside the tournament window.', 'tab_blur');
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleViolation('You left the tab or minimized the window.', 'tab_hidden');
      }
    };

    const handleCopy = (e) => {
      e.preventDefault();
      notifyBlocked('Copying is disabled during live tournaments.', 'copy_blocked');
    };

    const handleCut = (e) => {
      e.preventDefault();
      notifyBlocked('Cutting text is disabled during live tournaments.', 'cut_blocked');
    };

    const handlePaste = (e) => {
      e.preventDefault();
      notifyBlocked('Pasting is disabled during live tournaments.', 'paste_blocked');
    };

    const handleDrop = (e) => {
      if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('text/plain')) {
        e.preventDefault();
        notifyBlocked('Dropping external text is disabled during live tournaments.', 'paste_blocked');
      }
    };

    const handleContextMenu = (e) => {
      e.preventDefault();
      notifyBlocked('Right-click context menu is disabled during live tournaments.', 'contextmenu_blocked');
    };

    const handleKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const key = String(e.key || '').toLowerCase();
      const isDevTools =
        e.key === 'F12' ||
        (mod && e.shiftKey && ['i', 'j', 'c'].includes(key));
      const isBlockedShortcut =
        mod && !e.shiftKey && ['c', 'v', 'x', 'u', 'p', 's'].includes(key);

      if (isDevTools || isBlockedShortcut) {
        e.preventDefault();
        notifyBlocked('That keyboard shortcut is restricted during live tournaments.', 'shortcut_blocked');
      }
    };

    const handleViolation = (reason, eventType = 'tab_blur') => {
      const now = Date.now();
      if (isProcessingViolation || now - lastViolationTime < 2500) return;

      isProcessingViolation = true;
      lastViolationTime = now;
      dispatchServerTelemetry(eventType, optionsRef);

      setStrikes(prev => {
        const newStrikes = prev + 1;
        window.removeEventListener('blur', handleBlur);

        if (newStrikes >= 3) {
          dispatchServerTelemetry('auto_submitted_anticheat', optionsRef);
          // Immediately trigger auto-submit so closing/modifying the modal cannot dodge Strike 3
          if (!hasAutoSubmittedRef.current) {
            hasAutoSubmittedRef.current = true;
            if (callbackRef.current) callbackRef.current();
          }
          showThemedAntiCheatAlert({
            title: 'Anti-Cheat Violation (3/3)',
            message: `${reason} Maximum strikes reached. Your tournament attempt has been automatically submitted.`,
            isFinal: true,
            onAcknowledge: () => {
              isProcessingViolation = false;
            }
          });
        } else {
          showThemedAntiCheatAlert({
            title: `Anti-Cheat Warning (${newStrikes}/3)`,
            message: `${reason} Accumulating 3 strikes will terminate and submit your test automatically.`,
            isFinal: false,
            onAcknowledge: () => {
              setTimeout(() => {
                isProcessingViolation = false;
                window.addEventListener('blur', handleBlur);
              }, 800);
            }
          });
        }
        return newStrikes;
      });
    };

    const isMobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('copy', handleCopy, true);
    document.addEventListener('cut', handleCut, true);
    document.addEventListener('paste', handlePaste, true);
    document.addEventListener('drop', handleDrop, true);
    document.addEventListener('contextmenu', handleContextMenu, true);
    document.addEventListener('keydown', handleKeyDown, true);
    if (!isMobile) {
      window.addEventListener('blur', handleBlur);
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('copy', handleCopy, true);
      document.removeEventListener('cut', handleCut, true);
      document.removeEventListener('paste', handlePaste, true);
      document.removeEventListener('drop', handleDrop, true);
      document.removeEventListener('contextmenu', handleContextMenu, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      if (!isMobile) {
        window.removeEventListener('blur', handleBlur);
      }
      const existing = document.getElementById('omni-anticheat-modal');
      if (existing) existing.remove();
    };
  }, [isPractice]);

  return strikes;
};
