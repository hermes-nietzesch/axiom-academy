# AXIOM Design System (Sprint 0.1C)

AXIOM uses a **minimalist editorial textbook + scientific instrument** visual system inspired by interactive technical journalism (Distill, Explorable Explanations, Brilliant). Light mode (`data-theme="light"`) is the default paper-first canvas; dark mode (`data-theme="dark"`) is a calibrated evening graphite studio.

---

## 1. Self-Hosted Editorial Typography

All fonts are self-hosted via `@fontsource/*` packages imported in `src/main.tsx`. Zero external `fonts.googleapis.com` or `fonts.gstatic.com` network requests are permitted, allowing `netlify.toml` to enforce `style-src 'self' 'unsafe-inline'; font-src 'self';`.

| Role | Token | Font Family | Pinned Package | Weights |
| :--- | :--- | :--- | :--- | :--- |
| Editorial Headings | `--font-serif` | `'Source Serif 4', Georgia, serif` | `@fontsource/source-serif-4@5.3.1` | `400`, `600`, `700` |
| Body & UI | `--font-sans` | `'IBM Plex Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` | `@fontsource/ibm-plex-sans@5.3.0` | `400`, `500`, `600` |
| Code & Telemetry | `--font-mono` | `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` | `@fontsource/jetbrains-mono@5.3.0` | `400`, `500`, `600` |

### Type Scale & Measure

| Element | CSS Rule | Value |
| :--- | :--- | :--- |
| Page Title (`h1`) | `clamp(1.95rem, 3vw, 2.5rem)` | `31.2px – 40px` (`Source Serif 4`, weight `600`) |
| Chapter Title (`.editorial-chapter-title`) | `clamp(1.625rem, 2.4vw, 2rem)` | `26px – 32px` (`Source Serif 4`, weight `600`) |
| Section Heading (`h2`) | `clamp(1.25rem, 2vw, 1.5rem)` | `20px – 24px` (`Source Serif 4`, weight `600`) |
| Subheading (`h3`) | `1.08rem` | `17.28px` (`IBM Plex Sans`, weight `600`) |
| Body Prose (`.prose`) | `1.0625rem`, `line-height: 1.72`, `max-width: 70ch` | `17px` comfortable reading measure |
| Code (`code`, `pre`) | `0.9rem` | `14.4px` (`JetBrains Mono`, `tabular-nums`) |
| Secondary Metadata (`.text-meta`, `.editorial-meta`) | `0.85rem` | `13.6px` |

---

## 2. Color Tokens & Verified WCAG 2.2 AA Contrast

### Light Theme (`:root, html[data-theme='light']`)

Warm editorial paper canvas (`#F8F6F1`) with terracotta primary accent (`#9E4A2B`), sage secondary (`#3D5B4B`), and indigo tertiary (`#46487D`).

| Token | Value | Contrast on `--bg-canvas` (`#F8F6F1`) | Contrast on `--bg-recessed` (`#EFEBE3`) | Contrast on `--bg-surface` (`#FFFFFF`) |
| :--- | :--- | :---: | :---: | :---: |
| `--text-primary` | `#202831` | `13.80:1` | `12.53:1` | `14.90:1` |
| `--text-secondary` | `#4B5560` | `7.03:1` | `6.38:1` | `7.59:1` |
| `--text-muted` | `#525B65` | `6.39:1` | `5.80:1` | `6.90:1` |
| `--accent-primary` | `#9E4A2B` | `5.61:1` | `5.09:1` | `6.05:1` |
| `--accent-sage` | `#3D5B4B` | `6.95:1` | `6.32:1` | `7.51:1` |
| `--accent-indigo` | `#46487D` | `7.83:1` | `7.11:1` | `8.46:1` |
| `--amber` | `#7D4D0B` | `6.62:1` | `6.01:1` (`5.48:1` on `--amber-soft`) | `7.15:1` |
| `--pass` | `#355E4B` | `6.81:1` | `6.19:1` | `7.36:1` |
| `--fail` | `#A8383B` | `5.90:1` | `5.36:1` | `6.38:1` |
| `--border-strong` | `#877F73` | `3.66:1` (non-text) | `3.32:1` (non-text) | `3.95:1` (non-text) |

Button ink contrast:
- `#FFFFFF` (`--accent-primary-ink`) on `#9E4A2B` (`--accent-primary`): **`6.05:1`**
- `#FFFFFF` (`--accent-primary-ink`) on `#833B20` (`--accent-primary-hover`): **`8.04:1`**

Surface tokens:
- `--bg-canvas`: `#F8F6F1`
- `--bg-surface`: `#FFFFFF`
- `--bg-recessed`: `#EFEBE3`
- `--bg-elevated`: `#F4F1EA`
- `--bg-code`: `#F3EFE7`
- `--border-subtle`: `#DDD8CF`

