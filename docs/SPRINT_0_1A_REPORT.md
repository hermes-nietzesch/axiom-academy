# AXIOM Sprint 0.1A Verification Report

**Date:** 2026-11-28  
**Verifier:** `verifier-a`  
**Node / Toolchain:** Node `v22.19.0` (`.nvmrc` pinned), Vitest `5.1.2`, Playwright `1.65.1`, `@axe-core/playwright` `4.14.1`, Pyodide `0.29.5`

---

## 1. Executive Summary

All Sprint 0.1A verification gates (`npm run typecheck`, `npm run test`, `npm run build`, and `npm run test:e2e`) exited `0` after the final author fixes.

During verification, `verifier-a` uncovered and reported **four sets of issues** that were fixed by the owning authors before final sign-off:
1. **`PythonLabWorkspace.tsx` (`handleStop` race / B-4 blocker):** `runTokenRef.current += 1` ran inside `handleStop()` before `sharedPythonRuntime.stop()` resolved `gradeLab`/`runCode`, causing stopped runs to exit early without calling `recordRuntimeEvent({ kind: 'stopped' })` or updating `runResult`. Fixed by `hygiene-ui`.
2. **`SettingsPage.tsx` & `index.html` schema v2 alignment:** `SettingsPage.tsx` still referenced `v1` in export filename/label, and `index.html` pre-hydration theme script only checked `axiom_progress_v1`. Fixed by `hygiene-ui` and `runtime-eng` (with updated CSP SHA-256 hash in `netlify.toml`).
3. **`@axe-core/playwright` WCAG 2.2 AA violations (4 serious findings):**
   - `AppShell.tsx`: `label-content-name-mismatch` on `.brand-link` (`aria-label="AXIOM Mission Control"` vs `"AXAXIOM"`). Fixed via `<span className="sr-only"> Mission Control</span>`.
   - `VariableMemoryVisualizer.tsx` & `ExecutionTraceStepper.tsx`: `label-content-name-mismatch` on `Prev`, `Step Back`, and `Step Forward` buttons. Fixed via `<span className="sr-only">` labels.
   - `PythonCodeEditor.tsx` & `ExamDemoPage.tsx`: `scrollable-region-focusable` on `.cm-scroller` (`tabindex="-1"`) and `<pre data-testid="exam-brief-preview">`. Fixed via `tabIndex={0}` + accessible labels.
   - `src/styles/tokens.css`: light-theme `color-contrast` on `--text-muted` over `.module-node.unpublished` (`opacity: 0.85`) and recessed visual panels. Darkened light `--text-muted` from `#556274` to `#3f4b5b`.
4. **Build artifact CDN scan refinement:** `dist/pyodide/v0.29.5/pyodide.mjs` (upstream Pyodide v0.29.5 distribution copied verbatim by `scripts/copy-pyodide.mjs`) retains upstream's internal fallback string `cdn.jsdelivr.net/pyodide` in `Se()`, while all AXIOM-built files (`dist/assets/*`, `dist/index.html`, `dist/python-runner.html`) contain zero CDN references. `tests/unit/securityAndSecrets.test.ts` scans all `dist/` files for secrets/API keys and scans all non-`dist/pyodide/` built artifacts for remote Pyodide CDNs.

---

## 2. Verification Command Matrix & Observed Outputs

| Gate | Command | Scope & Observed Output | Result |
| :--- | :--- | :--- | :--- |
| TypeScript | `npm run typecheck` | `tsc --noEmit` across `src/`, `curriculum/`, `tests/` — exited `0` with zero diagnostics | **PASS** |
| Unit & Node-Pyodide | `npm run test` | `vitest run`: **6 passed files, 34 passed tests** (`21.90s` total; `pythonExamples.test.ts` `20324ms` using pinned `pyodide@0.29.5`) | **PASS** |
| Production Build | `npm run build` | `node scripts/copy-pyodide.mjs` verified 5 Pyodide v0.29.5 assets in `public/pyodide/v0.29.5/`; `tsc --noEmit && vite build` built 2307 modules in `1.23s` | **PASS** |
| Playwright E2E + Axe | `npm run test:e2e` | `playwright test`: **3 passed tests (`1.4m`)** against `vite preview` (`127.0.0.1:4173`), including default headless, full Chromium `--headless=new`, live probes, keyboard checks, responsive sweep, and `@axe-core/playwright` | **PASS** |
| Git Hygiene | `git status --short docs/screenshots` | Zero new/modified screenshots in `docs/screenshots/`; verification screenshots stored strictly in `test-results/screenshots/` | **PASS** |

