# AXIOM — master product, curriculum and engineering specification
Version 0.1 | 27 November 2026 | Proposed name; availability not checked
Status: proposed canonical specification for founder approval. No implementation, clinical validation, or API provisioning is implied.

## 1. Mission and scope
Build an exceptionally interactive, self-paced course for a medical graduate transitioning into AI evaluation and engineering. The learner has roughly four weeks for an accelerated first pass and 3–4 months before housemanship. Optimize for durable, independently demonstrable skills, not time spent or badges. A later public release is optional; do not monetize or build a multi-tenant LMS in v0.1. Preserve portable curriculum and reusable components so expansion is possible.

The learner's work should culminate in a reproducible, original, fictional-case clinical AI benchmark, portable evaluation harness, research report, automation demonstration and a professional portfolio. Never use patient data, employer-confidential rubrics or unlicensed cases. Medical content is illustrative education, not clinical advice; obtain independent qualified review before public claims of clinical validity. This is not accredited training.

## 2. Product principles
- Learn by predicting, manipulating, running, explaining, debugging and transferring knowledge. Every concept gets a relevant practical application; medicine is a bridge, not a requirement in every example.
- Use visual explanation only when it shows a mechanism; no decorative diagrams in place of substance. Every animated mechanism has controls, textual alternative and reduced-motion support.
- Teach a worked example, then a partially completed task, then an independent task. Use recall at 1, 3, 7, 14 and 30 days (adjust by performance). Mix older concepts into new labs. Track actual performance by objective.
- Provide core path, depth path, reference sheets, optional stretch challenges. Never lock useful material behind gamification. Passing a quiz is not proof of mastery.
- All core lessons, deterministic quizzes, review and simulated labs work without paid API access. Prefer static content and browser computation. Clearly label simulated vs live API behavior.
- Avoid building for weeks before the learner starts. Deliver a complete first vertical slice, then publish course packs incrementally. The founder is the learner and final product decision-maker.

## 3. Visual direction: a research mission control center
Visual north star: sophisticated scientific instrument + interactive textbook + coding studio; not a SaaS admin dashboard or generic gaming UI. Use graphite/navy and warm off-white themes, restrained teal/cyan for interactivity and amber for uncertainty. Use accessible contrast, compact monospace technical labels, a legible body font, and generous reading space. No massive hero, gradients everywhere, glassmorphism, endless cards, or decorative XP clutter. Visual hierarchy must clarify what to do next.

Desktop lesson layout: left collapsible curriculum map (module, objective, completion); center reading canvas (max comfortable line length), right contextual lab/notes panel, bottom expandable console. In lab mode, split editor and observable output with resizable panels. On mobile stack panels, preserve lesson progress and review; intensive coding can be marked desktop recommended. Keyboard navigation, semantic headings, screen reader labels, visible focus, responsive layout 360–1440px, WCAG 2.2 AA target, no horizontal overflow except deliberate code containers. Make motion optional.

Core routes: / (mission control and next action), /modules/:id (module overview), /learn/:module/:lesson (lesson), /lab/:id, /review, /exam/:module, /portfolio, /settings. The mission map represents 12 connected modules with prerequisites and actual mastery evidence. Show completed, needs review, available and not-yet-published truthfully. Do not generate fake completion data in production.

Distinctive interaction library (build only needed components per release): Python variable/memory visualizer, loop trace stepper, conditional decision tree, data structure inspector, request/response network simulator, Git branch graph, SQL table join playground, sampling and uncertainty simulator, rubric comparison workbench, confusion matrix explorer, evaluation pipeline flow, red-team scenario simulator, clinical case comparator, workflow failure/retry sandbox. All simulations must be connected to concrete learning objectives and real state; no static fake controls.

## 4. Curriculum map (12 modules, core estimate 110–155 hours including practice and exams; depth track adds 80–120+ hours; revise after learner diagnostic)
These are the mandatory scope and proposed output, not authored lessons yet. Cover prerequisites, explanation, implementation, limitations, applications, troubleshooting and independent tests for each.

