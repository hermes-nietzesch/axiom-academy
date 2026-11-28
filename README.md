# AXIOM — AI Engineering, Evaluation & Clinical Intelligence Academy

**Sprint 0 Vertical Slice (v0.1.0-sprint0)** · Feature branch `feat/sprint-0-platform-foundation`

AXIOM is an interactive self-paced learning academy built for deep technical understanding, durable retention, and demonstrable competence in Python programming, AI evaluation, and clinical intelligence.

---

## Implemented in Sprint 0

- **Mission Control & 12-Module Dependency Map (`/`)**: Honest module status (`M01` partial, `M02`–`M12` marked `not yet published` with zero fabricated lessons), dynamic next-action guidance, accessible Dark (graphite/navy) and Light (warm archival paper) themes, and reduced-motion support.
- **Module Overview (`/modules/:id`)**: M01 diagnostic and Lesson 01 launch cards, per-objective mastery table, and honest planned sequence for M02–M12.
- **M01 Baseline Diagnostic (`/learn/M01/diagnostic`)**: 3 execution-trace/semantics prompts plus an interactive Python debugging lab (`M01-diag-debug`) with deterministic grading and explanations.
- **M01 Lesson 01 (`/learn/M01/M01-L01`)**: *"Mission 01 — Make the machine think in variables"* featuring:
  - Predict-Before-Reveal challenge
  - 2 interactive mental-model instruments (`VariableMemoryVisualizer` and `ExecutionTraceStepper`)
  - Worked example & guided practice
  - 2 deterministic browser Python labs (synthetic evaluation score parser + non-clinical parcel dispatch weight normalizer)
  - 5-question misconception retrieval check & primary Python 3 documentation citations
- **Isolated Browser Python Runtime (`src/workers/python.worker.ts`)**: Lazy-loaded Pyodide `v0.29.5` (Python 3.13 WASM) in an isolated Web Worker with 5-second execution timeout, immediate `Stop` worker termination, and 16 KB output cap.
- **Local Progress & Spaced Review (`/review`, `/settings`, `/portfolio`)**: IndexedDB + `localStorage` mirror, independent vs assisted mastery tracking, rule-based `[1, 3, 7, 14, 30]`-day review heuristic, and Zod-validated JSON export/import.
- **Exam Demo & Manual ChatGPT Brief (`/exam/:module`)**: Explicitly labeled `DEMO — NO LIVE EXAMINER` with 100-point anchored rubric and live Markdown brief export.

---

## Pinned Dependency Versions

### Runtime (`dependencies`)
- `react`: `19.3.1`
- `react-dom`: `19.3.1`
- `react-router-dom`: `7.18.7`
- `zod`: `4.6.7`
- `lucide-react`: `1.82.0`
- `idb`: `8.0.4`
- `codemirror`: `6.0.2`
- `@codemirror/view`: `6.44.2`
- `@codemirror/state`: `6.7.6`
- `@codemirror/lang-python`: `6.2.1`
- `@codemirror/language`: `6.13.1`
- `@codemirror/commands`: `6.11.2`
- `@lezer/highlight`: `1.2.5`

### Tooling (`devDependencies`)
- `vite`: `8.4.0`
- `@vitejs/plugin-react`: `6.3.0`
- `typescript`: `5.9.3`
- `vitest`: `5.1.2`
- `jsdom`: `31.0.1`
- `@testing-library/react`: `16.3.3`
- `@testing-library/jest-dom`: `8.0.0`
- `@playwright/test`: `1.65.1`

---

## Local Setup, Development & Testing

### Prerequisites
- Node.js `>= 22.19.0` and npm `>= 10`
- Python 3 (only required to run `tests/unit/pythonExamples.test.ts` locally)

### Install & Run
```bash
npm install
npm run dev
```

### Typecheck, Build & Automated Tests
```bash
npm run typecheck
npm run test
npm run build
npx playwright install chromium   # once if browser binary not yet installed
npm run test:e2e
```

### Production Preview
```bash
npm run preview -- --port 4173
```

---

## Netlify Deployment Instructions

`netlify.toml` is configured for static SPA deployment:
- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **SPA redirect:** `/* -> /index.html (200)`
- **Security headers:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`
- **Environment variables:** None required for Sprint 0. Zero API keys or Netlify Functions are deployed.

---

## Known Limitations (Sprint 0)

1. **Curriculum scope:** Only M01 Diagnostic and M01 Lesson 01 (`M01-L01`) are authored; M01 Lessons 02–09 and Modules M02–M12 are truthfully marked `not_yet_published`.
2. **Pyodide first-run network dependency:** The Python 3 WebAssembly runtime (`v0.29.5`) loads lazily from `cdn.jsdelivr.net` on first `Run` / `Run Tests` click and requires network access the first time it is cached by the browser.
3. **Browser-local persistence only:** Progress lives in the current browser's IndexedDB/`localStorage` until exported as JSON and imported elsewhere; local progress is not tamperproof and is never marketed as a verified credential.
4. **Spaced review heuristic:** Review intervals (`1, 3, 7, 14, 30` days) are a deterministic rule-based heuristic, not an empirical forgetting-curve model.
5. **No live AI examiner:** `/exam/:module` runs offline as an explicit demo alongside a manual ChatGPT Markdown brief exporter.
6. **Node engine notice:** `jsdom@31.0.1` emits a minor engine advisory on Node `22.19.0` (`^22.22.2` requested) during `npm install`, while Vitest executes normally.
