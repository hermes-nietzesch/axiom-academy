import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Columns2,
  Lock,
  NotebookPen,
  PanelLeft,
  Play,
  RotateCcw,
  Square,
  Terminal,
  X,
} from 'lucide-react';
import {
  getLessonByIds,
  getModuleById,
  resolveLessonChapters,
  type LessonChapter,
} from '@curriculum/index';
import type { CompetencyDimension } from '@/features/progress/types';
import { useProgress } from '@/features/progress/ProgressContext';
import {
  COMPETENCY_DIMENSIONS,
  getEffectiveObjectiveStatus,
} from '@/features/review/scheduler';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import { InlineCodeText } from '@/components/common/InlineCodeText';
import { BlockRenderer } from '@/components/blocks/BlockRenderer';
import {
  resolveLessonBlocks,
  type LessonPackWithBlocks,
} from '@/components/blocks/registry';
import { PythonLabWorkspace } from '@/components/labs/PythonLabWorkspace';
import { PythonCodeEditor } from '@/components/labs/PythonCodeEditor';

type LessonViewMode = 'focus' | 'workbench';

interface LessonReadingPosition {
  activeChapterId: string;
  scrollY: number;
  mode: LessonViewMode;
}

const READING_POS_STORAGE_KEY = 'axiom_lesson_reading_pos_v1';
const VIEW_MODE_STORAGE_KEY = 'axiom_lesson_view_mode';
const SPLIT_STORAGE_KEY = 'axiom_lesson_workbench_split';
const DEFAULT_SCRATCH_CODE =
  'raw = " 84.5 "\nscore = float(raw)\nprint(score, type(score).__name__, score == 84.5)\n';

const DEBRIEF_DIMENSION_LABELS: Record<CompetencyDimension, string> = {
  recognition: 'Recognition',
  understanding: 'Understanding',
  implementation: 'Independent Implementation',
  transfer: 'Transfer',
  retention: 'Retention',
};

function readReadingPositionsMap(): Record<string, LessonReadingPosition> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(READING_POS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed as Record<string, LessonReadingPosition>;
  } catch {
    return {};
  }
}

function readLessonReadingPosition(lessonId: string): LessonReadingPosition | null {
  const map = readReadingPositionsMap();
  const entry = map[lessonId];
  if (!entry || typeof entry !== 'object') return null;
  const mode: LessonViewMode = entry.mode === 'workbench' ? 'workbench' : 'focus';
  const scrollY =
    typeof entry.scrollY === 'number' && Number.isFinite(entry.scrollY) && entry.scrollY >= 0
      ? Math.round(entry.scrollY)
      : 0;
  const activeChapterId =
    typeof entry.activeChapterId === 'string' ? entry.activeChapterId : '';
  return { activeChapterId, scrollY, mode };
}

function writeLessonReadingPosition(lessonId: string, pos: LessonReadingPosition): void {
  if (typeof window === 'undefined') return;
  try {
    const map = readReadingPositionsMap();
    map[lessonId] = {
      activeChapterId: pos.activeChapterId,
      scrollY: Math.max(0, Math.round(pos.scrollY)),
      mode: pos.mode,
    };
    window.localStorage.setItem(READING_POS_STORAGE_KEY, JSON.stringify(map));
    window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, pos.mode);
  } catch {
    /* ignore localStorage quota or privacy mode errors */
  }
}

function readFallbackViewMode(): LessonViewMode {
  if (typeof window === 'undefined') return 'focus';
  try {
    return window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) === 'workbench'
      ? 'workbench'
      : 'focus';
  } catch {
    return 'focus';
  }
}