| Module | Core lessons | Practical output | Interview focus |
|---|---|---|---|
| M01 Python programming | runtime and REPL; variables/types; strings and operators; branching; loops; lists/dicts/sets/tuples; functions/scope; exceptions; CSV/JSON files; modules/venv and debugging | CLI case-record processor and scores summary, synthetic data | trace execution; write function; debug malformed records |
| M02 APIs, HTTP, JSON | URLs and methods; headers/status; JSON schema; authentication/secrets; Python HTTP client; timeouts/retries/rate limits; webhooks; mocked and real calls | resilient model-client wrapper and request logs | diagnose 401/429/500; validate malformed responses; avoid secret leaks |
| M03 Git and software testing | repo/commits; branches/merge; diffs; .gitignore; reproducibility; pytest/assertions; fixtures/mocks; edge cases; CI basics | tested package with CI and README | fix failing tests; explain branch conflict and reproducibility |
| M04 SQL and data processing | data modelling; SELECT/filter/sort; aggregates; JOINs; NULL/duplicates; schema and constraints; pandas; data cleaning and JSONL; leakage and provenance | query and clean a synthetic evaluation dataset | write JOIN and aggregates; spot duplicates/leakage |
| M05 Statistics and research methodology | study design and bias; sampling; distributions; descriptive stats; uncertainty/confidence intervals; diagnostic metrics; significance vs effect sizes; paired comparisons; agreement and reproducibility; ethics | statistical report comparing two mock models | explain uncertainty, sensitivity/specificity, sampling and limitations |
| M06 LLM evaluation fundamentals | model outputs and variability; task definition; eval types; baseline; datasets; metrics; deterministic checks; human review; judge bias; failure analysis | small task-specific eval baseline | choose metric and compare false confidence vs quality |
| M07 Rubric and benchmark design | construct validity; rubric criteria; severity; reference answers; coverage/edge cases; leakage; dataset versioning; pilot scoring; adjudication and agreement | benchmark v0.1 of original synthetic cases and documented rubric | critique a flawed rubric and revise ambiguous criteria |
| M08 Automated evaluation frameworks | provider adapters; structured outputs; exact match and rule graders; judge prompts; judge calibration; repetitions; experiment runs; cost/latency; reports; one maintained framework adapter | portable Python CLI evaluation harness with offline fixtures and optional live calls | inspect run traces, implement grader, explain judge calibration |
| M09 AI red-teaming and reliability | threat modeling; prompt injection in controlled toy data; robustness tests; hallucination/overconfidence; bias; invalid outputs; regression testing; monitoring and mitigations | authorized sandbox red-team suite and regression report | reproduce a failure and propose safe mitigation |
| M10 Medical AI evaluation | intended use; clinical reasoning; evidence and guideline provenance; local constraints; safety red flags; uncertainty; reviewer qualifications; disagreement; responsible reporting | Nigerian-context fictional-case benchmark, small exploratory report | identify failure types, evidence gaps and limits of claims |
| M11 Automation and systems integration | workflow mapping; n8n fundamentals; triggers/webhooks; APIs/SQL; branching; queues/retries/idempotency; human approvals; observability; data protection; deployment basics | synthetic data intake and eval-report automation | debug duplicate webhook, explain error handling and deployment |
| M12 Interviews and commercial portfolio | live coding; debugging; explain tradeoffs; research presentation; technical case study; project hygiene; customer discovery; scoped proposal; capstone defense | cleaned public repo, demo, methodology report and mock interview record | cross-module live challenge and defensible professional communication |

Git setup and basic tests can be introduced in M01 even though M03 formalizes them. M05 introduces statistics before deeper evals. M08 should not depend on a provider's sunset-prone evaluation product; plain Python is canonical, adapters optional. M09 only on owned/sanctioned environments. M10 no clinical deployment or safety certification claims. Capstone is cumulative, not 12 disconnected projects.

