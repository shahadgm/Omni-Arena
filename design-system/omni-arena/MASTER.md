# Omni Arena — Unified Design System

> **Single Source of Truth:** Synchronized with `src/index.css` and `index.html`.
> Always use semantic CSS variables from `src/index.css` instead of hardcoded colors or neon effects.

---

## 1. Color Tokens (Dark Default + Light Theme)

| Role | Dark Mode | Light Mode | CSS Variable |
| :--- | :--- | :--- | :--- |
| Canvas Background | `#090912` | `#F8FAFC` | `--bg` |
| Surface / Card | `#12121E` | `#FFFFFF` | `--surface` |
| Surface Secondary | `#1A1A2B` | `#F1F5F9` | `--surface-2` |
| Surface Hover | `#222238` | `#E2E8F0` | `--surface-hover` |
| Border | `#28283D` | `#CBD5E1` | `--border` |
| Primary Accent | `#6366F1` | `#4F46E5` | `--primary` |
| Primary Solid (White Text) | `#4F46E5` | `#4F46E5` | `--primary-solid` |
| Text Primary | `#F8FAFC` | `#0F172A` | `--text` |
| Text Secondary | `#94A3B8` | `#475569` | `--text-2` |
| Text Tertiary (AA Safe) | `#8E9CB2` | `#4E5D73` | `--text-3` |
| Success | `#10B981` | `#047857` | `--success` |
| Warning | `#F59E0B` | `#B45309` | `--warning` |
| Danger | `#F43F5E` | `#B91C1C` | `--danger` |
| Focus Ring | `#818CF8` | `#4338CA` | `--focus` |

### Discipline Signature Colors
- Typing: `--disc-typing` / `--disc-typing-solid` (`#0E7490`)
- Quiz: `--disc-quiz` / `--disc-quiz-solid` (`#6D28D9`)
- Map / Geography: `--disc-map` / `--disc-map-solid` (`#047857`)
- Crosswords: `--disc-crossword` / `--disc-crossword-solid` (`#B45309`)
- Logic Puzzles: `--disc-puzzle` / `--disc-puzzle-solid` (`#BE123C`)

---

## 2. Typography
- **Body / UI:** `Plus Jakarta Sans`, system sans (`--font-main`)
- **Display / Headings:** `Space Grotesk`, `Plus Jakarta Sans` (`--font-display`, weights `600`, `700`)
- **Numeric / Code / Timers:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` (`.font-mono-numbers`)

---

## 3. Spacing, Radii & Elevation
- **Spacing:** `--space-xs` (`0.25rem`), `--space-sm` (`0.5rem`), `--space-md` (`1rem`), `--space-lg` (`1.5rem`), `--space-xl` (`2rem`), `--space-2xl` (`3rem`)
- **Radii:** `--radius-sm` (`6px`), `--radius-md` (`8px`), `--radius-lg` (`12px`), `--radius-xl` (`16px`)
- **Shadows:** `--shadow-sm`, `--shadow-md`, `--shadow-lg` (theme-aware)

---

## 4. Accessibility & Quality Checklist
- Visible `:focus-visible` outlines on all interactive controls (`.btn-ui`, `.input-ui`, links, custom widgets).
- WCAG AA 4.5:1 text contrast in both dark and light modes.
- Modals require `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape` dismissal, and focus management.
- `@media (prefers-reduced-motion: reduce)` honored globally.
- Clean responsive layouts from `360px` through `1440px` without horizontal page overflow.
