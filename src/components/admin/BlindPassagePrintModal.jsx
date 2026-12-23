import React, { useMemo } from 'react';
import { Modal } from '../ui/Modal';
import Button from '../ui/Button';
import { Printer, FileText, X } from 'lucide-react';

const countPassageStats = (text = '') => {
  const normalized = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmed = normalized.trim();
  return {
    chars: Array.from(normalized).length,
    words: trimmed ? trimmed.split(/\s+/).length : 0,
    lines: normalized ? normalized.split('\n').length : 0
  };
};

const resolvePrintStyle = (lang = 'English') => {
  const isRtl = lang === 'Arabic' || lang === 'Urdu';
  const isKannada = lang === 'Kannada';
  const isMixed = lang === 'Multilingual' || lang === 'Bilingual' || lang === 'Trilingual';
  return {
    isRtl,
    isKannada,
    dir: isRtl ? 'rtl' : isMixed ? 'auto' : 'ltr',
    langAttr: isKannada ? 'kn' : lang === 'Arabic' ? 'ar' : lang === 'Urdu' ? 'ur' : undefined,
    fontFamily: isKannada
      ? 'var(--font-kannada)'
      : isRtl
        ? '"Noto Naskh Arabic", "Jameel Noori Nastaleeq", Arial, sans-serif'
        : isMixed
          ? 'Georgia, "Noto Sans Kannada", "Noto Naskh Arabic", serif'
          : 'Georgia, "Times New Roman", serif'
  };
};

/**
 * Organizer-only printable exam sheet modal for Blind Typing reference passages.
 * Outputs clean black-on-white typography with tournament header and instructions only
 * (zero scoring data, answer keys, or internal configuration).
 */
const BlindPassagePrintModal = ({
  isOpen,
  onClose,
  tournamentName = 'Blind Typing Examination',
  language = 'English',
  timeLimit = 0,
  passage = '',
  sections = []
}) => {
  const validSections = useMemo(
    () => (Array.isArray(sections) ? sections.filter((s) => String(s?.passage || '').trim().length > 0) : []),
    [sections]
  );
  const isMulti = validSections.length > 0;
  const combinedPassage = useMemo(
    () => (isMulti ? validSections.map((s) => String(s.passage || '')).join('\n\n') : passage),
    [isMulti, validSections, passage]
  );
  const stats = useMemo(() => countPassageStats(combinedPassage), [combinedPassage]);
  const displayLanguage = isMulti
    ? validSections.map((s) => s.language || 'English').join(' · ')
    : (language || 'English');
  const singleStyle = resolvePrintStyle(language);

  const handlePrint = () => {
    document.body.classList.add('printing-blind-sheet');
    const cleanup = () => {
      document.body.classList.remove('printing-blind-sheet');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="780px"
      showCloseButton={false}
    >
      <div className="no-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <FileText size={18} color="var(--primary-text)" />
          <div>
            <div style={{ fontWeight: '700', fontSize: '0.98rem', color: 'var(--text-primary)' }}>
              Organizer Passage Sheet Preview
            </div>
            <div className="font-mono-numbers" style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
              {stats.words} words · {stats.chars} characters · {stats.lines} lines
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Button type="button" variant="primary" size="sm" onClick={handlePrint}>
            <Printer size={14} /> Print Passage Sheet
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onClose} aria-label="Close passage preview">
            <X size={14} /> Close
          </Button>
        </div>
      </div>

      {/* Paper-friendly printable exam sheet */}
      <div
        id="blind-passage-print-sheet"
        style={{
          background: '#ffffff',
          color: '#111827',
          border: '1px solid #d1d5db',
          borderRadius: '8px',
          padding: '2rem 2.25rem',
          maxHeight: '68vh',
          overflowY: 'auto',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ borderBottom: '2px solid #111827', paddingBottom: '0.85rem', marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#4b5563', marginBottom: '0.2rem' }}>
              Omni Arena — Blind Typing Examination Sheet
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: '#111827', fontFamily: 'Georgia, serif' }}>
              {tournamentName || 'Blind Typing Examination'}
            </h2>
          </div>
          <div style={{ textAlign: 'right', fontSize: '12px', color: '#374151', lineHeight: 1.5 }}>
            <div><strong>{isMulti ? 'Languages' : 'Language'}:</strong> {displayLanguage}</div>
            <div><strong>Duration:</strong> {Number(timeLimit) > 0 ? `${timeLimit} Minutes` : 'Competition Window'}</div>
          </div>
        </div>

        <div style={{
          padding: '0.6rem 0.85rem',
          marginBottom: '1.35rem',
          border: '1px solid #d1d5db',
          borderRadius: '4px',
          background: '#f9fafb',
          fontSize: '12px',
          color: '#374151',
          lineHeight: 1.45
        }}>
          <strong>Instructions:</strong> Type the passage below accurately on your terminal without any on-screen reference. Preserve all punctuation marks, spacing, capitalization, and paragraph line breaks exactly as printed.
        </div>

        {isMulti ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {validSections.map((sec, idx) => {
              const secStyle = resolvePrintStyle(sec.language || 'English');
              const secTitle = sec.label && sec.label.trim() && sec.label.trim().toLowerCase() !== (sec.language || '').toLowerCase()
                ? `Part ${idx + 1} — ${sec.label.trim()} (${sec.language || 'English'})`
                : `Part ${idx + 1} — ${sec.language || 'English'}`;
              return (
                <div key={sec.id || idx} style={{ borderTop: idx > 0 ? '1px dashed #d1d5db' : 'none', paddingTop: idx > 0 ? '1.15rem' : 0 }}>
                  <div style={{
                    fontSize: '12px',
                    fontWeight: '800',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: '#1f2937',
                    marginBottom: '0.55rem',
                    fontFamily: 'system-ui, -apple-system, sans-serif'
                  }}>
                    {secTitle}
                  </div>
                  <div
                    dir={secStyle.dir}
                    lang={secStyle.langAttr}
                    style={{
                      fontFamily: secStyle.fontFamily,
                      fontSize: (secStyle.isRtl || secStyle.isKannada) ? '18px' : '15px',
                      lineHeight: (secStyle.isRtl || secStyle.isKannada) ? 1.95 : 1.85,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      color: '#111827',
                      letterSpacing: (secStyle.isRtl || secStyle.isKannada) ? 'normal' : '0.005em'
                    }}
                  >
                    {sec.passage}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            dir={singleStyle.dir}
            lang={singleStyle.langAttr}
            style={{
              fontFamily: singleStyle.fontFamily,
              fontSize: (singleStyle.isRtl || singleStyle.isKannada) ? '18px' : '15px',
              lineHeight: (singleStyle.isRtl || singleStyle.isKannada) ? 1.95 : 1.85,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              color: '#111827',
              letterSpacing: (singleStyle.isRtl || singleStyle.isKannada) ? 'normal' : '0.005em'
            }}
          >
            {passage || 'No reference passage configured.'}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default BlindPassagePrintModal;
