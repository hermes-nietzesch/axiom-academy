import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CURRICULUM_CATALOG,
  PUBLISHED_LESSONS,
  getAllRecallItems,
  getDiagnosticByModuleId,
  getLabById,
  getLessonByIds,
  getLessonByLabId,
  getObjectiveById,
  getResolvedLabVariant,
} from '@curriculum/index';
import {
  clearAllStoredProgress,
  clearQuarantinedProgress as clearQuarantineStore,
  getQuarantinedProgress,
  loadProgressDetailed,
  loadProgressSync,
  saveProgress,
  type SaveProgressResult,
} from './storage';
import { createInitialProgressState } from './schema';
import type {
  AssistanceEventType,
  AxiomProgressState,
  CompetencyDimension,
  DiagnosticRecord,
  EvidenceMode,
  EvidenceRecord,
  LabProgress,
  LabVariantExposure,
  QuarantinedProgressRecord,
  QuizAttemptSnapshot,
  RuntimeEvent,
  ThemeMode,
} from './types';
import {
  deriveObjectiveCompetency,
  getEffectiveObjectiveStatus,
  getReviewQueue,
  recordObjectivePractice,
  recordReviewOutcome,
  type DerivedObjectiveCompetency,
} from '../review/scheduler';
import type { PythonGradeResult } from '../python/types';

export interface NextActionRecommendation {
  title: string;
  description: string;
  ctaLabel: string;
  to: string;
  badge: string;
}

const LAB_CODE_DEBOUNCE_MS = 300;
const RUNTIME_ONLY_STATUSES = new Set(['stopped', 'timeout', 'worker_error']);

function makeRecordId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function applyDocumentPreferences(state: AxiomProgressState): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', state.preferences.theme);
  document.documentElement.setAttribute(
    'data-reduced-motion',
    state.preferences.reducedMotion ? 'true' : 'false',
  );
}

function ensureLabRecord(
  prevLabs: Record<string, LabProgress>,
  labId: string,
  fallbackCode = '',
): LabProgress {
  const existing = prevLabs[labId];
  if (existing) {
    const code = existing.currentCode ?? existing.latestCode ?? fallbackCode;
    return {
      ...existing,
      currentCode: code,
      latestCode: code,
      lastTestedSnapshot: existing.lastTestedSnapshot ?? null,
      historicalIndependentPass: existing.historicalIndependentPass ?? null,
      exposedVariants: existing.exposedVariants ?? {},
      activeVariantId: existing.activeVariantId ?? 'v1',
    };
  }
  return {
    labId,
    currentCode: fallbackCode,
    latestCode: fallbackCode,
    lastTestedSnapshot: null,
    historicalIndependentPass: null,
    exposedVariants: {},
    activeVariantId: 'v1',
    hintsRevealed: 0,
    solutionRevealed: false,
    passedIndependently: false,
    passedAssisted: false,
    lastPassedCount: 0,
    lastTotalCount: 0,
    lastRunAt: null,
    attempts: [],
  };
}

function ensureVariantExposure(
  lab: LabProgress,
  variantId: string,
): LabVariantExposure {
  return (
    lab.exposedVariants?.[variantId] ?? {
      assisted: false,
      assistanceEvents: [],
      hintsRevealed: 0,
      solutionRevealed: false,
      pitfallViewed: false,
    }
  );
}

/**
 * Computes next recommended action dynamically from CURRICULUM_CATALOG, PUBLISHED_LESSONS,
 * prerequisites, and objective evidence (zero hardcoded lab IDs).
 */