### Dark Theme (`html[data-theme='dark']`)

Deep slate-graphite studio (`#15191E`) with warm clay primary (`#DFA082`), sage (`#8EB39C`), and soft indigo (`#AAA5DB`).

| Token | Value | Contrast on `--bg-canvas` (`#15191E`) | Contrast on `--bg-recessed` (`#272E36`) | Contrast on `--bg-surface` (`#1D232A`) |
| :--- | :--- | :---: | :---: | :---: |
| `--text-primary` | `#F0EEE8` | `15.21:1` | `11.83:1` | `13.65:1` |
| `--text-secondary` | `#C5CBD2` | `10.80:1` | `8.39:1` | `9.69:1` |
| `--text-muted` | `#9BA5B0` | `7.06:1` | `5.49:1` | `6.34:1` |
| `--accent-primary` | `#DFA082` | `7.98:1` | `6.20:1` (`5.07:1` on `--accent-soft`) | `7.16:1` |
| `--accent-sage` | `#8EB39C` | `7.63:1` | `5.93:1` | `6.85:1` |
| `--accent-indigo` | `#AAA5DB` | `7.66:1` | `5.96:1` | `6.87:1` |
| `--amber` | `#E2B46B` | `9.22:1` | `7.17:1` | `8.28:1` |
| `--pass` | `#8EB39C` | `7.63:1` | `5.93:1` | `6.85:1` |
| `--fail` | `#EB989B` | `7.98:1` | `6.21:1` (`5.00:1` on `--fail-soft`) | `7.16:1` |

Button ink contrast:
- `#1C120C` (`--accent-primary-ink`) on `#DFA082` (`--accent-primary`): **`8.31:1`**
- `#1C120C` (`--accent-primary-ink`) on `#E8B297` (`--accent-primary-hover`): **`9.85:1`**

Surface tokens:
- `--bg-canvas`: `#15191E`
- `--bg-surface`: `#1D232A`
- `--bg-recessed`: `#272E36`
- `--bg-elevated`: `#232A32`
- `--bg-code`: `#11151A`
- `--border-subtle`: `#343C45`
- `--border-strong`: `#6A7684`

---

## 3. Spacing, Surfaces & Editorial Classes

- **Spacing Scale**: `--space-1` (`0.25rem`) through `--space-12` (`3rem`), prioritizing calm vertical breathing room (`--space-6` / `--space-8` between chapters and sections).
- **Whisper-Quiet Borders & Layering**: Surfaces pair `1px solid var(--border-subtle)` with restrained shadows (`--shadow-sm` / `--shadow-md`) instead of heavy boxes or decorative gradients.
- **Mobile Touch Targets**: Under `@media (max-width: 960px)`, `.btn`, `.btn-sm`, `.nav-link`, `.segmented-btn`, `.choice-option`, `.lesson-toc-link`, and `.chapter-stepper-item` enforce `min-height: 44px`.
- **Editorial Component Classes** (`src/styles/components.css` & `layout.css`):
  - `.editorial-chapter`, `.editorial-chapter-title`: Centered `70ch` editorial reading flow.
  - `.chapter-stepper`, `.chapter-stepper-item`: Multi-chapter navigation bar with `.active` and `.completed` states.
  - `.chapter-nav-rail`, `.drawer-panel`: Sticky desktop / collapsible mobile drawers for curriculum outline and scratchpad.
  - `.type-token` (`.type-token-int`, `.type-token-float`, `.type-token-str`, `.type-token-bool`, `.type-token-none`): Monospaced Python type pills.
  - `.visual-stage`: Recessed framing stage for interactive SVG instruments.
  - `.progress-bar-track`, `.progress-bar-fill`: Accessible linear progress bar for Pyodide downloads and chapter progress.
- **Reduced Motion**: Respects both `@media (prefers-reduced-motion: reduce)` and `html[data-reduced-motion='true']`, collapsing animations/transitions to `0ms`/`0.001ms`.

---

## 4. Avoided Anti-Patterns

- **No external font CDNs**: Eliminated Google Fonts `<link>` tags and CSP allowlists.
- **No SaaS KPI walls or XP clutter**: Evidence summaries use factual objective/dimension counts with explicit status text alongside color/icons (never color-only state).
- **No persistent sticky bottom overlays**: Focus Mode keeps the reading canvas unobstructed on both desktop and `360px`/`390px` mobile viewports.
- **No monospace overuse**: `JetBrains Mono` is reserved strictly for code, Python values/types, and compact telemetry identifiers; narrative prose remains in `IBM Plex Sans` and headings in `Source Serif 4`.
