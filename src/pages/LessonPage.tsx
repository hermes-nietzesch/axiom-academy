import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Columns2,
  Lock,
  NotebookPen,
  PanelLeft,
  Play,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import { getLessonByIds, getModuleById } from '@curriculum/index';
import { useProgress } from '@/features/progress/ProgressContext';
import { getEffectiveObjectiveStatus } from '@/features/review/scheduler';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import { BlockRenderer } from '@/components/blocks/BlockRenderer';
import {
  BLOCK_REGISTRY,
  resolveLessonBlocks,
  type LessonPackWithBlocks,
} from '@/components/blocks/registry';
import { PythonLabWorkspace } from '@/components/labs/PythonLabWorkspace';
import { PythonCodeEditor } from '@/components/labs/PythonCodeEditor';

type LessonViewMode = 'focus' | 'workbench';

const VIEW_MODE_STORAGE_KEY = 'axiom_lesson_view_mode';
const SPLIT_STORAGE_KEY = 'axiom_lesson_workbench_split';
const DEFAULT_SCRATCH_CODE =
  'raw = " 84.5 "\nscore = float(raw)\nprint(score, type(score).__name__, score == 84.5)\n';

function readStoredViewMode(): LessonViewMode {
  if (typeof window === 'undefined') return 'focus';
  try {
    const raw = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    return raw === 'workbench' ? 'workbench' : 'focus';
  } catch {
    return 'focus';
  }
}

