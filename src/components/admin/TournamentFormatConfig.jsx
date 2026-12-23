import React, { useState } from 'react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Input from '../ui/Input';
import { toast } from '../ui/Toast';
import { dbService } from '../../services/db';
import QuizQuestionImage, { compressImageFileToDataUrl } from '../quiz/QuizQuestionImage';
import { parseBlankTemplate } from '../../../api/_lib/quizQuestions.js';
import { Plus, Trash2, Globe, BookOpen, MapPin, AlertCircle, EyeOff, Printer, Lock, Image as ImageIcon, Upload, X } from 'lucide-react';

const TournamentFormatConfig = ({
  gameType,
  fieldErrors = {},
  // Typing props
  type,
  setType,
  typingMode = 'standard',
  setTypingMode,
  blindPassage = '',
  setBlindPassage,
  blindSections = [],
  onSetBlindSections,
  isPassageLocked = false,
  onOpenBlindPrintPreview,
  useCustomText,
  setUseCustomText,
  customSections,
  onAddSection,
  onUpdateSection,
  onRemoveSection,
  // Quiz props
  quizQuestions,
  onAddQuizQuestion,
  onUpdateQuizQuestion,
  onUpdateQuizOption,
  onRemoveQuizQuestion,
  bulkText,
  setBulkText,
  onBulkImportQuiz,
  // Map props
  mapCategory,
  setMapCategory,
  mapQuestionType,
  setMapQuestionType,
  mapLocations,
  setMapLocations,
  showMapBulk,
  setShowMapBulk,
  mapBulkText,
  setMapBulkText,
  onBulkImportMap,
  onOpenNewMapSetModal,
  onOpenMapPresetsModal,
  onOpenMapPicker,
  // Crossword props
  crosswordText,
  setCrosswordText,
  crosswordPreview,
  onPreviewCrossword
}) => {
  const [uploadingImgIdx, setUploadingImgIdx] = useState(null);

  if (gameType === 'typing') {
    const isMultiBlind = Array.isArray(blindSections) && blindSections.length > 0;
    const normBlind = isMultiBlind
      ? blindSections.map((s) => String(s?.passage || '')).join('\n\n').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
      : String(blindPassage || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const blindChars = Array.from(normBlind).length;
    const blindWords = normBlind.trim() ? normBlind.trim().split(/\s+/).length : 0;
    const blindLines = normBlind ? normBlind.split('\n').length : 0;
    const hasPrintableBlind = isMultiBlind
      ? blindSections.some((s) => String(s?.passage || '').trim().length > 0)
      : Boolean(String(blindPassage || '').trim());
    const isBlindRtl = type === 'Arabic' || type === 'Urdu';
    const isBlindKannada = type === 'Kannada';
    const isBlindMixed = type === 'Multilingual' || type === 'Bilingual' || type === 'Trilingual';
    const blindDir = isBlindRtl ? 'rtl' : (isBlindMixed ? 'auto' : 'ltr');

    const resolveSectionDir = (lang) => {
      if (lang === 'Arabic' || lang === 'Urdu') return 'rtl';
      if (lang === 'Multilingual') return 'auto';
      return 'ltr';
    };

    const getBlindFont = (lang) => {
      if (lang === 'Kannada') return 'var(--font-kannada)';
      if (lang === 'Arabic' || lang === 'Urdu') return '"Noto Naskh Arabic", Arial, sans-serif';
      if (lang === 'Multilingual') return 'var(--font-mono), "Noto Sans Kannada", "Noto Naskh Arabic", sans-serif';
      return 'var(--font-mono)';
    };

    const applyBlindPreset = (languages) => {
      if (isPassageLocked || typeof onSetBlindSections !== 'function') return;
      const existingByLang = new Map();
      blindSections.forEach((sec) => {
        if (sec?.language && !existingByLang.has(sec.language)) {
          existingByLang.set(sec.language, sec.passage || '');
        }
      });
      const next = languages.map((lang, idx) => ({
        id: `sec_${idx + 1}`,
        language: lang,
        label: '',
        dir: resolveSectionDir(lang),
        passage: existingByLang.get(lang) || (idx === 0 && !isMultiBlind ? String(blindPassage || '') : '')
      }));
      onSetBlindSections(next);
    };

    const handleSwitchBlindLayout = (mode) => {
      if (isPassageLocked || typeof onSetBlindSections !== 'function') return;
      if (mode === 'multi') {
        if (isMultiBlind) return;
        const defaultLang = ['English', 'Kannada', 'Arabic', 'Urdu', 'Multilingual'].includes(type) ? type : 'English';
        onSetBlindSections([
          {
            id: 'sec_1',
            language: defaultLang,
            label: '',
            dir: resolveSectionDir(defaultLang),
            passage: String(blindPassage || '')
          },
          {
            id: 'sec_2',
            language: defaultLang === 'Arabic' ? 'English' : 'Arabic',
            label: '',
            dir: resolveSectionDir(defaultLang === 'Arabic' ? 'English' : 'Arabic'),
            passage: ''
          }
        ]);
      } else {
        if (!isMultiBlind) return;
        const merged = blindSections.map((s) => String(s?.passage || '').trim()).filter(Boolean).join('\n\n');
        if (typeof setBlindPassage === 'function') setBlindPassage(merged || String(blindPassage || ''));
        onSetBlindSections([]);
        if (blindSections[0]?.language && typeof setType === 'function') {
          setType(blindSections.length > 1 ? 'Multilingual' : blindSections[0].language);
        }
      }
    };

    const handleUpdateBlindSection = (idx, field, value) => {
      if (isPassageLocked || typeof onSetBlindSections !== 'function') return;
      const next = blindSections.map((sec, i) => {
        if (i !== idx) return sec;
        if (field === 'language') {
          return { ...sec, language: value, dir: resolveSectionDir(value) };
        }
        return { ...sec, [field]: value };
      });
      onSetBlindSections(next);
    };

    const handleAddBlindSection = () => {
      if (isPassageLocked || typeof onSetBlindSections !== 'function' || blindSections.length >= 10) return;
      const used = new Set(blindSections.map((s) => s.language));
      const fallbackLang = ['English', 'Kannada', 'Arabic', 'Urdu'].find((l) => !used.has(l)) || 'English';
      onSetBlindSections([
        ...blindSections,
        {
          id: `sec_${Date.now()}_${blindSections.length + 1}`,
          language: fallbackLang,
          label: '',
          dir: resolveSectionDir(fallbackLang),
          passage: ''
        }
      ]);
    };

    const handleRemoveBlindSection = (idx) => {
      if (isPassageLocked || typeof onSetBlindSections !== 'function' || blindSections.length <= 1) return;
      onSetBlindSections(blindSections.filter((_, i) => i !== idx));
    };

    return (
      <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
          <div>
            <h2 className="section-heading">Typing Competition Configuration</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
              Select Standard on-screen typing or Blind Typing with a secret server passage and printed exam sheet.
            </p>
          </div>
          {typingMode === 'standard' && (
            <label style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              cursor: 'pointer',
              fontWeight: '600',
              fontSize: '0.88rem'
            }}>
              <input
                type="checkbox"
                id="customText"
                checked={useCustomText}
                onChange={(e) => setUseCustomText(e.target.checked)}
                style={{ width: '1.05rem', height: '1.05rem', accentColor: 'var(--primary)', cursor: 'pointer' }}
              />
              <span>Use Custom Text</span>
            </label>
          )}
        </div>

        {/* Competition Mode Selector */}
        {typeof setTypingMode === 'function' && (
          <div style={{ marginTop: '1rem', marginBottom: '1.25rem' }}>
            <label style={{ fontSize: '0.875rem', fontWeight: '700', color: 'var(--text-primary)', display: 'block', marginBottom: '0.55rem' }}>
              Competition Mode
            </label>
            <div role="radiogroup" aria-label="Typing Competition Mode" className="responsive-2col">
              <button
                type="button"
                role="radio"
                aria-checked={typingMode === 'standard'}
                disabled={isPassageLocked}
                onClick={() => {
                  setTypingMode('standard');
                  if (type === 'Kannada' || type === 'Multilingual') setType('English');
                }}
                className={`wizard-format-card${typingMode === 'standard' ? ' is-selected' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: typingMode === 'standard' ? 'var(--primary-text)' : 'var(--text-secondary)' }}>
                  <BookOpen size={17} />
                  <strong>Standard Typing</strong>
                </div>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', lineHeight: 1.45 }}>
                  Contestants see the passage on screen with live WPM, accuracy feedback, and public standings.
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={typingMode === 'blind'}
                disabled={isPassageLocked}
                onClick={() => setTypingMode('blind')}
                className={`wizard-format-card${typingMode === 'blind' ? ' is-selected' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: typingMode === 'blind' ? 'var(--primary-text)' : 'var(--text-secondary)' }}>
                  <EyeOff size={17} />
                  <strong>Blind Typing (Printed Passage)</strong>
                </div>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', lineHeight: 1.45 }}>
                  Contestants type from paper in silence. Reference passage stays strictly server-side with private organizer grading.
                </span>
              </button>
            </div>
          </div>
        )}

        {typingMode === 'blind' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div style={{
              padding: '0.8rem 1rem',
              borderRadius: '10px',
              background: 'color-mix(in srgb, var(--primary) 10%, var(--surface-2))',
              border: '1px solid color-mix(in srgb, var(--primary) 30%, var(--border))',
              fontSize: '0.84rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.5
            }}>
              <strong style={{ color: 'var(--text-primary)' }}>Secret Reference Protection:</strong> The passage below is stored in encrypted organizer secrets and never transmitted to contestant browsers. Print exact copies for exam invigilators.
            </div>

            {isPassageLocked && (
              <div style={{
                padding: '0.8rem 1rem',
                borderRadius: '10px',
                background: 'var(--warning-bg)',
                border: '1px solid var(--warning-border)',
                color: 'var(--warning)',
                fontSize: '0.84rem',
                fontWeight: '600',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}>
                <Lock size={16} style={{ flexShrink: 0 }} />
                <span>Passage editing is locked because this examination has already started. Organizers can still preview and reprint the official sheet below.</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'inline-flex', gap: '0.4rem', padding: '0.25rem', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '8px' }} role="group" aria-label="Blind Passage Layout">
                <button
                  type="button"
                  disabled={isPassageLocked}
                  onClick={() => handleSwitchBlindLayout('single')}
                  style={{
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    border: 'none',
                    cursor: isPassageLocked ? 'not-allowed' : 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: '700',
                    background: !isMultiBlind ? 'var(--primary)' : 'transparent',
                    color: !isMultiBlind ? '#ffffff' : 'var(--text-secondary)'
                  }}
                >
                  Single Passage
                </button>
                <button
                  type="button"
                  disabled={isPassageLocked}
                  onClick={() => handleSwitchBlindLayout('multi')}
                  style={{
                    padding: '0.4rem 0.75rem',
                    borderRadius: '6px',
                    border: 'none',
                    cursor: isPassageLocked ? 'not-allowed' : 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: '700',
                    background: isMultiBlind ? 'var(--primary)' : 'transparent',
                    color: isMultiBlind ? '#ffffff' : 'var(--text-secondary)'
                  }}
                >
                  Multi-Language Sections
                </button>
              </div>

              <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="font-mono-numbers" style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                  Total: {blindWords} words · {blindChars} chars
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onOpenBlindPrintPreview?.()}
                  disabled={!hasPrintableBlind}
                >
                  <Printer size={15} /> Preview &amp; Print Passage Sheet
                </Button>
              </div>
            </div>

            {fieldErrors.blindPassage && (
              <div className="wizard-field-error" role="alert">
                <AlertCircle size={14} /> {fieldErrors.blindPassage}
              </div>
            )}

            {!isMultiBlind ? (
              <>
                <div style={{ maxWidth: '320px' }}>
                  <label htmlFor="blind-language-select" style={{ fontSize: '0.86rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                    Passage Language / Script
                  </label>
                  <select
                    id="blind-language-select"
                    className="select-ui"
                    value={type}
                    disabled={isPassageLocked}
                    onChange={(e) => setType(e.target.value)}
                  >
                    <option value="English">English (LTR)</option>
                    <option value="Kannada">Kannada (LTR)</option>
                    <option value="Arabic">Arabic (RTL)</option>
                    <option value="Urdu">Urdu (RTL)</option>
                    <option value="Multilingual">Multilingual / Mixed (Auto Direction)</option>
                  </select>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.4rem' }}>
                    <label htmlFor="blind-passage-textarea" style={{ fontSize: '0.86rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                      Official Reference Passage <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <span className="font-mono-numbers" style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                      {blindWords} words · {blindChars} chars · {blindLines} lines
                    </span>
                  </div>
                  <textarea
                    id="blind-passage-textarea"
                    className="textarea-ui"
                    rows={10}
                    dir={blindDir}
                    lang={isBlindKannada ? 'kn' : type === 'Arabic' ? 'ar' : type === 'Urdu' ? 'ur' : undefined}
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="off"
                    readOnly={isPassageLocked}
                    value={blindPassage}
                    onChange={(e) => {
                      if (!isPassageLocked && typeof setBlindPassage === 'function') {
                        setBlindPassage(e.target.value);
                      }
                    }}
                    placeholder="Paste or type the exact examination passage here. Paragraphs, punctuation, spaces, and line breaks are preserved verbatim..."
                    style={{
                      fontFamily: isBlindKannada
                        ? 'var(--font-kannada)'
                        : isBlindRtl
                          ? '"Noto Naskh Arabic", Arial, sans-serif'
                          : isBlindMixed
                            ? 'var(--font-mono), "Noto Sans Kannada", "Noto Naskh Arabic", sans-serif'
                            : 'var(--font-mono)',
                      fontSize: (isBlindKannada || isBlindRtl) ? '1.08rem' : '0.92rem',
                      lineHeight: isBlindKannada ? 1.85 : 1.7,
                      whiteSpace: 'pre-wrap',
                      opacity: isPassageLocked ? 0.82 : 1,
                      borderColor: fieldErrors.blindPassage ? 'var(--danger)' : undefined
                    }}
                  />
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', padding: '0.7rem 0.9rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Contestants switch freely between language tabs during the exam; each part is scored independently with its exact script direction.
                  </span>
                  {!isPassageLocked && (
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <Button type="button" variant="secondary" size="sm" onClick={() => applyBlindPreset(['English', 'Arabic', 'Urdu'])}>
                        Trilingual (EN · AR · UR)
                      </Button>
                      <Button type="button" variant="secondary" size="sm" onClick={() => applyBlindPreset(['English', 'Kannada'])}>
                        Bilingual (EN · KN)
                      </Button>
                      <Button type="button" variant="secondary" size="sm" onClick={() => applyBlindPreset(['English', 'Kannada', 'Urdu'])}>
                        Trilingual (EN · KN · UR)
                      </Button>
                    </div>
                  )}
                </div>

                {blindSections.map((sec, idx) => {
                  const secText = String(sec?.passage || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
                  const secChars = Array.from(secText).length;
                  const secWords = secText.trim() ? secText.trim().split(/\s+/).length : 0;
                  const secDir = resolveSectionDir(sec?.language);
                  const secKannada = sec?.language === 'Kannada';
                  return (
                    <div key={sec?.id || idx} style={{ padding: '1rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.7rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span className="status-pill" style={{ background: 'var(--surface-1)', border: '1px solid var(--border)', color: 'var(--text-primary)', fontWeight: '700' }}>
                            Part {idx + 1}
                          </span>
                          <span className="font-mono-numbers" style={{ fontSize: '0.76rem', color: 'var(--text-tertiary)' }}>
                            {secWords} words · {secChars} chars ({secDir.toUpperCase()})
                          </span>
                        </div>
                        {blindSections.length > 1 && !isPassageLocked && (
                          <button
                            type="button"
                            onClick={() => handleRemoveBlindSection(idx)}
                            aria-label={`Remove blind section ${idx + 1}`}
                            style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', display: 'inline-flex', padding: '0.2rem' }}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>

                      <div className="responsive-2col" style={{ gap: '0.75rem', marginBottom: '0.75rem' }}>
                        <div>
                          <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                            Language / Script
                          </label>
                          <select
                            className="select-ui"
                            value={sec?.language || 'English'}
                            disabled={isPassageLocked}
                            onChange={(e) => handleUpdateBlindSection(idx, 'language', e.target.value)}
                          >
                            <option value="English">English (LTR)</option>
                            <option value="Kannada">Kannada (LTR)</option>
                            <option value="Arabic">Arabic (RTL)</option>
                            <option value="Urdu">Urdu (RTL)</option>
                            <option value="Multilingual">Multilingual / Mixed (Auto)</option>
                          </select>
                        </div>

                        <div>
                          <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.3rem' }}>
                            Section Tab Label (Optional)
                          </label>
                          <input
                            type="text"
                            className="input-ui"
                            maxLength={48}
                            readOnly={isPassageLocked}
                            placeholder={sec?.language || 'e.g. Part A — Translation'}
                            value={sec?.label || ''}
                            onChange={(e) => handleUpdateBlindSection(idx, 'label', e.target.value)}
                          />
                        </div>
                      </div>

                      <textarea
                        className="textarea-ui"
                        rows={6}
                        dir={secDir}
                        lang={secKannada ? 'kn' : sec?.language === 'Arabic' ? 'ar' : sec?.language === 'Urdu' ? 'ur' : undefined}
                        spellCheck={false}
                        autoCorrect="off"
                        autoCapitalize="off"
                        readOnly={isPassageLocked}
                        value={sec?.passage || ''}
                        onChange={(e) => handleUpdateBlindSection(idx, 'passage', e.target.value)}
                        placeholder={`Paste or type official ${sec?.language || 'Section'} passage...`}
                        style={{
                          fontFamily: getBlindFont(sec?.language),
                          fontSize: (secKannada || secDir === 'rtl') ? '1.06rem' : '0.91rem',
                          lineHeight: secKannada ? 1.85 : 1.7,
                          whiteSpace: 'pre-wrap',
                          opacity: isPassageLocked ? 0.82 : 1,
                          borderColor: fieldErrors.blindPassage && !secText.trim() ? 'var(--danger)' : undefined
                        }}
                      />
                    </div>
                  );
                })}

                {!isPassageLocked && blindSections.length < 10 && (
                  <Button type="button" variant="secondary" size="sm" onClick={handleAddBlindSection} style={{ alignSelf: 'flex-start' }}>
                    <Plus size={15} /> Add Language Section
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : !useCustomText ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label htmlFor="typing-language-select" style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
              Competition Language Track <span style={{ color: 'var(--danger)' }}>*</span>
            </label>
            <select
              id="typing-language-select"
              className="select-ui"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="English">English Only</option>
              <option value="Arabic">Arabic Only</option>
              <option value="Urdu">Urdu Only</option>
              <option value="Bilingual">Bilingual (English &amp; Arabic)</option>
              <option value="Trilingual">Trilingual (English, Arabic &amp; Urdu)</option>
            </select>
            <p style={{ color: 'var(--text-tertiary)', fontSize: '0.8rem', margin: '0.25rem 0 0 0' }}>
              Passages are seeded deterministically from the built-in multilingual corpus based on the selected language track.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div style={{ padding: '0.7rem 0.95rem', borderRadius: '8px', background: 'var(--warning-bg)', border: '1px solid var(--warning-border)', color: 'var(--warning)', fontSize: '0.84rem', fontWeight: '500' }}>
              Contestants can switch freely between language sections using the language tabs or Prev/Next controls. Text direction (LTR/RTL) updates automatically when you switch languages.
            </div>

            {fieldErrors.customText && (
              <div className="wizard-field-error" role="alert">
                <AlertCircle size={14} /> {fieldErrors.customText}
              </div>
            )}

            {customSections.map((section, idx) => (
              <div key={idx} style={{ padding: '1.1rem', background: 'var(--surface-2)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h3 style={{ fontSize: '0.96rem', fontWeight: '700', margin: 0 }}>Section {idx + 1}</h3>
                  {customSections.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveSection(idx)}
                      aria-label={`Remove typing section ${idx + 1}`}
                      title="Remove section"
                      style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', display: 'inline-flex', padding: '0.2rem' }}
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                      Section Language ({section.dir.toUpperCase()})
                    </label>
                    <select
                      className="select-ui"
                      value={section.language}
                      onChange={(e) => onUpdateSection(idx, 'language', e.target.value)}
                    >
                      <option value="English">English (LTR)</option>
                      <option value="Kannada">Kannada (LTR)</option>
                      <option value="Arabic">Arabic (RTL)</option>
                      <option value="Urdu">Urdu (RTL)</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                      Passage Text <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <textarea
                      className="textarea-ui"
                      placeholder={`Enter ${section.language} passage text...`}
                      value={section.text}
                      onChange={(e) => onUpdateSection(idx, 'text', e.target.value)}
                      dir={section.dir}
                      lang={section.language === 'Kannada' ? 'kn' : section.language === 'Arabic' ? 'ar' : section.language === 'Urdu' ? 'ur' : undefined}
                      rows={4}
                      style={{
                        fontFamily: section.language === 'Kannada' ? 'var(--font-kannada)' : section.dir === 'rtl' ? 'Arial, sans-serif' : 'inherit',
                        fontSize: (section.language === 'Kannada' || section.dir === 'rtl') ? '1.05rem' : undefined,
                        lineHeight: section.language === 'Kannada' ? 1.85 : undefined,
                        borderColor: fieldErrors.customText && !section.text.trim() ? 'var(--danger)' : undefined
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}

            <Button type="button" variant="secondary" size="sm" onClick={onAddSection} style={{ alignSelf: 'flex-start' }}>
              <Plus size={15} /> Add Section
            </Button>
          </div>
        )}
      </Card>
    );
  }

  if (gameType === 'quiz') {
    const totalPoints = quizQuestions.reduce((acc, q) => acc + (parseInt(q.points, 10) || 1), 0);
    return (
      <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
          <div>
            <h2 className="section-heading">Quiz Questions Builder</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
              Create Multiple Choice (MCQ) or Text Input questions organized by section with custom timers and scoring.
            </p>
          </div>
          <span className="status-pill status-pill-upcoming font-mono-numbers">
            {quizQuestions.length} Question{quizQuestions.length === 1 ? '' : 's'} • {totalPoints} Pts
          </span>
        </div>

        {fieldErrors.quiz && (
          <div className="wizard-field-error" role="alert">
            <AlertCircle size={14} /> {fieldErrors.quiz}
          </div>
        )}

        {/* Smart Block & TSV Bulk Import */}
        <div style={{ padding: '1rem', background: 'var(--surface-2)', border: '1px dashed var(--border)', borderRadius: '10px' }}>
          <h3 style={{ fontSize: '0.94rem', fontWeight: '700', margin: '0 0 0.35rem 0' }}>
            Bulk Import Questions (Text Blocks or TSV)
          </h3>
          <div style={{ color: 'var(--text-secondary)', fontSize: '0.79rem', marginBottom: '0.65rem', lineHeight: 1.55 }}>
            <div>One question per block, separated by an empty line:</div>
            <div style={{ fontFamily: 'var(--font-mono)', marginTop: '0.35rem', padding: '0.55rem 0.7rem', borderRadius: '8px', background: 'var(--surface)', border: '1px solid var(--border)', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
{`Q: Multiple choice prompt  → * right option, - wrong options
Q: Typed answer prompt     → = accepted answer (one per line)
TRUE: / FALSE: statement   → true or false (one line)
MATCH: instruction         → pairs one per line: India = New Delhi
BLANK: sentence with [word] or [100/hundred] → fill in the blank
IMG: https://...           → optional image line inside any question block`}
            </div>
          </div>
          <textarea
            className="textarea-ui"
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={`Q: Capital of France?\n* Paris\n- London\n\nTRUE: The Earth orbits the Sun.\n\nBLANK: The capital of [France] is [Paris].\n\nMATCH: Country and capital\nIndia = New Delhi\nJapan = Tokyo`}
            style={{ marginBottom: '0.65rem', fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}
          />
          <Button type="button" variant="secondary" size="sm" onClick={onBulkImportQuiz} disabled={!bulkText.trim()}>
            Import Questions
          </Button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {quizQuestions.map((q, idx) => {
            const qType = q.type || 'mcq';
            const displayAccepted = Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.length > 0
              ? q.acceptedAnswers
              : [typeof q.correctAnswer === 'string' ? q.correctAnswer : ''];
            const pairsList = Array.isArray(q.pairs) && q.pairs.length > 0
              ? q.pairs
              : [{ left: '', right: '' }, { left: '', right: '' }];
            const blankPreview = qType === 'blank' ? parseBlankTemplate(q.template || q.question || '') : null;

            return (
              <div key={idx} style={{ padding: '1.15rem', background: 'var(--surface-2)', borderRadius: '10px', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                  <h3 style={{ fontSize: '0.96rem', fontWeight: '700', margin: 0 }}>Question {idx + 1}</h3>
                  {quizQuestions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveQuizQuestion(idx)}
                      aria-label={`Remove question ${idx + 1}`}
                      style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', display: 'inline-flex', padding: '0.2rem' }}
                    >
                      <Trash2 size={17} />
                    </button>
                  )}
                </div>

                <div className="responsive-2col" style={{ marginBottom: '0.85rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-secondary)' }}>Question Type</label>
                    <select
                      className="select-ui"
                      value={qType}
                      onChange={(e) => onUpdateQuizQuestion(idx, 'type', e.target.value)}
                      data-testid={`quiz-type-select-${idx}`}
                    >
                      <option value="mcq">Multiple Choice (MCQ)</option>
                      <option value="text">Typed Answer</option>
                      <option value="tf">True / False</option>
                      <option value="match">Match the Pairs</option>
                      <option value="blank">Fill in the Blank</option>
                    </select>
                  </div>
                  <Input
                    label="Section / Category"
                    placeholder="e.g. General, Math, History"
                    value={q.section || 'General'}
                    onChange={(e) => onUpdateQuizQuestion(idx, 'section', e.target.value)}
                  />
                </div>

                <Input
                  label={
                    qType === 'tf'
                      ? 'Statement (True or False)'
                      : (qType === 'match'
                          ? 'Matching Instruction'
                          : (qType === 'blank'
                              ? 'Sentence with [brackets] around blanks (use / for alternatives like [100/hundred])'
                              : 'Question Text'))
                  }
                  placeholder={
                    qType === 'tf'
                      ? 'e.g. Water boils at 100 degrees Celsius at sea level.'
                      : (qType === 'match'
                          ? 'e.g. Match each country to its capital city'
                          : (qType === 'blank'
                              ? 'e.g. The capital of [France] is [Paris]'
                              : 'Enter the question prompt...'))
                  }
                  value={qType === 'blank' ? (q.template ?? q.question ?? '') : (q.question ?? '')}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (qType === 'blank') {
                      onUpdateQuizQuestion(idx, { question: nextVal, template: nextVal });
                    } else {
                      onUpdateQuizQuestion(idx, 'question', nextVal);
                    }
                  }}
                  required
                  style={{ marginBottom: '0.85rem' }}
                />

                {/* Optional Reference Image (URL or Compressed Upload) */}
                <div style={{ marginBottom: '0.9rem', padding: '0.75rem 0.9rem', borderRadius: '10px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                      <ImageIcon size={14} /> Question Image (Optional)
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.35rem 0.7rem',
                          borderRadius: '8px',
                          background: 'var(--surface-2)',
                          border: '1px solid var(--border)',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: uploadingImgIdx === idx ? 'wait' : 'pointer',
                          color: 'var(--primary-text)'
                        }}
                      >
                        <Upload size={13} />
                        {uploadingImgIdx === idx ? 'Uploading...' : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          disabled={uploadingImgIdx === idx}
                          style={{ display: 'none' }}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setUploadingImgIdx(idx);
                            try {
                              const compressed = await compressImageFileToDataUrl(file);
                              const uploaded = await dbService.uploadQuizImage(compressed);
                              onUpdateQuizQuestion(idx, 'imageUrl', uploaded.imageUrl);
                              toast.success('Image compressed & attached cleanly.');
                            } catch (err) {
                              toast.error(err?.message || 'Unable to upload question image.');
                            } finally {
                              setUploadingImgIdx(null);
                            }
                          }}
                        />
                      </label>
                      {q.imageUrl && (
                        <button
                          type="button"
                          onClick={() => onUpdateQuizQuestion(idx, 'imageUrl', '')}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            padding: '0.35rem 0.6rem',
                            borderRadius: '8px',
                            background: 'var(--danger-bg)',
                            border: '1px solid var(--danger)',
                            color: 'var(--danger)',
                            fontSize: '0.76rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          <X size={13} /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <Input
                    placeholder="Paste https:// image URL (or use Upload Image above — uploads strip filenames)"
                    value={q.imageUrl || ''}
                    onChange={(e) => onUpdateQuizQuestion(idx, 'imageUrl', e.target.value)}
                    data-testid={`quiz-image-url-${idx}`}
                  />
                  {q.imageUrl && (
                    <div style={{ marginTop: '0.6rem' }}>
                      <QuizQuestionImage imageUrl={q.imageUrl} maxHeight="130px" allowZoom={false} />
                    </div>
                  )}
                </div>

                {qType === 'mcq' && (
                  <div style={{ marginBottom: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <label style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                        Answer Options (select radio button for correct option) <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      {(q.options || []).length < 6 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onUpdateQuizQuestion(idx, 'options', [...(q.options || []), ''])}
                        >
                          <Plus size={14} /> Add Option
                        </Button>
                      )}
                    </div>
                    <div className="responsive-2col">
                      {(q.options || ['', '', '', '']).map((opt, optIdx) => (
                        <div key={optIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <input
                            type="radio"
                            name={`correct-${idx}`}
                            aria-label={`Mark option ${optIdx + 1} as correct for question ${idx + 1}`}
                            checked={(q.correctOptionIndex ?? 0) === optIdx}
                            onChange={() => onUpdateQuizQuestion(idx, 'correctOptionIndex', optIdx)}
                            style={{ cursor: 'pointer', accentColor: 'var(--success)', width: '16px', height: '16px', flexShrink: 0 }}
                          />
                          <Input
                            placeholder={`Option ${optIdx + 1}`}
                            value={opt}
                            onChange={(e) => onUpdateQuizOption(idx, optIdx, e.target.value)}
                            required
                            style={{ borderColor: (q.correctOptionIndex ?? 0) === optIdx ? 'var(--success)' : undefined }}
                          />
                          {(q.options || []).length > 2 && (
                            <button
                              type="button"
                              aria-label={`Remove option ${optIdx + 1}`}
                              onClick={() => {
                                const next = q.options.filter((_, i) => i !== optIdx);
                                const nextCorrect = (q.correctOptionIndex ?? 0) >= next.length ? 0 : (q.correctOptionIndex ?? 0);
                                onUpdateQuizQuestion(idx, { options: next, correctOptionIndex: nextCorrect });
                              }}
                              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '0.2rem' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {qType === 'text' && (
                  <div style={{ marginBottom: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <label style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                        Accepted Answers (case-insensitive) <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const next = [...displayAccepted, ''];
                          onUpdateQuizQuestion(idx, 'acceptedAnswers', next);
                        }}
                      >
                        <Plus size={14} /> Add Accepted Answer
                      </Button>
                    </div>
                    <div style={{ display: 'grid', gap: '0.5rem' }}>
                      {displayAccepted.map((ansVal, aIdx) => (
                        <div key={aIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <Input
                            placeholder={`Accepted answer ${aIdx + 1}...`}
                            value={ansVal}
                            data-testid={`quiz-accepted-ans-${idx}-${aIdx}`}
                            onChange={(e) => {
                              const next = [...displayAccepted];
                              next[aIdx] = e.target.value;
                              onUpdateQuizQuestion(idx, {
                                acceptedAnswers: next,
                                correctAnswer: next[0] || ''
                              });
                            }}
                            required={aIdx === 0}
                            style={{ borderColor: 'var(--success)' }}
                          />
                          {displayAccepted.length > 1 && (
                            <button
                              type="button"
                              aria-label="Remove accepted answer"
                              onClick={() => {
                                const next = displayAccepted.filter((_, i) => i !== aIdx);
                                onUpdateQuizQuestion(idx, {
                                  acceptedAnswers: next,
                                  correctAnswer: next[0] || ''
                                });
                              }}
                              style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.25rem' }}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {qType === 'tf' && (
                  <div style={{ marginBottom: '0.85rem' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-secondary)', display: 'block', marginBottom: '0.45rem' }}>
                      Correct Statement Value <span style={{ color: 'var(--danger)' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                      {[
                        { label: 'TRUE', val: true },
                        { label: 'FALSE', val: false }
                      ].map((opt) => {
                        const active = (typeof q.correctAnswerBool === 'boolean' ? q.correctAnswerBool : (q.correctOptionIndex !== 1)) === opt.val;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            aria-pressed={active}
                            data-testid={`quiz-tf-btn-${idx}-${opt.val ? 'true' : 'false'}`}
                            onClick={() => {
                              onUpdateQuizQuestion(idx, {
                                correctAnswerBool: opt.val,
                                correctOptionIndex: opt.val ? 0 : 1
                              });
                            }}
                            style={{
                              padding: '0.55rem 1.2rem',
                              borderRadius: '10px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              border: `1.5px solid ${active ? 'var(--success)' : 'var(--border)'}`,
                              background: active ? 'var(--success-bg)' : 'var(--surface)',
                              color: active ? 'var(--success)' : 'var(--text-secondary)'
                            }}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {qType === 'match' && (
                  <div style={{ marginBottom: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <label style={{ fontSize: '0.82rem', fontWeight: '600', color: 'var(--text-secondary)' }}>
                        Matching Pairs (right side is automatically mixed up for contestants) <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      {pairsList.length < 8 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onUpdateQuizQuestion(idx, 'pairs', [...pairsList, { left: '', right: '' }])}
                        >
                          <Plus size={14} /> Add Pair
                        </Button>
                      )}
                    </div>
                    <div style={{ display: 'grid', gap: '0.55rem' }}>
                      {pairsList.map((pair, pIdx) => (
                        <div key={pIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <Input
                            placeholder={`Left item ${pIdx + 1} (e.g. India)`}
                            value={pair.left || ''}
                            onChange={(e) => {
                              const next = pairsList.map((p, i) => (i === pIdx ? { ...p, left: e.target.value } : p));
                              onUpdateQuizQuestion(idx, 'pairs', next);
                            }}
                            style={{ flex: '1 1 180px' }}
                            required
                          />
                          <span style={{ fontWeight: 800, color: 'var(--text-muted)' }}>=</span>
                          <Input
                            placeholder={`Match ${pIdx + 1} (e.g. New Delhi)`}
                            value={pair.right || ''}
                            onChange={(e) => {
                              const next = pairsList.map((p, i) => (i === pIdx ? { ...p, right: e.target.value } : p));
                              onUpdateQuizQuestion(idx, 'pairs', next);
                            }}
                            style={{ flex: '1 1 180px', borderColor: 'var(--success)' }}
                            required
                          />
                          {pairsList.length > 2 && (
                            <button
                              type="button"
                              aria-label={`Remove pair ${pIdx + 1}`}
                              onClick={() => onUpdateQuizQuestion(idx, 'pairs', pairsList.filter((_, i) => i !== pIdx))}
                              style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.2rem' }}
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {qType === 'blank' && (
                  <div style={{ marginBottom: '0.85rem', padding: '0.75rem 0.9rem', borderRadius: '8px', background: 'var(--surface)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                      Preview Shown to Contestants:
                    </div>
                    <div style={{ fontSize: '0.92rem', marginBottom: '0.5rem' }}>
                      {blankPreview?.displayPrompt || 'Write a sentence with [bracketed] answers above.'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                      {(blankPreview?.blanks || []).length === 0 ? (
                        <span style={{ fontSize: '0.78rem', color: 'var(--danger)' }}>
                          No blanks detected yet. Wrap target words in [brackets].
                        </span>
                      ) : (
                        blankPreview.blanks.map((entry, bIdx) => {
                          const alts = Array.isArray(entry) ? entry : (entry?.accepted || []);
                          return (
                            <span
                              key={bIdx}
                              style={{
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                padding: '0.18rem 0.55rem',
                                borderRadius: '999px',
                                background: 'var(--success-bg)',
                                color: 'var(--success)'
                              }}
                            >
                              Blank {bIdx + 1}: {alts.join(' / ')}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                <div className="responsive-2col" style={{ maxWidth: '460px' }}>
                  <Input
                    type="number"
                    min="5"
                    max="600"
                    label="Time Limit (Seconds)"
                    value={q.timeLimitSec}
                    onChange={(e) => {
                      const raw = e.target.value;
                      onUpdateQuizQuestion(idx, 'timeLimitSec', raw === '' ? '' : parseInt(raw, 10));
                    }}
                    hint="Minimum 5 seconds per question."
                    required
                  />
                  <Input
                    type="number"
                    min="1"
                    label="Points"
                    value={q.points}
                    onChange={(e) => onUpdateQuizQuestion(idx, 'points', parseInt(e.target.value, 10) || 1)}
                    required
                  />
                </div>
              </div>
            );
          })}

          <Button type="button" variant="secondary" size="sm" onClick={onAddQuizQuestion} style={{ alignSelf: 'flex-start' }}>
            <Plus size={15} /> Add Question
          </Button>
        </div>
      </Card>
    );
  }

  if (gameType === 'map') {
    return (
      <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.85rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
          <div>
            <h2 className="section-heading">Map Locations Configuration</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
              Build custom target coordinates, import sets, or pick calibrated pins interactively.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button type="button" size="sm" onClick={onOpenNewMapSetModal}>
              <Plus size={14} /> New Map Set Builder
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={onOpenMapPresetsModal}>
              <Globe size={14} /> Geography Library
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setShowMapBulk(!showMapBulk)}>
              <BookOpen size={14} /> {showMapBulk ? 'Hide Bulk Import' : 'Bulk Import'}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setMapLocations([...mapLocations, { prompt: '', lat: 20, lng: 0, radiusKm: 500, fact: '' }])}
            >
              <Plus size={14} /> Add Custom
            </Button>
          </div>
        </div>

        <div className="responsive-2col" style={{ background: 'var(--surface-2)', padding: '1rem 1.15rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label htmlFor="map-category-select" style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)' }}>
              Target Map Category
            </label>
            <select
              id="map-category-select"
              className="select-ui"
              value={mapCategory}
              onChange={(e) => setMapCategory(e.target.value)}
            >
              <option value="india-states">India: States &amp; Union Territories</option>
              <option value="india-cities">India: Major Cities (60+)</option>
              <option value="india-tourist">India: Famous Tourist Places (60+)</option>
              <option value="countries-world">Countries of the World</option>
              <option value="mountain-ranges">Mountain Ranges</option>
              <option value="oceans-seas-lakes">Oceans, Seas &amp; Lakes</option>
              <option value="deserts">Deserts</option>
              <option value="grasslands-plains">Grasslands &amp; Plains</option>
              <option value="plateaus-basins">Plateaus &amp; Basins</option>
            </select>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)' }}>Question Mode</label>
            <div className="segmented-tabs" role="group" aria-label="Map Question Mode">
              <button
                type="button"
                onClick={() => setMapQuestionType('find-on-map')}
                className={`segmented-tab${mapQuestionType === 'find-on-map' ? ' is-active' : ''}`}
                style={{ flex: 1 }}
              >
                Find it on the map
              </button>
              <button
                type="button"
                onClick={() => setMapQuestionType('name-the-place')}
                className={`segmented-tab${mapQuestionType === 'name-the-place' ? ' is-active' : ''}`}
                style={{ flex: 1 }}
              >
                Name the place
              </button>
            </div>
          </div>
        </div>

        {showMapBulk && (
          <div style={{ background: 'var(--surface-2)', padding: '1rem', borderRadius: '10px', border: '1px dashed var(--border)' }}>
            <h3 style={{ fontSize: '0.94rem', fontWeight: '700', margin: '0 0 0.35rem 0' }}>Bulk Import Map Locations</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '0.65rem' }}>
              One per line: <code>Prompt | Latitude | Longitude | AllowedRadiusKm | EducationalFact</code>
            </p>
            <textarea
              className="textarea-ui"
              rows={4}
              value={mapBulkText}
              onChange={(e) => setMapBulkText(e.target.value)}
              placeholder={'Tokyo, Japan | 35.6762 | 139.6503 | 150 | Most populous city in the world\nPyramids of Giza | 29.9792 | 31.1342 | 80 | Oldest of the Seven Wonders'}
              style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', marginBottom: '0.65rem' }}
            />
            <Button type="button" size="sm" onClick={onBulkImportMap} disabled={!mapBulkText.trim()}>
              Import Into Tournament
            </Button>
          </div>
        )}

        {fieldErrors.map && (
          <div className="wizard-field-error" role="alert">
            <AlertCircle size={14} /> {fieldErrors.map}
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {mapLocations.map((loc, idx) => (
            <div key={idx} style={{ background: 'var(--surface-2)', padding: '1.15rem', borderRadius: '10px', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{
                    background: 'var(--primary-solid)',
                    color: '#fff',
                    borderRadius: '50%',
                    width: '24px',
                    height: '24px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.75rem',
                    fontWeight: '700'
                  }}>
                    {idx + 1}
                  </span>
                  <h3 style={{ fontSize: '0.96rem', fontWeight: '700', margin: 0 }}>{loc.prompt || `Location ${idx + 1}`}</h3>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                  <Button type="button" variant="secondary" size="sm" onClick={() => onOpenMapPicker(idx)}>
                    <MapPin size={13} /> Pick on Map
                  </Button>
                  {mapLocations.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setMapLocations(mapLocations.filter((_, i) => i !== idx))}
                      aria-label={`Delete location ${idx + 1}`}
                      style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.35rem', display: 'inline-flex' }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>

              <div className="responsive-2col" style={{ marginBottom: '0.85rem' }}>
                <Input
                  label="Location Prompt / Target Name"
                  value={loc.prompt}
                  placeholder="e.g. Spot Mumbai, India"
                  onChange={(e) => {
                    const updated = [...mapLocations];
                    updated[idx] = { ...updated[idx], prompt: e.target.value };
                    setMapLocations(updated);
                  }}
                  required
                />
                <Input
                  label="Study Fact / Hint (Revealed after answer)"
                  value={loc.fact || ''}
                  placeholder="e.g. Financial capital of India"
                  onChange={(e) => {
                    const updated = [...mapLocations];
                    updated[idx] = { ...updated[idx], fact: e.target.value };
                    setMapLocations(updated);
                  }}
                />
              </div>

              <div className="responsive-3col" style={{ alignItems: 'start' }}>
                <Input
                  type="number"
                  step="any"
                  min="-90"
                  max="90"
                  label="Latitude (-90 to 90)"
                  value={loc.lat}
                  onChange={(e) => {
                    const updated = [...mapLocations];
                    const parsed = e.target.value === '' ? '' : parseFloat(e.target.value);
                    updated[idx] = { ...updated[idx], lat: parsed };
                    setMapLocations(updated);
                  }}
                  required
                />
                <Input
                  type="number"
                  step="any"
                  min="-180"
                  max="180"
                  label="Longitude (-180 to 180)"
                  value={loc.lng}
                  onChange={(e) => {
                    const updated = [...mapLocations];
                    const parsed = e.target.value === '' ? '' : parseFloat(e.target.value);
                    updated[idx] = { ...updated[idx], lng: parsed };
                    setMapLocations(updated);
                  }}
                  required
                />
                <div>
                  <Input
                    type="number"
                    min="1"
                    label="Allowed Radius (km)"
                    value={loc.radiusKm}
                    onChange={(e) => {
                      const updated = [...mapLocations];
                      updated[idx] = { ...updated[idx], radiusKm: parseInt(e.target.value, 10) || 50 };
                      setMapLocations(updated);
                    }}
                    required
                  />
                  <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.4rem', flexWrap: 'wrap' }}>
                    {[
                      { label: 'Landmark (80km)', r: 80 },
                      { label: 'City (180km)', r: 180 },
                      { label: 'Country (600km)', r: 600 }
                    ].map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          const updated = [...mapLocations];
                          updated[idx] = { ...updated[idx], radiusKm: preset.r };
                          setMapLocations(updated);
                        }}
                        style={{
                          padding: '0.2rem 0.5rem',
                          borderRadius: '5px',
                          background: loc.radiusKm === preset.r ? 'var(--primary-solid)' : 'var(--surface)',
                          color: loc.radiusKm === preset.r ? '#fff' : 'var(--text-secondary)',
                          border: '1px solid var(--border)',
                          fontSize: '0.72rem',
                          fontWeight: '600',
                          cursor: 'pointer'
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  if (gameType === 'crossword') {
    const lines = crosswordText.split('\n').filter(l => l.trim());
    const invalidLine = lines.find(l => l.indexOf(' ') === -1 || !l.slice(0, l.indexOf(' ')).trim() || !l.slice(l.indexOf(' ') + 1).trim());

    return (
      <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
          <div>
            <h2 className="section-heading">Crossword Words &amp; Clues</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
              Enter one <code>word clue</code> pair per line (word followed by a space and clue text).
            </p>
          </div>
          <span className="status-pill status-pill-upcoming font-mono-numbers">
            {lines.length} Clue Pair{lines.length === 1 ? '' : 's'}
          </span>
        </div>

        <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          <strong>Example format:</strong>{' '}
          <code>planet Celestial body orbiting a star</code> • <code>atom Smallest unit of a chemical element</code>
        </div>

        <div>
          <textarea
            className="textarea-ui"
            aria-label="Crossword words and clues"
            value={crosswordText}
            onChange={(e) => setCrosswordText(e.target.value)}
            placeholder={'planet Celestial body orbiting a star\natom Smallest unit of a chemical element'}
            rows={9}
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.86rem',
              lineHeight: '1.55',
              borderColor: fieldErrors.crossword || invalidLine ? 'var(--danger)' : undefined
            }}
            required
          />
          {(fieldErrors.crossword || invalidLine) && (
            <div className="wizard-field-error" role="alert">
              <AlertCircle size={14} /> {fieldErrors.crossword || `Invalid format on line: "${invalidLine}". Expected "word clue".`}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <Button type="button" variant="secondary" size="sm" onClick={onPreviewCrossword} style={{ alignSelf: 'flex-start' }}>
            Preview Crossword Grid
          </Button>

          {crosswordPreview && (
            <div style={{ padding: '1rem', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '10px', display: 'flex', justifyContent: 'center', overflowX: 'auto' }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${crosswordPreview[0].length}, 30px)`,
                gridTemplateRows: `repeat(${crosswordPreview.length}, 30px)`,
                border: '2px solid var(--border)',
                backgroundColor: '#000'
              }}>
                {crosswordPreview.map((row, r) =>
                  Array.from(row).map((cell, c) => (
                    <div
                      key={`${r},${c}`}
                      style={{
                        width: '30px',
                        height: '30px',
                        backgroundColor: cell === '-' ? '#1a1a2e' : '#ffffff',
                        border: cell === '-' ? 'none' : '1px solid #333',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#000000',
                        fontWeight: 'bold',
                        textTransform: 'uppercase'
                      }}
                    >
                      {cell !== '-' ? cell : ''}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </Card>
    );
  }

  return null;
};

export default TournamentFormatConfig;