---

## 3. Unit & Node-Pyodide 0.29.5 Coverage (`tests/unit/`)

| Test File | Tests | Key Invariants & Probes Verified |
| :--- | :---: | :--- |
| `tests/unit/pythonExamples.test.ts` | 9 | Executes M01 prediction challenge, worked example, guided practice, narrative snippets, and all published labs + `v2` variants (`M01-L01-lab1` v1/v2, `M01-L01-lab2` v1/v2, `M01-diag-debug`) under **pinned Node `pyodide@0.29.5`**; enforces output truncation; passes **`P-1`** (tampered `__main__._tests` cannot pass), **`P-2`/`P-5`** (prior `builtins.float` / `math.isfinite` poisoning + `builtins.len` poisoning cannot break fresh-worker `gradeLab`), **`P-3`/`P-3b`** (case 1 mutations to module-level list/globals never leak into case 2); optional host CPython 3 check |
| `tests/unit/pythonRuntime.test.ts` | 6 | Lazy initialization, **`L-4`** (`initTimer` cleared immediately upon `status: 'running'` so slow init still receives full `execTimeoutMs`; cold init timeout when `running` never arrives), `getTimings()` (`coldInitMs`, `warmRunMs`, `lastRunMs`), exec timeout + recovery, manual `stop()`, fresh grading worker per `gradeLab`, and **`H-1`** rejection of tampered case IDs or mismatched case counts |
| `tests/unit/progressAndReview.test.ts` | 5 | **`M-3`** (`migrateV1ToV2` preserves notes/preferences/code/attempts/diagnostic and marks `legacyUnverified: true` without fabricating passes or `evidenceRecords`); **`M-4`** (`axiom_progress_quarantine_v2` quarantines corrupt JSON without wiping, newest `updatedAt` wins between IDB and localStorage, failed writes surface `lastStorageError`); **`S-A`–`S-F`** (locked `firstAttempt` on wrong MCQ retry, early practice logged without advancing `[1,3,7,14,30]`, step coherence + miss reset + `needsReview`); **`M-1`** (failed practice never demotes `historicalAttainment`); **`M-2`** (self-reported recall updates `retention` only and never restores invalidated implementation or grants mastery when `independentPasses === 0`); **`M-6`** (diagnostic pass leaves lesson objectives/mastery empty); **`H-4`** (`stopped` logged to `runtimeEvents` without demoting mastery); v2 JSON export/import round-trip |
| `tests/unit/examBrief.test.ts` | 3 | **`B-4`** (`buildManualExamBrief` never pairs `historicalIndependentPass` with divergent untested `currentCode` — separates `historicalIndependentPass Code`, `lastTestedSnapshot Code`, and `currentCode (untested edits)`); **`L-3`** (`computeSafeBacktickFence` escapes triple and 5-backtick payloads cleanly inside a strictly longer fence); untrusted-data boundary markers and prompt-injection / non-tamperproof disclaimers |
| `tests/unit/curriculum.test.ts` | 8 | Validates `catalog.json`, `M01-L01.json`, `M01-diagnostic.json`; rejects 2+ node prerequisite cycles; **`M-5`** rejects bidirectional `assessmentMapping` <-> `objectiveIds` mismatches; rejects empty `evidenceRequirements`; rejects duplicate objective/lab/test/variant IDs; validates a synthetic `M02-L01` lesson + updated catalog fixture with zero hardcoded `M01-L01` assumptions |
| `tests/unit/securityAndSecrets.test.ts` | 3 | Scans `src/`, `curriculum/`, `tests/`, `index.html`, `netlify.toml`, and `dist/` for API keys, `VITE_*` secret variables, OpenAI endpoints, and remote Pyodide CDNs in app artifacts using synthetic dynamically constructed test fixtures |

---

## 4. Playwright E2E, Browser Probes & Accessibility (`tests/e2e/sprint0.spec.ts`)

1. **Full Chromium & Asset Check:**
   - Verified `/favicon.svg` returns HTTP `200` (`image/svg+xml`) with zero `console.error` or `pageerror` events in both default Playwright headless Chromium and full Chromium binary launched with `--headless=new` (`chromium.executablePath()`).
