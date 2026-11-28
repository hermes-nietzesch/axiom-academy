# AXIOM — AI Engineering, Evaluation & Clinical Intelligence Academy

**Sprint 0.1 (v0.1.0-sprint0)** · Feature branch `feat/sprint-0-platform-foundation`

AXIOM is an interactive self-paced learning academy built as an illustrated textbook, deterministic Python instrument bench, and observable-evidence workbench for AI evaluation and software engineering.

---

## Implemented in Sprint 0.1

- **Mission Control & Connected 12-Module SVG Prerequisite Map (`/`)**: One dominant dynamic Next Mission card (`computeNextAction`), SVG prerequisite dependency paths (`M01`–`M12` with `M01` `Available (1/9)` and `M02`–`M12` truthfully marked `not_yet_published`), and a 5-capability mastery summary (`Recognition`, `Understanding`, `Implementation`, `Transfer`, `Retention`).
- **Module Overview (`/modules/:id`)**: M01 diagnostic and Lesson 01 launch cards, per-objective 5-dimension mastery table, and planned sequence for M02–M12.
- **M01 Baseline Diagnostic (`/learn/M01/diagnostic`)**: 3 execution-trace/semantics prompts plus an optional stretch debugging lab (`M01-diag-debug`, calibration-only — never awards lesson mastery).
- **M01 Lesson 01 (`/learn/M01/M01-L01`) — Focus Mode & Workbench Mode**:
  - **Focus Mode (default):** Centered `~74ch` textbook canvas rendered declaratively via B2 `BlockRenderer` (`12` reusable block types), collapsible Curriculum & Objectives and Notes & Scratchpad drawers (collapsed by default on `<960px` mobile), and zero sticky bottom console.
  - **Workbench Mode:** Segmented toggle preserving scroll position, active anchor, and notes/code drafts across side-by-side lesson brief and interactive lab/scratchpad panes with keyboard-resizable `role="separator"`.
  - **Interactive Instruments & Labs:** `"9" > "81"` hook + traceback preview, Predict-Before-Reveal challenge, **Instrument A** (`NameBindingStepper` — editable safe line stepper with SVG namespace arrows, Predict-Before-Step, and Pyodide verification), **Instrument B** (`TypeConversionPlayground` — safe literal parser, predict-before-evaluate, and Pyodide verification), `EditableExperiment` (3 presets), worked example, faded guided practice, two **top-level-only** independent labs (`M01-L01-lab1` & `lab2` with `v2` assessment retest variants), locked first-attempt `MisconceptionQuiz` (`v1` + `v2`), and `UnderstandingCheck`.
- **Hardened Browser Python Runtime (`public/python-runner.html`, `src/features/python/`)**:
  - Self-hosted **Pyodide `v0.29.5`** assets copied to `public/pyodide/v0.29.5/` by `scripts/copy-pyodide.mjs` (zero runtime CDN dependency).
  - Executes inside an opaque-origin `<iframe src="/python-runner.html" sandbox="allow-scripts">` (no `allow-same-origin`) + strict CSP (`connect-src 'none'`) + classic `blob:` Web Worker with locked-down network/storage globals.
  - Fresh Pyodide instance spawned per `gradeLab(...)` call with per-case isolated `__main__` namespaces, JS-side canonical test assertions, `5,000 ms` execution timeout (`45,000 ms` init timeout cleared on `running`), immediate `Stop`, and `16,384`-char output cap.
- **Schema v2 Evidence Persistence & Spaced Review (`/review`, `/settings`, `/portfolio`)**:
  - `schemaVersion: 2` in IndexedDB (`axiom_academy_v1`) + synchronous `localStorage` (`axiom_progress_v2`) mirror, newest-`updatedAt` conflict resolution, automatic `v1 -> v2` migration (`legacyUnverified: true`), and corrupt-payload quarantine (`axiom_progress_quarantine_v2` recoverable in `/settings`).
  - Rule-based `[1, 3, 7, 14, 30]`-day review heuristic with early-practice protection and explicit self-reported retention boundary.