function readStoredSplitPercent(): number {
  if (typeof window === 'undefined') return 48;
  try {
    const raw = Number(window.localStorage.getItem(SPLIT_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 34 && raw <= 66) return Math.round(raw);
    return 48;
  } catch {
    return 48;
  }
}

function isDesktopWide(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth >= 1180;
}

export function LessonPage() {
  const { module: moduleId = 'M01', lesson: lessonId = 'M01-L01' } = useParams();
  const mod = getModuleById(moduleId);
  const lesson = getLessonByIds(moduleId, lessonId) as LessonPackWithBlocks | undefined;
  const { state, saveLessonNote } = useProgress();

  const [viewMode, setViewMode] = useState<LessonViewMode>(() => readStoredViewMode());
  const [curriculumOpen, setCurriculumOpen] = useState<boolean>(() => isDesktopWide());
  const [notesOpen, setNotesOpen] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(() => readStoredSplitPercent());
  const [activeAnchor, setActiveAnchor] = useState<string>('');
  const [activeLabIndex, setActiveLabIndex] = useState<number>(0);
  const [workbenchRightTab, setWorkbenchRightTab] = useState<'lab' | 'notes'>('lab');

  const [scratchCode, setScratchCode] = useState<string>(DEFAULT_SCRATCH_CODE);
  const [scratchOut, setScratchOut] = useState<string>('');
  const [scratchBusy, setScratchBusy] = useState<boolean>(false);

  const pendingAnchorRestoreRef = useRef<{ anchorId: string; fallbackY: number } | null>(null);
  const workbenchContainerRef = useRef<HTMLDivElement | null>(null);

  const blocks = useMemo(() => (lesson ? resolveLessonBlocks(lesson) : []), [lesson]);

  // Collapse curriculum drawer automatically when crossing below mobile/tablet breakpoint
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 959px)');
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setCurriculumOpen(false);
      }
    };
    if (mq.matches) {
      setCurriculumOpen(false);
    }
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    setActiveLabIndex(0);
    setActiveAnchor(blocks[0]?.id ?? '');
  }, [lessonId, blocks]);

  // Persist UI preferences cleanly
  useEffect(() => {
    try {
      window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, viewMode);
    } catch {
      /* ignore localStorage quota/privacy errors */
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(splitPercent));
    } catch {
      /* ignore localStorage errors */
    }
  }, [splitPercent]);

  // Track currently visible section anchor for TOC highlight & Focus<->Workbench preservation
  useEffect(() => {
    if (!lesson || blocks.length === 0 || typeof IntersectionObserver === 'undefined') return;
    const elements = blocks
      .map((b) => document.getElementById(b.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0 && visible[0].target.id) {
          setActiveAnchor(visible[0].target.id);
        }
      },
      { rootMargin: '-80px 0px -65% 0px', threshold: 0.01 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [lesson, blocks, viewMode]);

  // Restore active anchor or scroll offset after switching Focus <-> Workbench
  useLayoutEffect(() => {
    const pending = pendingAnchorRestoreRef.current;
    if (!pending) return;
    pendingAnchorRestoreRef.current = null;

    const targetEl = pending.anchorId ? document.getElementById(pending.anchorId) : null;
    if (targetEl && pending.fallbackY > 120) {
      targetEl.scrollIntoView({ block: 'start', behavior: 'auto' });
    } else if (pending.fallbackY > 0) {
      window.scrollTo({ top: pending.fallbackY, behavior: 'auto' });
    }
  }, [viewMode]);

  const handleSwitchViewMode = useCallback(
    (nextMode: LessonViewMode) => {
      if (nextMode === viewMode) return;
      pendingAnchorRestoreRef.current = {
        anchorId: activeAnchor,
        fallbackY: typeof window !== 'undefined' ? window.scrollY : 0,
      };
      setViewMode(nextMode);
    },
    [activeAnchor, viewMode],
  );

  const handleSplitterPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const container = workbenchContainerRef.current;
    if (!container) return;
    e.preventDefault();
    const rect = container.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.round(Math.max(34, Math.min(66, pct))));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  const runScratchpad = async () => {
    setScratchBusy(true);
    try {
      const res = await sharedPythonRuntime.runCode(scratchCode, {
        timeoutMs: 5000,
        maxOutputChars: 8192,
      });
      const text = [res.stdout, res.stderr].filter(Boolean).join('\n');
      setScratchOut(text || `[${res.status}] (${res.durationMs} ms, no output)`);
    } finally {
      setScratchBusy(false);
    }
  };

  if (!mod || !lesson) {
    const planned = mod?.plannedLessons.find((l) => l.lessonId === lessonId);
    return (
      <div className="panel" style={{ maxWidth: '72ch', margin: '0 auto' }}>
        <span className="badge" style={{ marginBottom: '0.5rem' }}>
          <Lock size={12} aria-hidden="true" />
          Not yet published
        </span>
        <h1>{planned ? planned.title : `Lesson ${lessonId} is not yet published`}</h1>
        <p className="prose">
          Sprint 0.1 includes the complete M01 Diagnostic and Lesson 01 (<code>M01-L01</code>). Future
          lessons will be authored sequentially after founder review.
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
          <Link to="/learn/M01/M01-L01" className="btn btn-primary">
            Open M01 Lesson 01
          </Link>
          <Link to="/" className="btn">
            Return to Mission Control
          </Link>
        </div>
      </div>
    );
  }

  const tocItems = blocks.map((b, idx) => ({
    id: b.id,
    label:
      'title' in b && typeof b.title === 'string' && b.title.length > 0
        ? b.title
        : BLOCK_REGISTRY[b.type].label,
    step: idx + 1,
    typeLabel: BLOCK_REGISTRY[b.type].label,
  }));

  const curriculumDrawerContent = (
    <aside
      id="lesson-curriculum-drawer"
      className="lesson-drawer"
      aria-label="Curriculum outline and observable objectives"
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-3)',
        }}
      >
        <span className="telemetry-label">Curriculum &amp; Objectives</span>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCurriculumOpen(false)}
          aria-label="Close curriculum drawer"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <div>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.4rem' }}>
            Lesson Sections
          </div>
          <nav
            aria-label="Lesson sections"
            style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}
          >
            {tocItems.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={`lesson-toc-link ${activeAnchor === item.id ? 'active' : ''}`}
                onClick={() => setActiveAnchor(item.id)}
              >
                <span className="mono" style={{ fontSize: '0.72rem', marginRight: '0.35rem', color: 'var(--text-muted)' }}>
                  {String(item.step).padStart(2, '0')}
                </span>
                <span>{item.typeLabel}</span>
              </a>
            ))}
          </nav>
        </div>

        <div>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.45rem' }}>
            Objective Mastery
          </div>
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            {lesson.objectives.map((obj) => {
              const status = getEffectiveObjectiveStatus(state.objectives[obj.id]);
              const badgeCls =
                status === 'demonstrated'
                  ? 'badge-pass'
                  : status === 'review_due'
                    ? 'badge-amber'
                    : status === 'learning'
                      ? 'badge-accent'
                      : '';
              return (
                <li key={obj.id} className="panel-recessed" style={{ padding: '0.55rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.35rem',
                      marginBottom: '0.2rem',
                    }}
                  >
                    <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {obj.id}
                    </span>
                    <span className={`badge ${badgeCls}`}>
                      {status === 'demonstrated' && <CheckCircle2 size={11} aria-hidden="true" />}
                      {status === 'review_due' && <Clock size={11} aria-hidden="true" />}
                      {status.replace('_', ' ')}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    {obj.observableSkill}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.4rem' }}>
            {mod.code} Sequence
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.8rem' }}>
            <Link to={`/learn/${mod.id}/diagnostic`}>{mod.code} Baseline Diagnostic</Link>
            {mod.plannedLessons.map((pl) => (
              <div
                key={pl.lessonId}
                style={{
                  color: pl.status === 'published' ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <span className="mono">{pl.lessonId}</span> ·{' '}
                {pl.status === 'published' ? 'Published' : 'Not yet published'}
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );

  const notesAndScratchpadPanel = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <div>
        <label
          htmlFor="lesson-notes-input"
          style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.35rem' }}
        >
          Personal Study Notes (Local Only)
        </label>
        <textarea
          id="lesson-notes-input"
          className="textarea-input"
          placeholder="Write edge cases, questions for oral review, or subtle traps..."
          value={state.notes[lesson.lessonId] ?? ''}
          onChange={(e) => saveLessonNote(lesson.lessonId, e.target.value)}
        />
      </div>

      <div>
        <div style={{ fontSize: '0.84rem', fontWeight: 600, marginBottom: '0.35rem' }}>
          Quick Python Scratchpad
        </div>
        <div
          style={{
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-sm)',
            overflow: 'hidden',
          }}
        >
          <PythonCodeEditor
            value={scratchCode}
            onChange={setScratchCode}
            onRunShortcut={runScratchpad}
            theme={state.preferences.theme}
            ariaLabel="Lesson quick Python scratchpad"
            isBusy={scratchBusy}
          />
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginTop: '0.5rem' }}>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={runScratchpad}
            disabled={scratchBusy}
          >
            <Play size={13} aria-hidden="true" />
            <span>Run Snippet</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              sharedPythonRuntime.stop();
              setScratchBusy(false);
            }}
            disabled={!scratchBusy}
          >
            <Square size={12} aria-hidden="true" />
            <span>Stop</span>
          </button>
        </div>

        <div style={{ marginTop: 'var(--space-3)' }}>
          <div
            className="mono"
            style={{
              fontSize: '0.75rem',
              color: 'var(--text-muted)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              marginBottom: '0.25rem',
            }}
          >
            <Terminal size={13} aria-hidden="true" />
            <span>Scratchpad Output</span>
          </div>
          <div className="console-pane" aria-live="polite">
            {scratchOut || 'Run a snippet above to inspect stdout here without leaving the page.'}
          </div>
        </div>
      </div>
    </div>
  );

  const activeLab =
    lesson.independentExercise[activeLabIndex] ?? lesson.independentExercise[0];

  const focusLayoutClass = [
    'lesson-focus-layout',
    curriculumOpen ? 'with-curriculum' : '',
    notesOpen ? 'with-notes' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="lesson-shell">
      {/* Compact Lesson Sub-Bar */}
      <div className="lesson-subbar" role="region" aria-label="Lesson workspace controls">
        <div className="lesson-subbar-left">
          <Link to={`/modules/${mod.id}`} className="btn btn-sm">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>{mod.code} Overview</span>
          </Link>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {lesson.lessonId} · v{lesson.version}
          </span>
        </div>

        <div className="lesson-subbar-right">
          {/* Focus Mode | Workbench Mode Segmented Toggle */}
          <div className="segmented-control" role="group" aria-label="Lesson layout mode">
            <button
              type="button"
              className={`segmented-btn ${viewMode === 'focus' ? 'active' : ''}`}
              aria-pressed={viewMode === 'focus'}
              onClick={() => handleSwitchViewMode('focus')}
            >
              <BookOpen size={14} aria-hidden="true" />
              <span>Focus Mode</span>
            </button>
            <button
              type="button"
              className={`segmented-btn ${viewMode === 'workbench' ? 'active' : ''}`}
              aria-pressed={viewMode === 'workbench'}
              onClick={() => handleSwitchViewMode('workbench')}
            >
              <Columns2 size={14} aria-hidden="true" />
              <span>Workbench Mode</span>
            </button>
          </div>

          {viewMode === 'focus' && (
            <>
              <button
                type="button"
                className={`btn btn-sm ${curriculumOpen ? 'btn-primary' : ''}`}
                aria-expanded={curriculumOpen}
                aria-controls="lesson-curriculum-drawer"
                onClick={() => setCurriculumOpen((open) => !open)}
              >
                <PanelLeft size={14} aria-hidden="true" />
                <span>Curriculum</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${notesOpen ? 'btn-primary' : ''}`}
                aria-expanded={notesOpen}
                aria-controls="lesson-notes-drawer"
                onClick={() => setNotesOpen((open) => !open)}
              >
                <NotebookPen size={14} aria-hidden="true" />
                <span>Notes &amp; Scratchpad</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Actual Lesson Title & Context Immediately Below Header (critical for mobile 360px-768px) */}
      <header
        className="panel"
        style={viewMode === 'focus' ? { maxWidth: 'min(100%, 74ch)', width: '100%', margin: '0 auto' } : undefined}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 'var(--space-2)',
            marginBottom: 'var(--space-2)',
          }}
        >
          <span className="badge badge-accent">{lesson.track.toUpperCase()} TRACK</span>
          <span className="badge">~{lesson.estimateMinutes} min</span>
          <span className="badge">Reviewer: {lesson.reviewerStatus.replaceAll('_', ' ')}</span>
        </div>
        <h1 style={{ marginBottom: '0.4rem' }}>{lesson.title}</h1>
        <p className="prose" style={{ marginBottom: 0 }}>
          {lesson.subtitle}
        </p>
      </header>

      {/* FOCUS MODE: Centered Illustrated Textbook Canvas + On-Demand Drawers */}
      {viewMode === 'focus' ? (
        <div className={focusLayoutClass}>
          {curriculumOpen && curriculumDrawerContent}

          <article className="lesson-focus-canvas" aria-label={lesson.title}>
            <BlockRenderer lesson={lesson} />
          </article>

          {notesOpen && (
            <aside
              id="lesson-notes-drawer"
              className="lesson-drawer"
              aria-label="Quick notes and Python scratchpad"
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                <span className="telemetry-label">Notes &amp; Scratchpad</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setNotesOpen(false)}
                  aria-label="Close notes and scratchpad drawer"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              {notesAndScratchpadPanel}
            </aside>
          )}
        </div>
      ) : (
        /* WORKBENCH MODE: Side-by-side Lesson Brief/Instruments + Interactive Lab/Scratchpad */
        <div
          ref={workbenchContainerRef}
          className="lesson-workbench"
          style={{ ['--workbench-left' as string]: `${splitPercent}%` }}
        >
          <article className="lesson-workbench-pane lesson-workbench-left" aria-label="Lesson brief and instruments">
            <BlockRenderer lesson={lesson} excludeTypes={['independent_lab']} />
          </article>

          <div
            role="separator"
            tabIndex={0}
            className="split-handle"
            aria-label="Adjust lesson workbench split width"
            aria-orientation="vertical"
            aria-valuemin={34}
            aria-valuemax={66}
            aria-valuenow={splitPercent}
            onPointerDown={handleSplitterPointerDown}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setSplitPercent((p) => Math.max(34, p - 4));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setSplitPercent((p) => Math.min(66, p + 4));
              }
            }}
          >
            <div className="split-handle-bar" />
          </div>

          <aside
            className="lesson-workbench-pane lesson-workbench-right"
            aria-label="Interactive lab and scratchpad workbench"
          >
            <div className="panel" style={{ padding: 'var(--space-3)' }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 'var(--space-2)',
                }}
              >
                <div className="segmented-control" role="group" aria-label="Workbench right pane">
                  <button
                    type="button"
                    className={`segmented-btn ${workbenchRightTab === 'lab' ? 'active' : ''}`}
                    aria-pressed={workbenchRightTab === 'lab'}
                    onClick={() => setWorkbenchRightTab('lab')}
                  >
                    <span>Interactive Labs ({lesson.independentExercise.length})</span>
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${workbenchRightTab === 'notes' ? 'active' : ''}`}
                    aria-pressed={workbenchRightTab === 'notes'}
                    onClick={() => setWorkbenchRightTab('notes')}
                  >
                    <span>Notes &amp; Scratchpad</span>
                  </button>
                </div>

                {workbenchRightTab === 'lab' && lesson.independentExercise.length > 1 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)' }}>
                    {lesson.independentExercise.map((lab, idx) => (
                      <button
                        key={lab.id}
                        type="button"
                        className={`btn btn-sm ${idx === activeLabIndex ? 'btn-primary' : ''}`}
                        onClick={() => setActiveLabIndex(idx)}
                      >
                        Lab {idx + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {workbenchRightTab === 'lab' && activeLab ? (
              <PythonLabWorkspace lab={activeLab} />
            ) : (
              <div className="panel">{notesAndScratchpadPanel}</div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
