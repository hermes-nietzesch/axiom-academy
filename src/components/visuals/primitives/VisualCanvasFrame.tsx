import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Table2,
} from 'lucide-react';

/**
 * Observes both the OS prefers-reduced-motion media query and AXIOM's
 * html[data-reduced-motion="true"] preference attribute.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const attrReduced = document.documentElement.getAttribute('data-reduced-motion') === 'true';
    const mediaReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return attrReduced || mediaReduced;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const update = () => {
      const attrReduced = document.documentElement.getAttribute('data-reduced-motion') === 'true';
      const mediaReduced = mq ? mq.matches : false;
      setReduced(attrReduced || mediaReduced);
    };

    update();
    mq?.addEventListener('change', update);

    const observer =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(update)
        : null;
    observer?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-reduced-motion'],
    });

    return () => {
      mq?.removeEventListener('change', update);
      observer?.disconnect();
    };
  }, []);

  return reduced;
}

export interface VisualCanvasFrameProps {
  title: string;
  subtitle?: string;
  simulationLabel?: string;
  testId?: string;
  stepIndex?: number;
  totalSteps?: number;
  stepCounterTestId?: string;
  isPlaying?: boolean;
  canBack?: boolean;
  canNext?: boolean;
  nextLabel?: string;
  nextDisabledTitle?: string;
  onBack?: () => void;
  onTogglePlay?: () => void;
  onNext?: () => void;
  onReplay?: () => void;
  onReset?: () => void;
  onSelectStep?: (idx: number) => void;
  resetAriaLabel?: string;
  headerRight?: React.ReactNode;
  toolbarExtra?: React.ReactNode;
  accessibleTable?: React.ReactNode;
  accessibleTableSummary?: string;
  accessibleTableDefaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Calm minimalist editorial canvas frame shared by interactive visualizers.
 * Provides an honest simulation-vs-Python badge, transport controls,
 * step progress dots, reduced-motion awareness, and an accessible state table slot.
 */
export function VisualCanvasFrame({
  title,
  subtitle,
  simulationLabel = 'Deterministic Simulation (matches Python 3.13)',
  testId,
  stepIndex,
  totalSteps,
  stepCounterTestId,
  isPlaying = false,
  canBack = true,
  canNext = true,
  nextLabel = 'Next',
  nextDisabledTitle,
  onBack,
  onTogglePlay,
  onNext,
  onReplay,
  onReset,
  onSelectStep,
  resetAriaLabel = 'Reset simulation',
  headerRight,
  toolbarExtra,
  accessibleTable,
  accessibleTableSummary = 'Accessible State Table (Screen-Reader & Keyboard Equivalent)',
  accessibleTableDefaultOpen = true,
  children,
}: VisualCanvasFrameProps) {
  const hasTransport = Boolean(onBack || onTogglePlay || onNext || onReplay || onReset);
  const showStepCounter =
    typeof stepIndex === 'number' && typeof totalSteps === 'number' && totalSteps > 0;

  return (
    <div className="visual-frame" data-testid={testId}>
      {/* Editorial Canvas Header */}
      <div
        className="visual-toolbar"
        style={{
          borderBottom: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-recessed)',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 'var(--space-3)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 'var(--space-3)',
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 'var(--space-2)',
                marginBottom: '0.25rem',
              }}
            >
              <span className="badge badge-accent">{simulationLabel}</span>
              {showStepCounter && (
                <span className="badge tabular" data-testid={stepCounterTestId}>
                  Step {stepIndex + 1} / {totalSteps}
                </span>
              )}
            </div>
            <h3
              style={{
                margin: 0,
                fontFamily: 'var(--font-serif, Georgia, serif)',
                fontSize: '1.12rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
                letterSpacing: '-0.01em',
              }}
            >
              {title}
            </h3>
            {subtitle && (
              <p
                style={{
                  margin: '0.2rem 0 0',
                  fontSize: '0.84rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.45,
                }}
              >
                {subtitle}
              </p>
            )}
          </div>

          {headerRight && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
              {headerRight}
            </div>
          )}
        </div>

        {(toolbarExtra || hasTransport || showStepCounter) && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 'var(--space-2)',
              paddingTop: 'var(--space-2)',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
              {toolbarExtra}
            </div>

            {hasTransport && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 'var(--space-1)',
                }}
                role="group"
                aria-label="Simulation transport controls"
              >
                {onBack && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onBack}
                    disabled={!canBack}
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                    <span>Back</span>
                  </button>
                )}

                {onTogglePlay && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onTogglePlay}
                    aria-pressed={isPlaying}
                    aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                  >
                    {isPlaying ? (
                      <Pause size={13} aria-hidden="true" />
                    ) : (
                      <Play size={13} aria-hidden="true" />
                    )}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                )}

                {onNext && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={onNext}
                    disabled={!canNext}
                    title={!canNext ? nextDisabledTitle : undefined}
                  >
                    <span>{nextLabel}</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                )}

                {onReplay && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onReplay}
                    aria-label="Replay simulation from step 1"
                  >
                    <RotateCw size={13} aria-hidden="true" />
                    <span>Replay</span>
                  </button>
                )}

                {onReset && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onReset}
                    aria-label={resetAriaLabel}
                  >
                    <RotateCcw size={13} aria-hidden="true" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Step Progress Dots */}
        {showStepCounter && totalSteps > 1 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.15rem',
              flexWrap: 'wrap',
            }}
            aria-label="Step progress"
          >
            {Array.from({ length: totalSteps }, (_, idx) => {
              const isCurrent = idx === stepIndex;
              const isDone = idx < stepIndex;
              const dotStyle: React.CSSProperties = {
                display: 'inline-block',
                width: isCurrent ? '22px' : '9px',
                height: '9px',
                borderRadius: '999px',
                border: `1px solid ${
                  isCurrent || isDone ? 'var(--accent-primary)' : 'var(--border-strong)'
                }`,
                backgroundColor: isCurrent
                  ? 'var(--accent-primary)'
                  : isDone
                    ? 'var(--accent-soft)'
                    : 'transparent',
                transition: 'width 180ms ease, background-color 180ms ease',
              };

              if (onSelectStep) {
                return (
                  <button
                    key={idx}
                    type="button"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: '24px',
                      minHeight: '24px',
                      padding: 0,
                      border: 'none',
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                    aria-label={`Jump to step ${idx + 1} of ${totalSteps}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => onSelectStep(idx)}
                  >
                    <span style={dotStyle} aria-hidden="true" />
                  </button>
                );
              }

              return (
                <span
                  key={idx}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: '14px',
                    minHeight: '24px',
                  }}
                  aria-hidden="true"
                >
                  <span style={dotStyle} />
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Visual Stage */}
      <div className="visual-body">
        {children}

        {accessibleTable && (
          <details className="panel-recessed" open={accessibleTableDefaultOpen}>
            <summary
              style={{
                cursor: 'pointer',
                fontWeight: 600,
                fontSize: '0.84rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                color: 'var(--text-primary)',
              }}
            >
              <Table2 size={14} aria-hidden="true" />
              <span>{accessibleTableSummary}</span>
            </summary>
            <div style={{ marginTop: 'var(--space-3)' }}>{accessibleTable}</div>
          </details>
        )}
      </div>
    </div>
  );
}