function readStoredSplitPercent(): number {
  if (typeof window === 'undefined') return 48;
  try {
    const raw = Number(window.localStorage.getItem(SPLIT_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 35 && raw <= 68) return Math.round(raw);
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
  const { state, saveLessonNote, getObjectiveDimensions } = useProgress();

  const chapters = useMemo<LessonChapter[]>(
    () => (lesson ? resolveLessonChapters(lesson) : []),
    [lesson],
  );

  const initialPos = useMemo(
    () => readLessonReadingPosition(lessonId),
    [lessonId],
  );

  const [viewMode, setViewMode] = useState<LessonViewMode>(
    () => initialPos?.mode ?? readFallbackViewMode(),
  );
  const [activeChapterId, setActiveChapterId] = useState<string>(() => {
    if (
      initialPos?.activeChapterId &&
      chapters.some((c) => c.id === initialPos.activeChapterId)
    ) {
      return initialPos.activeChapterId;
    }
    return chapters[0]?.id ?? '';
  });

  const [curriculumOpen, setCurriculumOpen] = useState<boolean>(() => isDesktopWide());
  const [notesOpen, setNotesOpen] = useState<boolean>(false);
  const [splitPercent, setSplitPercent] = useState<number>(() => readStoredSplitPercent());
  const [activeLabIndex, setActiveLabIndex] = useState<number>(0);
  const [workbenchRightTab, setWorkbenchRightTab] = useState<'lab' | 'notes'>('lab');

  const [scratchCode, setScratchCode] = useState<string>(DEFAULT_SCRATCH_CODE);
  const [scratchOut, setScratchOut] = useState<string>('');
  const [scratchBusy, setScratchBusy] = useState<boolean>(false);

  const pendingScrollRestoreRef = useRef<number | null>(
    initialPos && initialPos.scrollY > 0 ? initialPos.scrollY : null,
  );
  const scrollSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const workbenchContainerRef = useRef<HTMLDivElement | null>(null);

  const activeChapterIndex = Math.max(
    0,
    chapters.findIndex((c) => c.id === activeChapterId),
  );
  const activeChapter = chapters[activeChapterIndex] ?? chapters[0];

  // Collapse chapter sidebar automatically below desktop/tablet breakpoint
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

  // Reconcile state when navigating to a different lessonId
  useEffect(() => {
    setActiveLabIndex(0);
    const saved = readLessonReadingPosition(lessonId);
    if (saved) {
      setViewMode(saved.mode);
      if (chapters.some((c) => c.id === saved.activeChapterId)) {
        setActiveChapterId(saved.activeChapterId);
      } else if (chapters[0]) {
        setActiveChapterId(chapters[0].id);
      }
      pendingScrollRestoreRef.current = saved.scrollY > 0 ? saved.scrollY : null;
    } else if (chapters[0]) {
      setActiveChapterId(chapters[0].id);
      pendingScrollRestoreRef.current = null;
    }
  }, [lessonId, chapters]);

  // Sync activeLabIndex when activeChapter introduces a specific lab block
  useEffect(() => {
    if (!lesson || !activeChapter) return;
    const chapterBlockSet = new Set(activeChapter.blockIds);
    const chapterLabBlock = resolveLessonBlocks(lesson).find(
      (b) => chapterBlockSet.has(b.id) && b.type === 'independent_lab',
    );
    if (chapterLabBlock && chapterLabBlock.type === 'independent_lab') {
      const idx = lesson.independentExercise.findIndex(
        (lab) => lab.id === chapterLabBlock.labId,
      );
      if (idx >= 0) {
        setActiveLabIndex(idx);
      }
    }
  }, [lesson, activeChapter]);

  // Persist reading position on chapter or mode change
  useEffect(() => {
    if (!lesson || !activeChapter) return;
    const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
    writeLessonReadingPosition(lesson.lessonId, {
      activeChapterId: activeChapter.id,
      scrollY: pendingScrollRestoreRef.current ?? currentY,
      mode: viewMode,
    });
  }, [lesson, activeChapter, viewMode]);

  // Persist scrollY (debounced) + flush on pagehide
  useEffect(() => {
    if (!lesson || !activeChapter || typeof window === 'undefined') return;
    const persistNow = () => {
      writeLessonReadingPosition(lesson.lessonId, {
        activeChapterId: activeChapter.id,
        scrollY: window.scrollY,
        mode: viewMode,
      });
    };

    const onScroll = () => {
      if (scrollSaveTimerRef.current !== null) {
        clearTimeout(scrollSaveTimerRef.current);
      }
      scrollSaveTimerRef.current = setTimeout(persistNow, 150);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', persistNow);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', persistNow);
      if (scrollSaveTimerRef.current !== null) {
        clearTimeout(scrollSaveTimerRef.current);
        scrollSaveTimerRef.current = null;
      }
    };
  }, [lesson, activeChapter, viewMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(splitPercent));
    } catch {
      /* ignore localStorage errors */
    }
  }, [splitPercent]);

  // Restore saved scroll offset after initial mount or Focus <-> Workbench switch
  useLayoutEffect(() => {
    const targetY = pendingScrollRestoreRef.current;
    if (targetY === null) return;
    pendingScrollRestoreRef.current = null;
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }
  }, [viewMode, activeChapterId]);

  const handleSelectChapter = useCallback(
    (nextChapterId: string) => {
      if (!nextChapterId || nextChapterId === activeChapter?.id) return;
      pendingScrollRestoreRef.current = 0;
      setActiveChapterId(nextChapterId);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [activeChapter?.id],
  );

  const handleSwitchViewMode = useCallback(
    (nextMode: LessonViewMode) => {
      if (nextMode === viewMode) return;
      pendingScrollRestoreRef.current =
        typeof window !== 'undefined' ? window.scrollY : 0;
      setViewMode(nextMode);
    },
    [viewMode],
  );

  const handleSplitterPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const container = workbenchContainerRef.current;
    if (!container) return;
    e.preventDefault();
    const rect = container.getBoundingClientRect();
    const onMove = (ev: PointerEvent) => {
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.round(Math.max(35, Math.min(68, pct))));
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

  const isChapterDemonstrated = (ch: LessonChapter): boolean =>
    ch.objectiveIds.every(
      (objId) => getEffectiveObjectiveStatus(state.objectives[objId]) === 'demonstrated',
    );

  // Mission Debrief 5-dimension summary across lesson objectives
  const lessonDebriefSummary = COMPETENCY_DIMENSIONS.map((dim) => {
    let required = 0;
    let satisfied = 0;
    for (const obj of lesson.objectives) {
      if (!obj.evidenceRequirements[dim]) continue;
      required += 1;
      if (getObjectiveDimensions(obj.id).dimensions[dim]) {
        satisfied += 1;
      }
    }
    return {
      dim,
      label: DEBRIEF_DIMENSION_LABELS[dim],
      required,
      satisfied,
    };
  });

  const isFinalChapter =
    Boolean(activeChapter) && activeChapter.number === chapters.length;
  const prevChapter = activeChapterIndex > 0 ? chapters[activeChapterIndex - 1] : null;
  const nextChapter =
    activeChapterIndex < chapters.length - 1 ? chapters[activeChapterIndex + 1] : null;

  const demonstratedCount = lesson.objectives.filter(
    (obj) => getEffectiveObjectiveStatus(state.objectives[obj.id]) === 'demonstrated',
  ).length;

  const chapterSidebarContent = (
    <aside
      id="lesson-chapter-sidebar"
      className="chapter-nav-rail"
      aria-label="Chapter navigation and lesson objectives"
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
        <span className="telemetry-label">Chapters ({chapters.length})</span>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCurriculumOpen(false)}
          aria-label="Close chapter navigation sidebar"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <nav aria-label="Lesson chapters" style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          {chapters.map((ch) => {
            const isCurrent = ch.id === activeChapter?.id;
            const chDone = isChapterDemonstrated(ch);
            return (
              <button
                key={ch.id}
                type="button"
                className={`lesson-toc-link ${isCurrent ? 'active' : ''}`}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => handleSelectChapter(ch.id)}
                style={{
                  background: isCurrent ? 'var(--accent-soft)' : 'transparent',
                  border: 'none',
                  borderLeft: isCurrent
                    ? '2px solid var(--accent-primary)'
                    : '2px solid transparent',
                  textAlign: 'left',
                  cursor: 'pointer',
                  width: '100%',
                  padding: '0.5rem 0.65rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.35rem',
                    marginBottom: '0.15rem',
                  }}
                >
                  <span className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                    Chapter {ch.number} · ~{ch.estimatedMinutes}m
                  </span>
                  {chDone && <CheckCircle2 size={13} color="var(--pass)" aria-hidden="true" />}
                </div>
                <div style={{ fontWeight: isCurrent ? 600 : 500, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                  {ch.title}
                </div>
                <div style={{ fontSize: '0.77rem', color: 'var(--text-muted)', lineHeight: 1.4, marginTop: '0.15rem' }}>
                  <InlineCodeText text={ch.navSubtitle ?? ch.summary} />
                </div>
              </button>
            );
          })}
        </nav>

        <details className="panel-recessed" style={{ padding: '0.6rem 0.7rem' }}>
          <summary style={{ cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            Lesson Objectives ({demonstratedCount}/{lesson.objectives.length} demonstrated)
          </summary>
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 'var(--space-2) 0 0',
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
                <li
                  key={obj.id}
                  style={{
                    padding: '0.5rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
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
                  {(state.objectives[obj.id]?.historicalAttainment ||
                    state.objectives[obj.id]?.legacyUnverified ||
                    state.objectives[obj.id]?.needsReview) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginBottom: '0.2rem' }}>
                      {state.objectives[obj.id]?.historicalAttainment &&
                        !state.objectives[obj.id]?.legacyUnverified && (
                          <span className="badge badge-pass">historical</span>
                        )}
                      {state.objectives[obj.id]?.legacyUnverified && (
                        <span className="badge badge-amber">
                          {state.objectives[obj.id]?.historicalAttainment
                            ? 'legacy historical (unverified)'
                            : 'legacy unverified'}
                        </span>
                      )}
                      {state.objectives[obj.id]?.needsReview && (
                        <span className="badge badge-fail">revision due</span>
                      )}
                    </div>
                  )}
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                    <InlineCodeText text={obj.observableSkill} />
                  </div>
                </li>
              );
            })}
          </ul>
        </details>

        <details className="panel-recessed" style={{ padding: '0.6rem 0.7rem' }}>
          <summary style={{ cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            {mod.code} Sequence ({mod.plannedLessons.length} planned)
          </summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.78rem', marginTop: 'var(--space-2)' }}>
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
        </details>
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

  const chapterStepper = (
    <nav className="chapter-stepper" aria-label="Chapter progress">
      {chapters.map((ch) => {
        const isActive = ch.id === activeChapter?.id;
        const isDone = isChapterDemonstrated(ch);
        return (
          <button
            key={ch.id}
            type="button"
            className={`chapter-stepper-item ${isActive ? 'active' : ''} ${
              isDone && !isActive ? 'completed' : ''
            }`}
            aria-current={isActive ? 'step' : undefined}
            onClick={() => handleSelectChapter(ch.id)}
          >
            <span className="mono" style={{ fontSize: '0.78rem' }}>
              {ch.number}.
            </span>
            <span>{ch.shortLabel}</span>
            {isDone && <CheckCircle2 size={13} aria-hidden="true" />}
          </button>
        );
      })}
    </nav>
  );

  const missionDebriefHeaderCard = isFinalChapter && (
    <section
      className="panel panel-accent"
      aria-labelledby="mission-debrief-summary-heading"
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-2)',
          marginBottom: 'var(--space-2)',
        }}
      >
        <span className="badge badge-accent">Mission Debrief · Evidence Snapshot</span>
        <span className="editorial-meta">
          {lesson.lessonId} across {lesson.objectives.length} objectives
        </span>
      </div>
      <h2 id="mission-debrief-summary-heading" style={{ marginBottom: '0.35rem' }}>
        Your Demonstrated Competencies So Far
      </h2>
      <div className="capability-strip" style={{ marginBottom: 'var(--space-3)' }}>
        {lessonDebriefSummary.map((item) => {
          const metAll = item.required > 0 && item.satisfied === item.required;
          return (
            <div
              key={item.dim}
              className={`capability-pill ${metAll ? 'satisfied' : ''}`}
            >
              <div className="capability-pill-head">
                <span style={{ fontSize: '0.78rem' }}>{item.label}</span>
                {metAll ? (
                  <CheckCircle2 size={13} color="var(--pass)" aria-hidden="true" />
                ) : (
                  <Circle size={12} color="var(--text-muted)" aria-hidden="true" />
                )}
              </div>
              <div className="capability-pill-meta">
                {item.satisfied}/{item.required} objectives
              </div>
            </div>
          );
        })}
      </div>
      <div className="callout callout-caution">
        <div className="callout-title">Retention Reality Check</div>
        <p style={{ margin: 0, fontSize: '0.88rem' }}>
          Completing this lesson in one sitting demonstrates initial performance,{' '}
          <strong>not</strong> long-term retention. Durable mastery requires delayed recall without
          hints across spaced review intervals ({lesson.reviewIntervalsDays.join(', ')} days).
        </p>
      </div>
    </section>
  );

  const chapterEndBlock = activeChapter && (
    <section className="panel" aria-label="Chapter wrap-up and navigation">
      {activeChapter.keyTakeaways && activeChapter.keyTakeaways.length > 0 && (
        <div style={{ marginBottom: 'var(--space-4)' }}>
          <div className="telemetry-label" style={{ marginBottom: 'var(--space-2)' }}>
            Chapter {activeChapter.number} Key Takeaways
          </div>
          <ul style={{ margin: 0, paddingLeft: '1.25rem', color: 'var(--text-secondary)' }}>
            {activeChapter.keyTakeaways.map((tk, idx) => (
              <li key={idx} style={{ marginBottom: '0.35rem' }}>
                <InlineCodeText text={tk} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeChapter.deepDive && (
        <details
          className="panel-recessed"
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
            Deep Dive: {activeChapter.deepDive.title}
          </summary>
          <p style={{ marginTop: 'var(--space-2)', marginBottom: 0, fontSize: '0.9rem' }}>
            <InlineCodeText text={activeChapter.deepDive.body} />
          </p>
        </details>
      )}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 'var(--space-3)',
          paddingTop: 'var(--space-3)',
          borderTop: '1px solid var(--border-subtle)',
        }}
      >
        {prevChapter ? (
          <button
            type="button"
            className="btn"
            onClick={() => handleSelectChapter(prevChapter.id)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>
              Previous: {prevChapter.number}. {prevChapter.shortLabel}
            </span>
          </button>
        ) : (
          <span className="editorial-meta">Chapter 1 of {chapters.length}</span>
        )}

        {nextChapter ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleSelectChapter(nextChapter.id)}
          >
            <span>
              Next: {nextChapter.number}. {nextChapter.shortLabel}
            </span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <Link to="/review" className="btn btn-primary">
              <RotateCcw size={15} aria-hidden="true" />
              <span>Open Review Schedule</span>
            </Link>
            <Link to={`/exam/${lesson.moduleId}`} className="btn">
              <span>{lesson.moduleId} Exam Demo</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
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
                aria-controls="lesson-chapter-sidebar"
                onClick={() => setCurriculumOpen((open) => !open)}
              >
                <PanelLeft size={14} aria-hidden="true" />
                <span>Chapters</span>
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

      {/* Compact Editorial Lesson Header + Horizontal Chapter Progress Stepper */}
      <div
        style={
          viewMode === 'focus'
            ? { maxWidth: 'min(100%, 74ch)', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }
            : { display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }
        }
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', marginBottom: '0.35rem' }}>
              <span className="badge badge-accent">{lesson.track.toUpperCase()} TRACK</span>
              <span className="badge">~{lesson.estimateMinutes} min total</span>
              <span className="badge">
                Chapter {activeChapter?.number ?? 1} of {chapters.length}
              </span>
            </div>
            <h1 style={{ fontSize: 'clamp(1.35rem, 2.2vw, 1.75rem)', marginBottom: '0.2rem' }}>
              {lesson.title}
            </h1>
          </div>
        </div>

        {chapterStepper}
      </div>

      {/* FOCUS MODE: Single Active Chapter in ~70ch Editorial Canvas + Collapsible Drawers */}
      {viewMode === 'focus' ? (
        <div className={focusLayoutClass}>
          {curriculumOpen && chapterSidebarContent}

          <article className="lesson-focus-canvas editorial-chapter" aria-label={activeChapter?.title ?? lesson.title}>
            {activeChapter && (
              <header className="panel" style={{ paddingBottom: 'var(--space-5)' }}>
                <div className="editorial-meta" style={{ marginBottom: '0.25rem' }}>
                  Chapter {activeChapter.number} of {chapters.length} · ~{activeChapter.estimatedMinutes}{' '}
                  min
                </div>
                <h2 className="editorial-chapter-title" style={{ marginBottom: '0.35rem' }}>
                  {activeChapter.title}
                </h2>
                <p className="prose" style={{ marginBottom: 0 }}>
                  <InlineCodeText text={activeChapter.summary} />
                </p>
              </header>
            )}

            {missionDebriefHeaderCard}

            {activeChapter && (
              <BlockRenderer lesson={lesson} blockIds={activeChapter.blockIds} />
            )}

            {chapterEndBlock}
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
        /* WORKBENCH MODE: Side-by-side Active Chapter Brief/Visuals + Interactive Labs / Scratchpad */
        <div
          ref={workbenchContainerRef}
          className="lesson-workbench"
          style={{ ['--workbench-left' as string]: `${splitPercent}%` }}
        >
          <article
            className="lesson-workbench-pane lesson-workbench-left"
            aria-label="Active chapter brief and visual instruments"
          >
            {activeChapter && (
              <header className="panel">
                <div className="editorial-meta" style={{ marginBottom: '0.2rem' }}>
                  Chapter {activeChapter.number} of {chapters.length} · ~{activeChapter.estimatedMinutes}{' '}
                  min
                </div>
                <h2 className="editorial-chapter-title" style={{ marginBottom: '0.35rem' }}>
                  {activeChapter.title}
                </h2>
                <p className="prose" style={{ marginBottom: 0 }}>
                  <InlineCodeText text={activeChapter.summary} />
                </p>
              </header>
            )}

            {missionDebriefHeaderCard}

            {activeChapter && (
              <BlockRenderer
                lesson={lesson}
                blockIds={activeChapter.blockIds}
                excludeTypes={['independent_lab']}
              />
            )}

            {chapterEndBlock}
          </article>

          <div
            role="separator"
            tabIndex={0}
            className="split-handle"
            aria-label="Adjust lesson workbench split width"
            aria-orientation="vertical"
            aria-valuemin={35}
            aria-valuemax={68}
            aria-valuenow={splitPercent}
            onPointerDown={handleSplitterPointerDown}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setSplitPercent((p) => Math.max(35, p - 4));
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                setSplitPercent((p) => Math.min(68, p + 4));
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