2. **Live Security & Assessment Probes (`B-1`, `B-2`, `H-2`, `B-4`, `B-5`):**
   - **`B-1`:** Selected wrong option on Check 1 (`v1`), clicked `Commit Answer` -> verified radios disabled (`Needs Review (Committed)`, `Explanation (Attempt Locked)`), switched to unseen `v2` (`First attempt (v1): Incorrect (locked)`), and verified `v2` submission.
   - **`B-2`:** Executed `import js; js.fetch("/audit-exfil")` and `js.indexedDB.open("axiom_academy_v1")` inside `/lab/sandbox` (opaque `<iframe sandbox="allow-scripts">` + CSP `connect-src 'none'` + hardened worker globals). Both raised Python exceptions (`FETCH_BLOCKED`, `IDB_BLOCKED`) in `.console-pane`, and `0` requests reached `/audit-exfil`.
   - **`H-2`:** Poisoned `builtins.float` and `math.isfinite` in `/lab/sandbox`, then navigated to `/lab/M01-L01-lab1` and ran `solutionCode` -> graded `6/6 Passed (Independent)` in a fresh isolated Pyodide instance.
   - **`B-4`:** After passing Lab 1 in Assessment mode, edited Lab 1 to `while True: pass`, clicked `Run Tests (6)`, clicked `Stop` -> verified `Execution ended with stopped`, `runtimeEvents` recorded `stopped`, `M01.L01.OBJ2` remained `demonstrated` (`historicalAttainment: true`), and `/exam/M01` separated `historicalIndependentPass Code` from `currentCode (untested edits — NOT verified against tests)`.
   - **`B-5`:** On `/lab/M01-L01-lab2`, switched to Practice mode (`left_assessment`), ran failing starter tests (`hint_on_fail`), revealed hint (`hint`), opened Common Pitfalls (`pitfall`), verified `Independent Assessment Mode` button disabled on `v1`, and clicked `Switch to Fresh Assessment Variant` to restore `Assessment Mode (Unassisted)` on `v2`.
3. **Keyboard-Only Navigation:**
   - Verified `Tab` focuses `Skip to main content`, `ArrowRight`/`End`/`Home` switches `VariableMemoryVisualizer` `role="tab"` panels, `ArrowDown` moves selection/focus in `MisconceptionQuiz` `role="radiogroup"`, and `ArrowRight`/`ArrowLeft` adjusts `PythonLabWorkspace` `role="separator"` `aria-valuenow` (`52` -> `56` -> `52`).
4. **Responsive Sweep & `@axe-core/playwright` Audit:**
   - Swept **9 routes** (`/`, `/modules/M01`, `/learn/M01/diagnostic`, `/learn/M01/M01-L01`, `/lab/M01-L01-lab1`, `/review`, `/exam/M01`, `/portfolio`, `/settings`) across **2 themes** (`dark`, `light`) and **4 viewport widths** (`360`, `390`, `768`, `1440`): **zero horizontal overflow** (`scrollWidth <= innerWidth`) and **zero `critical` or `serious` Axe violations** under WCAG 2.0/2.1/2.2 A & AA tags.
   - Screenshots saved strictly under `test-results/screenshots/` (`desktop-1440-dark-mission-control.png`, `desktop-1440-light-mission-control.png`, `mobile-360-light-lesson01.png`).

---

## 5. Residual Risks & Notes

- **Client-Side Persistence Non-Tamperproof:** As documented in `examBrief.ts` and `DECISIONS.md`, `localStorage`/`IndexedDB` and JSON exports remain client-controlled; AXIOM separates verified deterministic snapshots from untested drafts and self-reported recall, rather than claiming server-side anti-cheat guarantees.
- **Google Fonts Link (`index.html`) & Offline Mode:** `index.html` includes `<link rel="stylesheet" href="https://fonts.googleapis.com/...">` alongside local system font fallbacks; in fully offline environments without cached fonts, typography falls back cleanly to system sans/mono fonts while Python execution remains 100% self-hosted via `/public/pyodide/v0.29.5/`.
- **Rollup Chunk Size Notice:** Vite build prints a single info warning that `dist/assets/index-*.js` (`533.88 kB`) and `PythonLabWorkspace-*.js` (`482.95 kB`) exceed/approach 500 kB due to CodeMirror 6 bundling; non-blocking for Sprint 0.1A.
- **React Testing Library `act(...)` Stderr Warning:** `tests/unit/progressAndReview.test.ts` emits a benign RTL `act(...)` stderr warning from `ProgressProvider`'s async `loadProgressDetailed()` mount hydration effect before `waitFor(() => expect(ctx.hydrated).toBe(true))`; all assertions pass deterministically.
