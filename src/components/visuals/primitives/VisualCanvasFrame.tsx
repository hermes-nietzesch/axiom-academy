import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Table2,
} from 'lucide-react';
import { InlineCodeText } from '@/components/common/InlineCodeText';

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
  expandable?: boolean;
  children: React.ReactNode;
}

/**
 * Calm minimalist editorial canvas frame shared by interactive visualizers.
 * Provides an honest simulation-vs-Python badge, reusable Expanded Illustration Mode,
 * transport controls, step progress dots, reduced-motion awareness, and an accessible state table slot.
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
  accessibleTableDefaultOpen = false,
  expandable = true,
  children,
}: VisualCanvasFrameProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const expandBtnRef = useRef<HTMLButtonElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const wasExpandedRef = useRef(false);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    if (isExpanded) {
      wasExpandedRef.current = true;
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const raf = window.requestAnimationFrame(() => {
        closeBtnRef.current?.focus();
      });

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsExpanded(false);
          return;
        }
        if (e.key === 'Tab' && dialogRef.current) {
          const focusables = Array.from(
            dialogRef.current.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((el) => el.offsetParent !== null || el === document.activeElement);
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.cancelAnimationFrame(raf);
        window.removeEventListener('keydown', handleKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }

    if (wasExpandedRef.current) {
      wasExpandedRef.current = false;
      window.requestAnimationFrame(() => {
        expandBtnRef.current?.focus();
      });
    }
    return undefined;
  }, [isExpanded]);

  const hasTransport = Boolean(onBack || onTogglePlay || onNext || onReplay || onReset);
  const showStepCounter =
    typeof stepIndex === 'number' && typeof totalSteps === 'number' && totalSteps > 0;

  return (
    <div
      ref={dialogRef}
      className={isExpanded ? 'visual-frame visual-frame-expanded' : 'visual-frame'}
      data-testid={testId}
      data-expanded={isExpanded ? 'true' : 'false'}
      role={isExpanded ? 'dialog' : undefined}
      aria-modal={isExpanded ? true : undefined}
      aria-label={isExpanded ? `${title} — Expanded Illustration View` : undefined}
    >
      {/* Editorial Canvas Header */}
      <div
        className="visual-toolbar"
        style={{
          borderBottom: '1px solid var(--border-subtle)',
          backgroundColor: 'var(--bg-recessed)',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: 'var(--space-2)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ minWidth: 0, flex: '1 1 260px' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 'var(--space-2)',
                marginBottom: '0.2rem',
              }}
            >
              <span className="badge badge-accent">{simulationLabel}</span>
              {showStepCounter && (
                <span className="badge tabular" data-testid={stepCounterTestId}>
                  Step {stepIndex + 1} / {totalSteps}
                </span>
              )}
              {isExpanded && (
                <span className="badge badge-indigo">Expanded Canvas</span>
              )}
            </div>
            <h3
              style={{
                margin: 0,
                fontFamily: 'var(--font-serif, Georgia, serif)',
                fontSize: isExpanded ? '1.3rem' : '1.14rem',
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
                  margin: '0.15rem 0 0',
                  fontSize: '0.84rem',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.45,
                }}
              >
                <InlineCodeText text={subtitle} />
              </p>
            )}
          </div>

          {(headerRight || expandable) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
              {headerRight}
              {expandable && (
                isExpanded ? (
                  <button
                    ref={closeBtnRef}
                    type="button"
                    className="btn btn-sm btn-primary"
                    data-testid="visual-close-expanded-btn"
                    onClick={() => setIsExpanded(false)}
                  >
                    <Minimize2 size={14} aria-hidden="true" />
                    <span>
                      Close{' '}
                      <span className="sr-only">expanded illustration view</span>
                    </span>
                    <span className="visual-esc-hint mono" aria-hidden="true">
                      Esc
                    </span>
                  </button>
                ) : (
                  <button
                    ref={expandBtnRef}
                    type="button"
                    className="btn btn-sm"
                    data-testid="visual-expand-btn"
                    aria-expanded={false}
                    onClick={() => setIsExpanded(true)}
                  >
                    <Maximize2 size={14} aria-hidden="true" />
                    <span>
                      Expand{' '}
                      <span className="sr-only">illustration view</span>
                    </span>
                  </button>
                )
              )}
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