- **Exam Demo & Manual ChatGPT Brief (`/exam/:module`)**: Explicitly labeled `DEMO — NO LIVE EXAMINER`, 100-point anchored rubric, offline 3-prompt walkthrough, and Markdown brief exporter separating `historicalIndependentPass` from untested `currentCode` inside dynamically sized backtick fences.

---

## Pinned Dependency & Runtime Versions

- **Node.js:** `.nvmrc` pinned to `22.19.0` (`"engines": { "node": ">=22.19.0 <23 || >=24.0.0" }`)
- **Runtime (`dependencies`):** `react@19.3.1`, `react-dom@19.3.1`, `react-router-dom@7.18.7`, `zod@4.6.7`, `idb@8.0.4`, `lucide-react@1.82.0`, `codemirror@6.0.2`, `@codemirror/view@6.44.2`, `@codemirror/state@6.7.6`, `@codemirror/lang-python@6.2.1`, `@codemirror/language@6.13.1`, `@codemirror/commands@6.11.2`, `@lezer/highlight@1.2.5`
- **Tooling (`devDependencies`):** `vite@8.4.0`, `@vitejs/plugin-react@6.3.0`, `typescript@5.9.3`, `vitest@5.1.2`, `jsdom@29.0.0`, `@testing-library/react@16.3.3`, `@testing-library/jest-dom@8.0.0`, `@playwright/test@1.65.1`, `@axe-core/playwright@4.14.1`, `pyodide@0.29.5`

---

## Local Setup, Development & Verification

### Prerequisites
- Node.js `22.19.0` (see `.nvmrc`) and npm `>= 10`
- Optional: local `python` 3 on `PATH` for the optional CPython sanity check in `pythonExamples.test.ts` (Node tests run against pinned `pyodide@0.29.5` directly)

### Install & Run
```bash
npm install   # automatically runs scripts/copy-pyodide.mjs to populate public/pyodide/v0.29.5/
npm run dev
```

### Typecheck, Build & Automated Tests
```bash
npm run typecheck
npm run test
npm run build
npx playwright install chromium   # once if browser binary is not yet installed
npm run test:e2e
```

### Production Preview
```bash
npm run preview -- --port 4173
```

---

## Netlify Deployment Instructions

`netlify.toml` configures static SPA hosting and strict CSP headers:
- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **SPA redirect:** `/* -> /index.html (200)`
- **Headers:** Strict CSP on `/*` (`X-Frame-Options: DENY`, `connect-src 'self'`, `frame-ancestors 'none'`) and isolated sandbox CSP on `/python-runner.html` (`X-Frame-Options: SAMEORIGIN`, `connect-src 'none'`, `frame-ancestors 'self'`).
- **Environment variables:** None required. Zero API keys or Netlify Functions are deployed.

---

## Documentation & Handoff Index

- [`docs/MASTER_SPEC.md`](docs/MASTER_SPEC.md) — Canonical product, curriculum, and engineering specification
- [`docs/DECISIONS.md`](docs/DECISIONS.md) — Architecture Decision Records (including ADR-002 sandbox verification)
- [`docs/BLOCK_SCHEMA.md`](docs/BLOCK_SCHEMA.md) — Sprint 0.1B declarative B2 block schema contract
- [`docs/SPRINT_0_1A_REPORT.md`](docs/SPRINT_0_1A_REPORT.md) — Sprint 0.1A verification report
- [`docs/SPRINT_0_1_HANDOFF.md`](docs/SPRINT_0_1_HANDOFF.md) — Complete Sprint 0.1 acceptance matrix, benchmarks, CSP, and migration guide
- [`docs/QA_LOG.md`](docs/QA_LOG.md) — Verification logs and curated screenshot index