export function computeNextAction(
  state: AxiomProgressState,
  nowIso = new Date().toISOString(),
): NextActionRecommendation {
  const recallItems = getAllRecallItems();
  const dueReviewCount = getReviewQueue(state, recallItems, nowIso).dueNow.length;

  if (dueReviewCount > 0) {
    return {
      title: `Complete ${dueReviewCount} scheduled recall check${dueReviewCount > 1 ? 's' : ''}`,
      description:
        'Spaced retrieval items are due now based on your prior objective passes.',
      ctaLabel: 'Open Review Queue',
      to: '/review',
      badge: 'Review Due',
    };
  }

  const publishedModules = CURRICULUM_CATALOG.modules.filter(
    (m) => m.status !== 'not_yet_published',
  );

  const isModuleDemonstrated = (moduleId: string): boolean => {
    const modLessons = PUBLISHED_LESSONS.filter((l) => l.moduleId === moduleId);
    if (modLessons.length === 0) return false;
    return modLessons.every((lesson) =>
      lesson.objectives.every((obj) => {
        const prog = state.objectives[obj.id];
        return (
          getEffectiveObjectiveStatus(prog, nowIso) === 'demonstrated' &&
          !prog?.needsReview
        );
      }),
    );
  };

  const activeModule =
    publishedModules.find(
      (mod) =>
        mod.prerequisites.every((prereqId) => isModuleDemonstrated(prereqId)) &&
        !isModuleDemonstrated(mod.id),
    ) ?? publishedModules[0];

  if (!activeModule) {
    return {
      title: 'Explore Curriculum Roadmap',
      description: 'Review published modules and learning objectives.',
      ctaLabel: 'Open Mission Control',
      to: '/',
      badge: 'Curriculum',
    };
  }

  if (activeModule.diagnosticId) {
    const diagnosticPack = getDiagnosticByModuleId(activeModule.id);
    if (diagnosticPack && state.diagnostic?.diagnosticId !== activeModule.diagnosticId) {
      return {
        title: `Run ${activeModule.code} Baseline Diagnostic`,
        description: diagnosticPack.summary,
        ctaLabel: `Start ${activeModule.code} Diagnostic`,
        to: `/learn/${activeModule.id}/diagnostic`,
        badge: 'Recommended First Step',
      };
    }
  }

  const publishedPlannedLessons = activeModule.plannedLessons.filter(
    (l) => l.status === 'published',
  );
  const completedLessonIds = new Set<string>();

  for (const planned of publishedPlannedLessons) {
    const lesson = getLessonByIds(activeModule.id, planned.lessonId);
    if (!lesson) continue;

    const lessonPrereqsSatisfied = lesson.prerequisites.every((prereq) => {
      const matchingLesson = PUBLISHED_LESSONS.find((l) => l.lessonId === prereq);
      if (!matchingLesson) return true; // Advisory label such as diagnostic recommendation
      return (
        completedLessonIds.has(matchingLesson.lessonId) ||
        matchingLesson.objectives.every(
          (obj) =>
            getEffectiveObjectiveStatus(state.objectives[obj.id], nowIso) === 'demonstrated' &&
            !state.objectives[obj.id]?.needsReview,
        )
      );
    });

    if (!lessonPrereqsSatisfied) continue;

    for (let idx = 0; idx < lesson.independentExercise.length; idx += 1) {
      const lab = lesson.independentExercise[idx];
      const lp = state.labs[lab.id];
      const hasAnyPass = Boolean(
        lp?.historicalIndependentPass || lp?.passedIndependently || lp?.passedAssisted,
      );
      if (!hasAnyPass) {
        if (idx === 0) {
          return {
            title: lesson.title,
            description: lesson.subtitle,
            ctaLabel: `Continue ${lesson.lessonId}`,
            to: `/learn/${lesson.moduleId}/${lesson.lessonId}`,
            badge: `Core ${lesson.lessonId}`,
          };
        }
        return {
          title: `Complete ${lab.title}`,
          description: `${lab.contextLabel} — apply core concepts to an independent lab scenario.`,
          ctaLabel: 'Open Lab Studio',
          to: `/lab/${lab.id}`,
          badge:
            lesson.transferChallenge.linkedLabId === lab.id
              ? 'Transfer Task'
              : 'Independent Lab',
        };
      }
    }

    const demonstratedCount = lesson.objectives.filter((obj) => {
      const prog = state.objectives[obj.id];
      return (
        getEffectiveObjectiveStatus(prog, nowIso) === 'demonstrated' &&
        !prog?.needsReview
      );
    }).length;

    if (demonstratedCount < lesson.objectives.length) {
      return {
        title: `Solidify Remaining ${activeModule.code} Objectives`,
        description: `${demonstratedCount}/${lesson.objectives.length} ${lesson.lessonId} objectives demonstrated independently. Complete unseen checks or solve assisted labs without hints.`,
        ctaLabel: `Return to ${lesson.lessonId}`,
        to: `/learn/${lesson.moduleId}/${lesson.lessonId}`,
        badge: 'Mastery Check',
      };
    }

    completedLessonIds.add(lesson.lessonId);
  }

  return {
    title: `Practice ${activeModule.code} Exam Demo & Export Brief`,
    description:
      'You have completed all published module objectives. Try the simulated oral exam demo or export a ChatGPT interview brief.',
    ctaLabel: `Open ${activeModule.code} Exam Demo`,
    to: `/exam/${activeModule.id}`,
    badge: 'Module Ready',
  };
}

interface ProgressContextValue {
  state: AxiomProgressState;
  hydrated: boolean;
  dueReviewCount: number;
  nextAction: NextActionRecommendation;
  quarantinedRaw: QuarantinedProgressRecord | null;
  lastStorageError: string | null;
  clearQuarantinedProgress: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setReducedMotion: (enabled: boolean) => void;
  saveLabCode: (labId: string, code: string) => void;
  flushPendingSaves: () => void;
  recordHintUsed: (labId: string, starterCode: string, totalHintsRevealed: number) => void;
  recordSolutionRevealed: (labId: string, starterCode: string) => void;
  recordAssistanceEvent: (params: {
    labId: string;
    event: AssistanceEventType;
    variantId?: string;
    starterCode?: string;
    totalHintsRevealed?: number;
  }) => void;
  recordRuntimeEvent: (event: RuntimeEvent) => void;
  switchLabVariant: (params: {
    labId: string;
    variantId: string;
    starterCode?: string;
  }) => void;
  recordLabGrade: (params: {
    labId: string;
    code: string;
    objectiveIds: string[];
    result: PythonGradeResult;
    mode?: EvidenceMode;
    variantId?: string;
  }) => void;
  submitPrediction: (params: {
    challengeId: string;
    selectedOptionId: string;
    reasoningNote: string;
    correct: boolean;
    variantId?: string;
  }) => void;
  recordUnderstandingRubricExposure: (checkId: string, objectiveId?: string) => void;
  submitUnderstandingCheck: (params: {
    checkId: string;
    objectiveId: string;
    selectedOptionId: string;
    correct: boolean;
    variantId?: string;
    assisted?: boolean;
  }) => void;
  submitQuizAnswer: (params: {
    quizId: string;
    objectiveId: string;
    selectedOptionId: string;
    correct: boolean;
  }) => void;
  submitQuizVariantAnswer: (params: {
    quizId: string;
    objectiveId: string;
    selectedOptionId: string;
    correct: boolean;
    variantId: string;
    contentVersion?: string;
  }) => void;
  completeDiagnostic: (record: DiagnosticRecord) => void;
  submitReviewResult: (params: {
    recallId: string;
    objectiveId: string;
    correct: boolean;
  }) => void;
  getObjectiveDimensions: (objectiveId: string) => DerivedObjectiveCompetency;
  saveLessonNote: (lessonId: string, note: string) => void;
  importProgressState: (next: AxiomProgressState) => Promise<void>;
  resetProgressState: () => Promise<void>;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AxiomProgressState>(() => loadProgressSync());
  const [hydrated, setHydrated] = useState(false);
  const [quarantinedRaw, setQuarantinedRaw] = useState<QuarantinedProgressRecord | null>(() =>
    getQuarantinedProgress(),
  );
  const [lastStorageError, setLastStorageError] = useState<string | null>(null);