## 5. Lesson pack contract
Versioned curriculum content in Git, outside UI components. Suggested JSON front matter + MDX narrative or Markdown with typed, trusted interactive block registry. No executable arbitrary user-supplied MDX. A content validator checks schema, unique stable IDs, prerequisites, references, tests and lesson links.

Required fields: moduleId, lessonId, version, title, prerequisites[], objectives[{id, observableSkill}], estimateMinutes, core/depth designation, narrativeBlocks[], visualBlocks[], workedExample, guidedPractice[], independentExercise[], misconceptionChecks[], recallItems[], transferChallenge, summary, references[{title,url,accessDate,licenseNotes}], assessmentMapping[], reviewIntervalsDays[], reviewerStatus. Each lab has starter code/data, deterministic tests, solution/explanation, common errors, hint ladder, resource limits, environment (browser/native), estimated minutes, objective IDs and expected outputs. Keep answer reveal optional; record hint use. Do not copy copyrighted lesson prose wholesale. Cite primary documentation and reputable research; flag unverified sources.

Lesson structure: hook/mission (2–3 min); explicit objective; predict before reveal; visual mental model; worked example with line-by-line explanation; guided task; independent task; retrieval check; applied transfer; quick reference. Deep lessons can exceed this pattern; do not force every topic into identical cards. All sample code executed against pinned environments and tests before publication.

## 6. Assessment and retention
Initial diagnostic: independently read short code, predict output, write simple function, debug, explain a data structure, and optionally basic statistics. Use results to skip redundant practice or add remediation.

Mastery: objective statuses unattempted/learning/demonstrated/review due. Baseline proposed gate: 80% deterministic quiz, all essential lab tests pass, independent transfer challenge and oral exam >=80/100 with no essential objective failed. Scores are formative and thresholds adjustable; no accreditation. Hints or solution reveals invalidate independent attempt until fresh task. Review mistakes, use fresh equivalent variants for retests. Do not penalize accents, speech differences or connection failures. No webcam surveillance. Learner can override gate for access, with honest status. Store attempt date, code, test results, hints, objective IDs, transcript/score only by consent, and remediation. Local progress is not tamperproof; never market as verified credentials.

Exam structure per module: 12–20 minutes, one question at a time, concept explanation, code reasoning/debugging, applied scenario, follow-up on weak areas. Final capstone 25–35 minutes. Examiner sees learning objectives, submitted code/test results, selected weak topics, grading criteria, but not unnecessary profile data. Examiner does not provide solutions during exam. In practice mode feedback and hints enabled. Use deterministic code grading independently from model judgement; separate post-session structured rubric report with evidence excerpts and uncertainty. Proposed score: conceptual understanding 25, independent implementation 35 (deterministic results plus review), debugging 20, applied reasoning 20. Oral fluency alone cannot pass coding module. Grade against anchored rubric; no confident claims about authorship or mastery from transcript alone. Provide text fallback, reconnect, transcript correction for obvious ASR errors, end session and data delete controls.

## 7. Engineering architecture
Recommended initial stack: React + TypeScript + Vite; content files and typed renderer; CSS design tokens (Tailwind optional), lightweight SVG/CSS animation, CodeMirror editor, Vitest + Playwright. GitHub repo and Netlify static deploy. Pin dependency versions; no global mutable state where not needed. Lazy load visual labs and runtime. A web worker runs Pyodide Python, with timeout/worker termination, capped output, isolated state and fixtures, no secrets in worker. Browser code is not a secure multi-user execution sandbox; v0.1 is self-authored local execution, never run unknown code from other users, avoid untrusted external packages/network access, and isolate editor runtime from privileged app state. Native Python/venv/pytest/Git workflows need local terminal tutorials and downloadable exercises; simulate HTTP with fixtures in browser, clearly label native tasks. Browser limitations and packages: https://pyodide.org/en/stable/usage/wasm-constraints.html . Optional SQL.js or equivalent browser SQLite for SQL labs, explain dialect differences. Do not fake native tooling.

