import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  CURRICULUM_CATALOG,
  M01_L01,
  getAllPublishedObjectives,
  getAllRecallItems,
} from '@curriculum/index';
import {
  clearAllStoredProgress,
  loadProgress,
  loadProgressSync,
  saveProgress,
} from './storage';
import { createInitialProgressState } from './schema';
import type {
  AxiomProgressState,
  DiagnosticRecord,
  LabProgress,
  ThemeMode,
} from './types';
import {
  getEffectiveObjectiveStatus,
  getReviewQueue,
  recordObjectivePractice,
  recordReviewOutcome,
} from '../review/scheduler';
import type { PythonGradeResult } from '../python/types';

export interface NextActionRecommendation {
  title: string;
  description: string;
  ctaLabel: string;
  to: string;
  badge: string;
}

interface ProgressContextValue {
  state: AxiomProgressState;
  hydrated: boolean;
  dueReviewCount: number;
  nextAction: NextActionRecommendation;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setReducedMotion: (enabled: boolean) => void;
  saveLabCode: (labId: string, code: string) => void;
  recordHintUsed: (labId: string, starterCode: string, totalHintsRevealed: number) => void;
  recordSolutionRevealed: (labId: string, starterCode: string) => void;
  recordLabGrade: (params: {
    labId: string;
    code: string;
    objectiveIds: string[];
    result: PythonGradeResult;
  }) => void;
  submitPrediction: (params: {
    challengeId: string;
    selectedOptionId: string;
    reasoningNote: string;
    correct: boolean;
  }) => void;
  submitQuizAnswer: (params: {
    quizId: string;
    objectiveId: string;
    selectedOptionId: string;
    correct: boolean;
  }) => void;
  completeDiagnostic: (record: DiagnosticRecord) => void;
  submitReviewResult: (params: {
    recallId: string;
    objectiveId: string;
    correct: boolean;
  }) => void;
  saveLessonNote: (lessonId: string, note: string) => void;
  importProgressState: (next: AxiomProgressState) => Promise<void>;
  resetProgressState: () => Promise<void>;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

function applyDocumentPreferences(state: AxiomProgressState): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', state.preferences.theme);
  document.documentElement.setAttribute(
    'data-reduced-motion',
    state.preferences.reducedMotion ? 'true' : 'false',
  );
}

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AxiomProgressState>(() => loadProgressSync());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;
    loadProgress().then((loaded) => {
      if (!active) return;
      setState(loaded);
      applyDocumentPreferences(loaded);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    applyDocumentPreferences(state);
  }, [state]);

  const commit = useCallback(
    (updater: (prev: AxiomProgressState) => AxiomProgressState) => {
      setState((prev) => {
        const next = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        void saveProgress(next);
        return next;
      });
    },
    [],
  );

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

  const ensureLabRecord = (
    prevLabs: Record<string, LabProgress>,
    labId: string,
    fallbackCode = '',
  ): LabProgress => {
    return (
      prevLabs[labId] ?? {
        labId,
        latestCode: fallbackCode,
        hintsRevealed: 0,
        solutionRevealed: false,
        passedIndependently: false,
        passedAssisted: false,
        lastPassedCount: 0,
        lastTotalCount: 0,
        lastRunAt: null,
        attempts: [],
      }
    );
  };

  const saveLabCode = useCallback(
    (labId: string, code: string) => {
      commit((prev) => {
        const current = ensureLabRecord(prev.labs, labId, code);
        if (current.latestCode === code) return prev;
        return {
          ...prev,
          labs: {
            ...prev.labs,
            [labId]: { ...current, latestCode: code },
          },
        };
      });
    },
    [commit],
  );

  const recordHintUsed = useCallback(
    (labId: string, starterCode: string, totalHintsRevealed: number) => {
      commit((prev) => {
        const current = ensureLabRecord(prev.labs, labId, starterCode);
        return {
          ...prev,
          labs: {
            ...prev.labs,
            [labId]: {
              ...current,
              hintsRevealed: Math.max(current.hintsRevealed, totalHintsRevealed),
            },
          },
        };
      });
    },
    [commit],
  );

  const recordSolutionRevealed = useCallback(
    (labId: string, starterCode: string) => {
      commit((prev) => {
        const current = ensureLabRecord(prev.labs, labId, starterCode);
        return {
          ...prev,
          labs: {
            ...prev.labs,
            [labId]: {
              ...current,
              solutionRevealed: true,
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
    }: {
      labId: string;
      code: string;
      objectiveIds: string[];
      result: PythonGradeResult;
    }) => {
      const nowIso = new Date().toISOString();
      commit((prev) => {
        const currentLab = ensureLabRecord(prev.labs, labId, code);
        const independent =
          result.allPassed &&
          currentLab.hintsRevealed === 0 &&
          !currentLab.solutionRevealed;

        const nextLab: LabProgress = {
          ...currentLab,
          latestCode: code,
          passedIndependently: currentLab.passedIndependently || independent,
          passedAssisted:
            currentLab.passedAssisted || (result.allPassed && !independent),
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
            },
          ],
        };

        const nextObjectives = { ...prev.objectives };
        for (const objId of objectiveIds) {
          nextObjectives[objId] = recordObjectivePractice(nextObjectives[objId], {
            objectiveId: objId,
            passed: result.allPassed,
            hintsUsed: currentLab.hintsRevealed,
            solutionRevealed: currentLab.solutionRevealed,
            nowIso,
          });
        }

        return {
          ...prev,
          labs: {
            ...prev.labs,
            [labId]: nextLab,
          },
          objectives: nextObjectives,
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
    }: {
      challengeId: string;
      selectedOptionId: string;
      reasoningNote: string;
      correct: boolean;
    }) => {
      const nowIso = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        predictions: {
          ...prev.predictions,
          [challengeId]: {
            challengeId,
            selectedOptionId,
            reasoningNote,
            correct,
            revealed: true,
            timestamp: nowIso,
          },
        },
      }));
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
      const nowIso = new Date().toISOString();
      commit((prev) => ({
        ...prev,
        quizzes: {
          ...prev.quizzes,
          [quizId]: {
            quizId,
            objectiveId,
            selectedOptionId,
            correct,
            timestamp: nowIso,
          },
        },
        objectives: {
          ...prev.objectives,
          [objectiveId]: recordObjectivePractice(prev.objectives[objectiveId], {
            objectiveId,
            passed: correct,
            nowIso,
          }),
        },
      }));
    },
    [commit],
  );

  const completeDiagnostic = useCallback(
    (record: DiagnosticRecord) => {
      commit((prev) => ({
        ...prev,
        diagnostic: record,
      }));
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
        const { updated, nextIntervalDays } = recordReviewOutcome(
          prev.objectives[objectiveId],
          { objectiveId, correct, nowIso },
        );
        return {
          ...prev,
          objectives: {
            ...prev.objectives,
            [objectiveId]: updated,
          },
          reviewHistory: [
            ...prev.reviewHistory.slice(-49),
            {
              recallId,
              objectiveId,
              correct,
              timestamp: nowIso,
              nextIntervalDays,
            },
          ],
        };
      });
    },
    [commit],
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

  const importProgressState = useCallback(async (next: AxiomProgressState) => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    await saveProgress(stamped);
    setState(stamped);
  }, []);

  const resetProgressState = useCallback(async () => {
    await clearAllStoredProgress();
    const fresh = createInitialProgressState();
    await saveProgress(fresh);
    setState(fresh);
  }, []);

  const recallItems = useMemo(() => getAllRecallItems(), []);
  const dueReviewCount = useMemo(
    () => getReviewQueue(state, recallItems).dueNow.length,
    [state, recallItems],
  );

  const nextAction = useMemo<NextActionRecommendation>(() => {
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

    if (!state.diagnostic) {
      return {
        title: 'Run M01 Baseline Diagnostic',
        description:
          'Start with 3 quick execution-trace checks and 1 real Python debugging fix so AXIOM can calibrate your starting baseline.',
        ctaLabel: 'Start M01 Diagnostic',
        to: '/learn/M01/diagnostic',
        badge: 'Recommended First Step',
      };
    }

    const lab1 = state.labs['M01-L01-lab1'];
    const lab2 = state.labs['M01-L01-lab2'];
    const allObjectives = getAllPublishedObjectives();
    const demonstratedCount = allObjectives.filter(
      ({ objective }) =>
        getEffectiveObjectiveStatus(state.objectives[objective.id]) === 'demonstrated',
    ).length;

    if (!lab1?.passedIndependently && !lab1?.passedAssisted) {
      return {
        title: M01_L01.title,
        description:
          'Work through the variable memory visualizer, execution trace stepper, and Lab 1 synthetic score record parser.',
        ctaLabel: 'Continue Lesson 01',
        to: '/learn/M01/M01-L01',
        badge: 'Core Lesson 01',
      };
    }

    if (!lab2?.passedIndependently && !lab2?.passedAssisted) {
      return {
        title: 'Complete Transfer Lab 2: Parcel Weight Normalizer',
        description:
          'Apply safe type conversion and equality checks to a non-clinical operational scenario.',
        ctaLabel: 'Open Lab 2 Studio',
        to: '/lab/M01-L01-lab2',
        badge: 'Transfer Task',
      };
    }

    if (demonstratedCount < allObjectives.length) {
      return {
        title: 'Solidify Remaining M01 Objectives',
        description: `${demonstratedCount}/${allObjectives.length} Lesson 01 objectives demonstrated independently. Review quiz explanations or re-solve assisted labs without hints.`,
        ctaLabel: 'Return to Lesson 01',
        to: '/learn/M01/M01-L01',
        badge: 'Mastery Check',
      };
    }

    const m01 = CURRICULUM_CATALOG.modules[0];
    return {
      title: `Practice ${m01.code} Exam Demo & Export Brief`,
      description:
        'You have completed all published Sprint 0 objectives. Try the simulated oral exam demo or export a ChatGPT interview brief.',
      ctaLabel: 'Open M01 Exam Demo',
      to: '/exam/M01',
      badge: 'Sprint 0 Complete',
    };
  }, [state, dueReviewCount]);

  const value = useMemo<ProgressContextValue>(
    () => ({
      state,
      hydrated,
      dueReviewCount,
      nextAction,
      setTheme,
      toggleTheme,
      setReducedMotion,
      saveLabCode,
      recordHintUsed,
      recordSolutionRevealed,
      recordLabGrade,
      submitPrediction,
      submitQuizAnswer,
      completeDiagnostic,
      submitReviewResult,
      saveLessonNote,
      importProgressState,
      resetProgressState,
    }),
    [
      state,
      hydrated,
      dueReviewCount,
      nextAction,
      setTheme,
      toggleTheme,
      setReducedMotion,
      saveLabCode,
      recordHintUsed,
      recordSolutionRevealed,
      recordLabGrade,
      submitPrediction,
      submitQuizAnswer,
      completeDiagnostic,
      submitReviewResult,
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