  const hydratedRef = useRef(false);
  const latestStateRef = useRef(state);
  latestStateRef.current = state;
  const preHydrationUpdatersRef = useRef<Array<(s: AxiomProgressState) => AxiomProgressState>>([]);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDebouncedSaveRef = useRef(false);

  const handlePersistResult = useCallback((res: SaveProgressResult) => {
    if (!res.ok) {
      setLastStorageError(res.error ?? 'Failed to persist progress.');
    } else {
      setLastStorageError(null);
    }
  }, []);

  const flushPendingSaves = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (pendingDebouncedSaveRef.current) {
      pendingDebouncedSaveRef.current = false;
      void saveProgress(latestStateRef.current).then(handlePersistResult);
    }
  }, [handlePersistResult]);

  useEffect(() => {
    let active = true;
    loadProgressDetailed().then(({ state: loaded, quarantined, storageError, isNewSeed }) => {
      if (!active) return;

      let reconciled = loaded;
      if (isNewSeed && latestStateRef.current.assessmentSeed) {
        reconciled = {
          ...reconciled,
          assessmentSeed: latestStateRef.current.assessmentSeed,
        };
      }
      const queued = preHydrationUpdatersRef.current;
      preHydrationUpdatersRef.current = [];

      if (queued.length > 0) {
        for (const updater of queued) {
          reconciled = updater(reconciled);
        }
        reconciled = {
          ...reconciled,
          updatedAt: new Date().toISOString(),
        };
        void saveProgress(reconciled).then(handlePersistResult);
      } else if (isNewSeed) {
        void saveProgress(reconciled).then(handlePersistResult);
      }

      hydratedRef.current = true;
      latestStateRef.current = reconciled;
      setState(reconciled);
      if (quarantined) setQuarantinedRaw(quarantined);
      if (storageError) setLastStorageError(storageError);
      applyDocumentPreferences(reconciled);
      setHydrated(true);
    });

    const handlePageHide = () => flushPendingSaves();
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        flushPendingSaves();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', handlePageHide);
      window.addEventListener('popstate', handlePageHide);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      active = false;
      flushPendingSaves();
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', handlePageHide);
        window.removeEventListener('popstate', handlePageHide);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [flushPendingSaves, handlePersistResult]);

  useEffect(() => {
    applyDocumentPreferences(state);
  }, [state]);

  const commit = useCallback(
    (
      updater: (prev: AxiomProgressState) => AxiomProgressState,
      options?: { debounced?: boolean },
    ) => {
      const wrappedUpdater = (prev: AxiomProgressState): AxiomProgressState => {
        const updated = updater(prev);
        if (updated === prev) return prev;
        return {
          ...updated,
          updatedAt: new Date().toISOString(),
        };
      };

      if (!hydratedRef.current) {
        preHydrationUpdatersRef.current.push(wrappedUpdater);
      }

      setState((prev) => {
        const next = wrappedUpdater(prev);
        if (next === prev) return prev;
        latestStateRef.current = next;

        if (options?.debounced) {
          pendingDebouncedSaveRef.current = true;
          if (debounceTimerRef.current !== null) {
            clearTimeout(debounceTimerRef.current);
          }
          debounceTimerRef.current = setTimeout(() => {
            debounceTimerRef.current = null;
            pendingDebouncedSaveRef.current = false;
            void saveProgress(latestStateRef.current).then(handlePersistResult);
          }, LAB_CODE_DEBOUNCE_MS);
        } else {
          if (debounceTimerRef.current !== null) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
          }
          pendingDebouncedSaveRef.current = false;
          void saveProgress(next).then(handlePersistResult);
        }

        return next;
      });
    },
    [handlePersistResult],
  );

  const clearQuarantinedProgress = useCallback(() => {
    clearQuarantineStore();
    setQuarantinedRaw(null);
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      commit((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, theme },
      }));
    },
    [commit],
  );

  const toggleTheme = useCallback(() => {
    commit((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        theme: prev.preferences.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  }, [commit]);

  const setReducedMotion = useCallback(
    (reducedMotion: boolean) => {
      commit((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, reducedMotion },
      }));
    },
    [commit],
  );

  const saveLabCode = useCallback(
    (labId: string, code: string) => {
      commit(
        (prev) => {
          const existing = prev.labs[labId];
          if (existing && (existing.currentCode ?? existing.latestCode) === code) {
            return prev;
          }
          const current = existing ?? ensureLabRecord(prev.labs, labId, code);
          return {
            ...prev,
            labs: {
              ...prev.labs,
              [labId]: {
                ...current,
                currentCode: code,
                latestCode: code,
              },
            },
          };
        },
        { debounced: true },
      );
    },
    [commit],
  );

  const recordAssistanceEvent = useCallback(
    ({
      labId,
      event,
      variantId,
      starterCode = '',
      totalHintsRevealed,
    }: {
      labId: string;
      event: AssistanceEventType;
      variantId?: string;
      starterCode?: string;
      totalHintsRevealed?: number;
    }) => {
      commit((prev) => {
        const current = ensureLabRecord(prev.labs, labId, starterCode);
        const activeVariant = variantId ?? current.activeVariantId ?? 'v1';
        const prevExposure = ensureVariantExposure(current, activeVariant);
        const events = prevExposure.assistanceEvents.includes(event)
          ? prevExposure.assistanceEvents
          : [...prevExposure.assistanceEvents, event];

        const nextHints =
          event === 'hint'
            ? Math.max(
                prevExposure.hintsRevealed,
                totalHintsRevealed ?? prevExposure.hintsRevealed + 1,
              )
            : prevExposure.hintsRevealed;
        const nextSol =
          prevExposure.solutionRevealed || event === 'solution_reveal';
        const nextPitfall =
          prevExposure.pitfallViewed || event === 'pitfall';

        const nextExposure: LabVariantExposure = {
          assisted: true,
          assistanceEvents: events,
          hintsRevealed: nextHints,
          solutionRevealed: nextSol,
          pitfallViewed: nextPitfall,
        };

        return {
          ...prev,
          labs: {
            ...prev.labs,
            [labId]: {
              ...current,
              hintsRevealed: Math.max(current.hintsRevealed, nextHints),
              solutionRevealed: current.solutionRevealed || nextSol,
              exposedVariants: {
                ...(current.exposedVariants ?? {}),
                [activeVariant]: nextExposure,
              },
            },
          },
        };
      });
    },
    [commit],
  );

  const recordHintUsed = useCallback(
    (labId: string, starterCode: string, totalHintsRevealed: number) => {
      recordAssistanceEvent({
        labId,
        event: 'hint',
        starterCode,
        totalHintsRevealed,
      });
    },
    [recordAssistanceEvent],
  );

  const recordSolutionRevealed = useCallback(
    (labId: string, starterCode: string) => {
      recordAssistanceEvent({
        labId,
        event: 'solution_reveal',
        starterCode,
      });
    },
    [recordAssistanceEvent],
  );

  const recordRuntimeEvent = useCallback(
    (event: RuntimeEvent) => {
      commit((prev) => ({
        ...prev,
        runtimeEvents: [
          ...prev.runtimeEvents,
          {
            ...event,
            id: event.id ?? makeRecordId('rt'),
          },
        ],
      }));
    },
    [commit],
  );

  const switchLabVariant = useCallback(
    ({
      labId,
      variantId,
      starterCode,
    }: {
      labId: string;
      variantId: string;
      starterCode?: string;
    }) => {
      commit((prev) => {
        const labDef = getLabById(labId)?.lab;
        const resolvedStarter =
          starterCode ??
          (labDef ? getResolvedLabVariant(labDef, variantId).starterCode : '');
        const current = ensureLabRecord(prev.labs, labId, resolvedStarter);
        const exposure = ensureVariantExposure(current, variantId);

        return {
          ...prev,
          labs: {
            ...prev.labs,
            [labId]: {
              ...current,
              activeVariantId: variantId,
              currentCode: resolvedStarter,
              latestCode: resolvedStarter,
              hintsRevealed: exposure.hintsRevealed,
              solutionRevealed: exposure.solutionRevealed,
            },
          },
        };
      });
    },
    [commit],
  );

  const recordLabGrade = useCallback(
    ({
      labId,
      code,
      objectiveIds,
      result,
      mode,
      variantId,
    }: {
      labId: string;
      code: string;
      objectiveIds: string[];
      result: PythonGradeResult;
      mode?: EvidenceMode;
      variantId?: string;
    }) => {
      const nowIso = new Date().toISOString();
      commit((prev) => {
        const currentLab = ensureLabRecord(prev.labs, labId, code);
        const activeVariant = variantId ?? currentLab.activeVariantId ?? 'v1';
        const exposure = ensureVariantExposure(currentLab, activeVariant);

        const labEntry = getLabById(labId);
        const lesson = getLessonByLabId(labId);
        const isDiagnosticLab = Boolean(labEntry && !lesson);

        const resolvedMeta = labEntry
          ? getResolvedLabVariant(labEntry.lab, activeVariant)
          : { starterCode: '', contentVersion: '0.1.0', testVersion: '0.1.0' };

        // H-4: Runtime-only interruptions (stopped/timeout/worker_error) are logged to runtimeEvents ONLY
        if (RUNTIME_ONLY_STATUSES.has(result.status)) {
          const runtimeEvent: RuntimeEvent = {
            id: makeRecordId('rt'),
            kind: result.status as RuntimeEvent['kind'],
            itemId: labId,
            timestamp: nowIso,
            detail: result.errorMessage ?? result.stderr ?? `Execution ended with status ${result.status}`,
          };

          return {
            ...prev,
            labs: {
              ...prev.labs,
              [labId]: {
                ...currentLab,
                currentCode: code,
                latestCode: code,
              },
            },
            runtimeEvents: [...prev.runtimeEvents, runtimeEvent],
          };
        }

        // B-1: Integrity violations are logged separately from ordinary educational failures and NEVER award credit
        if (result.status === 'integrity_flagged') {
          const integrityDetail =
            result.integrityViolation ??
            result.errorMessage ??
            'Integrity violation flagged during grading.';
          const runtimeEvent: RuntimeEvent = {
            id: makeRecordId('rt'),
            kind: 'integrity_flagged',
            itemId: labId,
            timestamp: nowIso,
            detail: integrityDetail,
          };

          return {
            ...prev,
            labs: {
              ...prev.labs,
              [labId]: {
                ...currentLab,
                currentCode: code,
                latestCode: code,
                lastTestedSnapshot: {
                  code,
                  timestamp: nowIso,
                  passedCount: 0,
                  totalCount: result.totalCount,
                  allPassed: false,
                  status: 'integrity_flagged',
                  testVersion: resolvedMeta.testVersion,
                  mode: mode ?? (isDiagnosticLab ? 'diagnostic' : 'practice'),
                  variantId: activeVariant,
                },
                lastPassedCount: 0,
                lastTotalCount: result.totalCount,
                lastRunAt: nowIso,
                attempts: [
                  ...currentLab.attempts.slice(-19),
                  {
                    timestamp: nowIso,
                    passedCount: 0,
                    totalCount: result.totalCount,
                    allPassed: false,
                    independent: false,
                    hintsUsed: currentLab.hintsRevealed,
                    solutionRevealed: currentLab.solutionRevealed,
                    status: 'integrity_flagged',
                    variantId: activeVariant,
                    mode: mode ?? (isDiagnosticLab ? 'diagnostic' : 'practice'),
                  },
                ],
              },
            },
            runtimeEvents: [...prev.runtimeEvents, runtimeEvent],
          };
        }

        // B-4: Rerunning an already-passed variant or running untouched starter code is practice,
        // NEVER invalidating previously demonstrated competence.
        const isAlreadyPassedVariant = Boolean(
          currentLab.historicalIndependentPass?.variantId === activeVariant ||
            currentLab.attempts.some(
              (a) =>
                a.allPassed &&
                a.independent &&
                (a.variantId ?? 'v1') === activeVariant,
            ),
        );
        const isStarterCode =
          Boolean(resolvedMeta.starterCode) &&
          code.trim() === resolvedMeta.starterCode.trim();

        const requestedMode: EvidenceMode =
          mode ?? (isDiagnosticLab ? 'diagnostic' : 'practice');
        const effectiveMode: EvidenceMode =
          !isDiagnosticLab &&
          (isAlreadyPassedVariant || (isStarterCode && !result.allPassed))
            ? 'practice'
            : requestedMode;

        const assisted =
          exposure.assisted ||
          currentLab.hintsRevealed > 0 ||
          currentLab.solutionRevealed;
        const independent =
          result.allPassed &&
          result.status === 'ok' &&
          !assisted;
        const isTransferLab = lesson?.transferChallenge.linkedLabId === labId;
        const evidenceType: CompetencyDimension = isTransferLab
          ? 'transfer'
          : 'implementation';

        const assistanceEvents: AssistanceEventType[] = [...exposure.assistanceEvents];
        if (currentLab.hintsRevealed > 0 && !assistanceEvents.includes('hint')) {
          assistanceEvents.push('hint');
        }
        if (currentLab.solutionRevealed && !assistanceEvents.includes('solution_reveal')) {
          assistanceEvents.push('solution_reveal');
        }

        const nextSnapshot = {
          code,
          timestamp: nowIso,
          passedCount: result.passedCount,
          totalCount: result.totalCount,
          allPassed: result.allPassed,
          status: result.status,
          testVersion: resolvedMeta.testVersion,
          mode: effectiveMode,
          variantId: activeVariant,
        };

        const shouldSetIndependentPass =
          independent && effectiveMode !== 'diagnostic';

        const nextLab: LabProgress = {
          ...currentLab,
          currentCode: code,
          latestCode: code,
          lastTestedSnapshot: nextSnapshot,
          historicalIndependentPass: shouldSetIndependentPass
            ? {
                code,
                timestamp: nowIso,
                variantId: activeVariant,
                testVersion: resolvedMeta.testVersion,
              }
            : (currentLab.historicalIndependentPass ?? null),
          activeVariantId: activeVariant,
          passedIndependently:
            currentLab.passedIndependently || shouldSetIndependentPass,
          passedAssisted:
            currentLab.passedAssisted ||
            (result.allPassed && !independent && effectiveMode !== 'diagnostic'),
          lastPassedCount: result.passedCount,
          lastTotalCount: result.totalCount,
          lastRunAt: nowIso,
          attempts: [
            ...currentLab.attempts.slice(-19),
            {
              timestamp: nowIso,
              passedCount: result.passedCount,
              totalCount: result.totalCount,
              allPassed: result.allPassed,
              independent,
              hintsUsed: currentLab.hintsRevealed,
              solutionRevealed: currentLab.solutionRevealed,
              status: result.status,
              variantId: activeVariant,
              mode: effectiveMode,
              ...(result.trialSeed ? { trialSeed: result.trialSeed } : {}),
            },
          ],
        };

        const evidenceRecord: EvidenceRecord = {
          id: makeRecordId('ev'),
          objectiveIds: [...objectiveIds],
          itemId: labId,
          variantId: activeVariant,
          contentVersion: resolvedMeta.contentVersion,
          testVersion: resolvedMeta.testVersion,
          timestamp: nowIso,
          mode: effectiveMode,
          evidenceType,
          source: 'deterministic',
          outcome: result.allPassed ? 'pass' : 'fail',
          assisted,
          assistanceEvents,
          codeSnapshot: code,
          testSummary: {
            passedCount: result.passedCount,
            totalCount: result.totalCount,
            status: result.status,
          },
        };

        // M-6: Diagnostic lab runs calibrate only and NEVER award lesson objective mastery
        const nextObjectives = { ...prev.objectives };
        if (effectiveMode !== 'diagnostic') {
          for (const objId of objectiveIds) {
            nextObjectives[objId] = recordObjectivePractice(nextObjectives[objId], {
              objectiveId: objId,
              passed: result.allPassed,
              hintsUsed: currentLab.hintsRevealed,
              solutionRevealed: currentLab.solutionRevealed,
              assisted,
              mode: effectiveMode,
              evidenceType,
              source: 'deterministic',
              nowIso,
            });
          }
        }

        return {
          ...prev,
          labs: {
            ...prev.labs,
            [labId]: nextLab,
          },
          objectives: nextObjectives,
          evidenceRecords: [...prev.evidenceRecords, evidenceRecord],
        };
      });
    },
    [commit],
  );

  const submitPrediction = useCallback(
    ({
      challengeId,
      selectedOptionId,
      reasoningNote,
      correct,
      variantId = 'v1',
    }: {
      challengeId: string;
      selectedOptionId: string;
      reasoningNote: string;
      correct: boolean;
      variantId?: string;
    }) => {
      const nowIso = new Date().toISOString();
      commit((prev) => {
        const existing = prev.predictions[challengeId];
        const alreadyAttemptedVariant = Boolean(
          existing?.variants?.[variantId] ||
            (variantId === 'v1' && existing?.revealed),
        );
        if (alreadyAttemptedVariant) {
          return prev;
        }

        const lesson = PUBLISHED_LESSONS.find(
          (l) => l.predictionChallenge.id === challengeId,
        );

        const nextEvidence = [...prev.evidenceRecords];
        const nextObjectives = { ...prev.objectives };
        if (lesson) {
          nextEvidence.push({
            id: makeRecordId('ev'),
            objectiveIds: [...lesson.predictionChallenge.objectiveIds],
            itemId: challengeId,
            variantId,
            contentVersion: lesson.version,
            testVersion: lesson.version,
            timestamp: nowIso,
            mode: 'practice',
            evidenceType: 'understanding',
            source: 'deterministic',
            outcome: correct ? 'pass' : 'fail',
            assisted: false,
            assistanceEvents: [],
            reasoningText: reasoningNote,
          });

          for (const objId of lesson.predictionChallenge.objectiveIds) {
            nextObjectives[objId] = recordObjectivePractice(nextObjectives[objId], {
              objectiveId: objId,
              passed: correct,
              mode: 'practice',
              evidenceType: 'understanding',
              source: 'deterministic',
              nowIso,
            });
          }
        }

        const snapshot = {
          selectedOptionId,
          reasoningNote,
          correct,
          timestamp: nowIso,
          variantId,
        };
        const firstAttempt = existing?.firstAttempt ?? snapshot;

        return {
          ...prev,
          predictions: {
            ...prev.predictions,
            [challengeId]: {
              challengeId,
              firstAttempt,
              variants: {
                ...(existing?.variants ?? (existing?.revealed ? { [firstAttempt.variantId]: firstAttempt } : {})),
                [variantId]: snapshot,
              },
              activeVariantId: variantId,
              selectedOptionId: firstAttempt.selectedOptionId,
              reasoningNote: firstAttempt.reasoningNote,
              correct: firstAttempt.correct,
              revealed: true,
              timestamp: firstAttempt.timestamp,
            },
          },
          objectives: nextObjectives,
          evidenceRecords: nextEvidence,
        };
      });
    },
    [commit],
  );

  const recordUnderstandingRubricExposure = useCallback(
    (checkId: string, objectiveId?: string) => {
      const nowIso = new Date().toISOString();
      commit((prev) => {
        const existing = prev.understandingChecks?.[checkId];
        const v1Committed = Boolean(
          existing?.variants?.v1 ||
            (!existing?.firstAttempt && existing?.selectedOptionId),
        );
        if (v1Committed || existing?.rubricExposedBeforeV1) {
          return prev;
        }
        let resolvedObjectiveId = existing?.objectiveId || objectiveId || '';
        if (!resolvedObjectiveId) {
          for (const l of PUBLISHED_LESSONS) {
            const uc = l.understandingChecks?.find((u) => u.mechanismCheck?.id === checkId);
            if (uc) {
              resolvedObjectiveId = uc.objectiveId;
              break;
            }
            const blk = l.blocks?.find(
              (b) => b.type === 'retrieval_prompt' && b.mechanismCheck?.id === checkId,
            );
            if (blk && blk.type === 'retrieval_prompt') {
              resolvedObjectiveId = blk.objectiveId;
              break;
            }
          }
        }
        return {
          ...prev,
          understandingChecks: {
            ...(prev.understandingChecks ?? {}),
            [checkId]: {
              checkId,
              objectiveId: resolvedObjectiveId || 'unknown',
              firstAttempt: existing?.firstAttempt,
              variants: existing?.variants,
              activeVariantId: existing?.activeVariantId ?? 'v1',
              rubricExposedBeforeV1: true,
              selectedOptionId: existing?.selectedOptionId ?? '',
              correct: existing?.correct ?? false,
              timestamp: existing?.timestamp ?? nowIso,
            },
          },
        };
      });
    },
    [commit],
  );

  const submitUnderstandingCheck = useCallback(
    ({
      checkId,
      objectiveId,
      selectedOptionId,
      correct,
      variantId = 'v1',
      assisted = false,
    }: {
      checkId: string;
      objectiveId: string;
      selectedOptionId: string;
      correct: boolean;
      variantId?: string;
      assisted?: boolean;
    }) => {
      const nowIso = new Date().toISOString();
      commit((prev) => {
        const existing = prev.understandingChecks?.[checkId];
        const alreadyAttemptedVariant = Boolean(
          existing?.variants?.[variantId] ||
            (variantId === 'v1' && !existing?.firstAttempt && existing?.selectedOptionId),
        );
        if (alreadyAttemptedVariant) {
          return prev;
        }

        const isAssisted = Boolean(
          assisted || (variantId === 'v1' && existing?.rubricExposedBeforeV1),
        );

        const evidenceRecord: EvidenceRecord = {
          id: makeRecordId('ev'),
          objectiveIds: [objectiveId],
          itemId: checkId,
          variantId,
          contentVersion: '0.5.1',
          testVersion: '0.5.1',
          timestamp: nowIso,
          mode: 'practice',
          evidenceType: 'understanding',
          source: 'deterministic',
          outcome: correct ? 'pass' : 'fail',
          assisted: isAssisted,
          assistanceEvents: isAssisted ? ['solution_reveal'] : [],
        };

        const snapshot = {
          selectedOptionId,
          correct,
          timestamp: nowIso,
          variantId,
          ...(isAssisted ? { assisted: true } : {}),
        };
        const hasRealFirst = Boolean(existing?.firstAttempt || existing?.selectedOptionId);
        const firstAttempt = hasRealFirst
          ? existing?.firstAttempt ?? {
              selectedOptionId: existing!.selectedOptionId,
              correct: existing!.correct,
              timestamp: existing!.timestamp,
              variantId: 'v1',
            }
          : snapshot;

        return {
          ...prev,
          understandingChecks: {
            ...(prev.understandingChecks ?? {}),
            [checkId]: {
              checkId,
              objectiveId,
              firstAttempt,
              variants: {
                ...(existing?.variants ?? (hasRealFirst ? { [firstAttempt.variantId]: firstAttempt } : {})),
                [variantId]: snapshot,
              },
              activeVariantId: variantId,
              rubricExposedBeforeV1: existing?.rubricExposedBeforeV1,
              selectedOptionId: firstAttempt.selectedOptionId,
              correct: firstAttempt.correct,
              timestamp: firstAttempt.timestamp,
            },
          },
          objectives: {
            ...prev.objectives,
            [objectiveId]: recordObjectivePractice(prev.objectives[objectiveId], {
              objectiveId,
              passed: correct,
              assisted: isAssisted,
              mode: 'practice',
              evidenceType: 'understanding',
              source: 'deterministic',
              nowIso,
            }),
          },
          evidenceRecords: [...prev.evidenceRecords, evidenceRecord],
        };
      });
    },
    [commit],
  );

  const submitQuizVariantAnswer = useCallback(
    ({
      quizId,
      objectiveId,
      selectedOptionId,
      correct,
      variantId,
      contentVersion = '0.1.0',
    }: {
      quizId: string;
      objectiveId: string;
      selectedOptionId: string;
      correct: boolean;
      variantId: string;
      contentVersion?: string;
    }) => {
      const nowIso = new Date().toISOString();
      commit((prev) => {
        const existing = prev.quizzes[quizId];
        // GPT-1 / B-1: First attempt is locked; retries on already-revealed variants NEVER overwrite or award evidence
        if (existing) {
          const alreadyAttemptedVariant =
            existing.firstAttempt?.variantId === variantId ||
            Boolean(existing.variants?.[variantId]);
          if (alreadyAttemptedVariant) {
            return prev;
          }
        }

        const attemptSnapshot: QuizAttemptSnapshot = {
          selectedOptionId,
          correct,
          timestamp: nowIso,
          variantId,
        };

        const firstAttempt = existing?.firstAttempt ?? attemptSnapshot;
        const nextQuiz = {
          quizId,
          objectiveId,
          firstAttempt,
          variants: {
            ...(existing?.variants ?? { [firstAttempt.variantId]: firstAttempt }),
            [variantId]: attemptSnapshot,
          },
          activeVariantId: variantId,
          selectedOptionId: firstAttempt.selectedOptionId,
          correct: firstAttempt.correct,
          timestamp: firstAttempt.timestamp,
        };

        const evidenceRecord: EvidenceRecord = {
          id: makeRecordId('ev'),
          objectiveIds: [objectiveId],
          itemId: quizId,
          variantId,
          contentVersion,
          testVersion: contentVersion,
          timestamp: nowIso,
          mode: 'practice',
          evidenceType: 'recognition',
          source: 'deterministic',
          outcome: correct ? 'pass' : 'fail',
          assisted: false,
          assistanceEvents: [],
        };

        return {
          ...prev,
          quizzes: {
            ...prev.quizzes,
            [quizId]: nextQuiz,
          },
          objectives: {
            ...prev.objectives,
            [objectiveId]: recordObjectivePractice(prev.objectives[objectiveId], {
              objectiveId,
              passed: correct,
              mode: 'practice',
              evidenceType: 'recognition',
              source: 'deterministic',
              nowIso,
            }),
          },
          evidenceRecords: [...prev.evidenceRecords, evidenceRecord],
        };
      });
    },
    [commit],
  );

  const submitQuizAnswer = useCallback(
    ({
      quizId,
      objectiveId,
      selectedOptionId,
      correct,
    }: {
      quizId: string;
      objectiveId: string;
      selectedOptionId: string;
      correct: boolean;
    }) => {
      submitQuizVariantAnswer({
        quizId,
        objectiveId,
        selectedOptionId,
        correct,
        variantId: 'v1',
      });
    },
    [submitQuizVariantAnswer],
  );

  const completeDiagnostic = useCallback(
    (record: DiagnosticRecord) => {
      commit((prev) => {
        const diagRecord: EvidenceRecord = {
          id: makeRecordId('ev'),
          objectiveIds: [],
          itemId: record.diagnosticId,
          variantId: 'v1',
          contentVersion: '0.1.0',
          testVersion: '0.1.0',
          timestamp: record.completedAt,
          mode: 'diagnostic',
          evidenceType: 'understanding',
          source: 'deterministic',
          outcome: record.recommendation === 'strong' ? 'pass' : 'fail',
          assisted: false,
          assistanceEvents: [],
          testSummary: {
            passedCount: record.questionScore,
            totalCount: record.questionTotal,
            status: record.debugLabPassed ? 'ok' : 'partial',
          },
        };

        return {
          ...prev,
          diagnostic: record,
          evidenceRecords: [...prev.evidenceRecords, diagRecord],
        };
      });
    },
    [commit],
  );

  const submitReviewResult = useCallback(
    ({
      recallId,
      objectiveId,
      correct,
    }: {
      recallId: string;
      objectiveId: string;
      correct: boolean;
    }) => {
      const nowIso = new Date().toISOString();
      commit((prev) => {
        const { updated, nextIntervalDays, earlyPractice } = recordReviewOutcome(
          prev.objectives[objectiveId],
          { objectiveId, correct, source: 'self_reported', nowIso },
        );

        const evidenceRecord: EvidenceRecord = {
          id: makeRecordId('ev'),
          objectiveIds: [objectiveId],
          itemId: recallId,
          variantId: 'v1',
          contentVersion: '0.1.0',
          testVersion: '0.1.0',
          timestamp: nowIso,
          mode: 'review',
          evidenceType: 'retention',
          source: 'self_reported',
          outcome: correct ? 'pass' : 'fail',
          assisted: false,
          assistanceEvents: [],
          earlyPractice,
        };

        return {
          ...prev,
          objectives: {
            ...prev.objectives,
            [objectiveId]: updated,
          },
          evidenceRecords: [...prev.evidenceRecords, evidenceRecord],
          reviewHistory: [
            ...prev.reviewHistory.slice(-49),
            {
              recallId,
              objectiveId,
              correct,
              timestamp: nowIso,
              nextIntervalDays,
              earlyPractice,
              source: 'self_reported',
            },
          ],
        };
      });
    },
    [commit],
  );

  const getObjectiveDimensions = useCallback(
    (objectiveId: string): DerivedObjectiveCompetency => {
      const objMeta = getObjectiveById(objectiveId);
      return deriveObjectiveCompetency(
        objectiveId,
        state.evidenceRecords,
        objMeta?.objective.evidenceRequirements,
        state.objectives[objectiveId],
      );
    },
    [state.evidenceRecords, state.objectives],
  );

  const saveLessonNote = useCallback(
    (lessonId: string, note: string) => {
      commit((prev) => ({
        ...prev,
        notes: {
          ...prev.notes,
          [lessonId]: note,
        },
      }));
    },
    [commit],
  );

  const importProgressState = useCallback(
    async (next: AxiomProgressState) => {
      flushPendingSaves();
      const stamped = { ...next, updatedAt: new Date().toISOString() };
      const res = await saveProgress(stamped);
      handlePersistResult(res);
      latestStateRef.current = stamped;
      setState(stamped);
    },
    [flushPendingSaves, handlePersistResult],
  );

  const resetProgressState = useCallback(async () => {
    flushPendingSaves();
    await clearAllStoredProgress();
    const fresh = createInitialProgressState();
    const res = await saveProgress(fresh);
    handlePersistResult(res);
    setQuarantinedRaw(null);
    latestStateRef.current = fresh;
    setState(fresh);
  }, [flushPendingSaves, handlePersistResult]);

  const recallItems = useMemo(() => getAllRecallItems(), []);
  const dueReviewCount = useMemo(
    () => getReviewQueue(state, recallItems).dueNow.length,
    [state, recallItems],
  );

  const nextAction = useMemo<NextActionRecommendation>(
    () => computeNextAction(state),
    [state],
  );

  const value = useMemo<ProgressContextValue>(
    () => ({
      state,
      hydrated,
      dueReviewCount,
      nextAction,
      quarantinedRaw,
      lastStorageError,
      clearQuarantinedProgress,
      setTheme,
      toggleTheme,
      setReducedMotion,
      saveLabCode,
      flushPendingSaves,
      recordHintUsed,
      recordSolutionRevealed,
      recordAssistanceEvent,
      recordRuntimeEvent,
      switchLabVariant,
      recordLabGrade,
      submitPrediction,
      recordUnderstandingRubricExposure,
      submitUnderstandingCheck,
      submitQuizAnswer,
      submitQuizVariantAnswer,
      completeDiagnostic,
      submitReviewResult,
      getObjectiveDimensions,
      saveLessonNote,
      importProgressState,
      resetProgressState,
    }),
    [
      state,
      hydrated,
      dueReviewCount,
      nextAction,
      quarantinedRaw,
      lastStorageError,
      clearQuarantinedProgress,
      setTheme,
      toggleTheme,
      setReducedMotion,
      saveLabCode,
      flushPendingSaves,
      recordHintUsed,
      recordSolutionRevealed,
      recordAssistanceEvent,
      recordRuntimeEvent,
      switchLabVariant,
      recordLabGrade,
      submitPrediction,
      recordUnderstandingRubricExposure,
      submitUnderstandingCheck,
      submitQuizAnswer,
      submitQuizVariantAnswer,
      completeDiagnostic,
      submitReviewResult,
      getObjectiveDimensions,
      saveLessonNote,
      importProgressState,
      resetProgressState,
    ],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressContextValue {
  const ctx = useContext(ProgressContext);
  if (!ctx) {
    throw new Error('useProgress must be used inside ProgressProvider');
  }
  return ctx;
}