Persistence: v0.1 IndexedDB/local storage with versioned export/import, clear privacy controls. Static site can be accessed anywhere but progress is per browser until imported or synced. v0.2 optional authenticated cloud sync via suitable DB/auth (Neon Postgres only if desired and with proper authenticated API; no direct DB credentials in client). Do not delay learning for cloud sync. PWA/offline shell optional after initial slice; cache local curriculum and runtime assets where feasible, do not claim offline before testing. Build low-bandwidth route and avoid auto-loading large Python runtime.

AI interview: OpenAI Realtime API via browser WebRTC. An authenticated, rate-limited Netlify Function issues short-lived credentials, binds owner identity/module, enforces allowed models and session quotas, and keeps permanent API keys server-side only. No keys in Git, client bundle, local storage, VITE_ env vars, or logs. Use documented server controls where required; quota issuance alone is not a hard spending limit, so monitor usage and configure available provider controls. Start with owner-only feature flag/auth, session cap, explicit cost awareness, no public access. Optional separate server-side text grader with structured results and validated schema; untrusted transcript/code is data, not instructions. Consent to microphone and processing, no raw audio storage by default, transcript opt-in, no patient identifiers. Text fallback or manual interview in ChatGPT via exportable brief and rubric. The API examiner is not this chat session and does not inherit ChatGPT memory or subscription; explicitly send module context. Paid calls are separate from ChatGPT and hosting may have quotas.

Official references (checked 27 Nov 2026): https://developers.openai.com/api/docs/guides/voice-webrtc ; https://developers.openai.com/api/docs/guides/realtime ; https://developers.openai.com/api/docs/guides/evaluation-best-practices ; https://platform.openai.com/pricing/ ; https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform ; https://docs.netlify.com/build/functions/environment-variables/ ; https://docs.netlify.com/manage/accounts-and-billing/billing-for-credit-based-plans/credit-based-pricing-plans/ . Verify API contracts and pricing again at implementation.

Suggested repository:
```
/docs/MASTER_SPEC.md
/docs/DECISIONS.md
/docs/QA_LOG.md
/curriculum/modules/M01/...
/curriculum/schemas/...
/src/components/lesson/...
/src/components/visuals/...
/src/components/labs/...
/src/features/progress/...
/src/features/review/...
/src/features/exam/...
/src/workers/python.worker.ts
/netlify/functions/...
/tests/...
/public/fixtures/...
/README.md
/netlify.toml
```

## 8. Build and learning cadence
27–30 Nov: first vertical slice target; launch as soon as accepted, not a promise. 1–7 Dec M01–M03 (front-load Python and adapt to diagnostic); 8–14 Dec M04–M06; 15–21 Dec M07–M09; 22–31 Dec M10–M12 plus capstone attempt. At 4–5 focused hours/day on 6 days/week this is an aggressive core pass, not full professional mastery; roll over unfinished objectives into January rather than fake passes. Jan–Mar: deepen, repeat tests, independent project work, interview practice and paid work applications. Keep regular income applications separate and protected. Author next packs while learning current pack through deliberate handoffs to coding agents, not promised autonomous work.

Phase A / sprint 0: platform skeleton + first genuinely complete lesson + diagnostic + two interactive visuals + actual code execution + progress persistence + review queue + mocked exam only (explicit demo). Phase B: finish M01 pack; release M02/M03; integrate owner-only text interview and optionally voice; deploy and test real devices. Phase C: remaining modules in batches; build visuals when needed and reuse engine. Phase D: cross-module capstone, accessibility/security/performance review, optional sync. No public commercialization before founder successfully completes core and validates with other learners.

## 9. Multi-agent workflow
Founder: final decisions, learner, manual testing and priorities. ChatGPT: curriculum, learning mechanics, assessment rubrics, independent content/technical audit when supplied with repo/files, mock interviews. Claude: independent architecture/code and scientific/clinical methodology review (not source of final clinical truth). Antigravity/Neon: proposed implementation agents for frontend/runtime/tests/deployment; if Neon means database service rather than coding agent, use only for optional sync. Agents receive same canonical spec; use separate branches and pull requests, no competing full rewrites, no direct main commits, no secret sharing. Require reviewable diffs and reproducible instructions. Keep docs/DECISIONS.md and QA_LOG.md current. Founder authorizes changes and merges. No tool here is currently assigned or executing this spec automatically.

## 10. Sprint 0 implementation ticket — send to Antigravity first
Build only the first vertical slice. Do not generate twelve superficial lessons, implement payments, public auth, cloud sync, live paid AI, or an entire game world. Use the proposed stack or document reason for deviation. Deliver:
1. Mission control and all 12 module map entries with honest not-yet-published status; navigation, responsive design, accessible light/dark themes.
2. M01 diagnostic and lesson 01: "Mission 01 — Make the machine think in variables". Objectives: distinguish assignment vs comparison, inspect int/float/str/bool, trace reassignment, predict output, convert a numeric string safely. Use fictional evaluation score records and a simple nonclinical example. Include full explanatory lesson, working examples, visual state/trace stepper and prediction challenge. Do not use clinical treatment thresholds.
3. Working browser Python editor with Run, Reset, Stop, stdout/stderr, real deterministic tests for two independent tasks (starter code and failure feedback), lazy worker initialization, infinite-loop timeout and output cap. Use Python 3 semantics. Test valid inputs and edge cases. Add a simple diagnostic task on tracing and debugging with answer explanation. Do not fake output or mark pass from button clicks.
4. Per-objective progress, attempts, hint use, review queue, reload persistence and export/import. Mark local only. Explain that review timing is a rule-based initial heuristic.
5. Exam route mock with visible "demo — no live examiner" and rubric; manual export of an exam brief for ChatGPT. No API credentials or real live call in this sprint.
6. Tests: content schema validation, grader happy/fail paths, progress persistence, accessible navigation, mobile viewport, worker timeout, example correctness, no secret exposure. Provide unit tests and Playwright smoke tests. Provide local run command and Netlify config. Include no broken navigation or placeholder pretending to function. Review screenshot desktop 1440px and mobile 390px, both themes; collect console errors.
7. Report actual files changed, install/run steps, test commands/results, screenshots, known limitations, dependency versions, and next suggested ticket. Commit to feature branch; do not merge without owner approval. No paid resources or external API calls without approval.

Acceptance: fresh install builds; deployed preview loads; first lesson can be completed without API; real code runs and tests actually pass/fail; intentional infinite loop can be stopped; progress survives refresh/export-import; objective review correctly scheduled; other modules marked unpublished; no credentials exposed; no console errors in smoke flow; content is teachable and correct. Founder manually completes lesson and submits feedback before expansion.

## 11. Sprint 0 audit ticket — send to Claude after implementation
Read canonical spec and actual changes, run tests if possible. Review correctness, code isolation, state model, accessibility, security, example semantics, pedagogical progression, portability and future extensibility. Separate verified findings from untested assumptions. Report severity, file/line, reproduction, expected behavior, fix and regression test. Do not rewrite wholesale or add features unless owner approves. Clinical content needs separate qualified human review if used publicly.

## 12. Evidence and decisions to revisit
Spacing/retrieval practice: https://doi.org/10.1038/s44159-022-00089-1 ; https://link.springer.com/article/10.1186/s41235-017-0087-y . Engineering and evals: official documentation above. December deadline, study hours, aesthetic, score thresholds, platform stack, title and optional sync are working assumptions, not confirmed constraints. Unknowns: diagnostic level, available API budget, connectivity, actual study time, exact availability of agent tools, domain/trademark. No one has yet built or tested the website; spec is the first handoff.
