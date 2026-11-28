import { useId } from 'react';

export type ReferenceArrowState = 'changed' | 'unchanged' | 'removed';

export interface ReferenceArrowDefsProps {
  idPrefix: string;
}

/**
 * Reusable SVG `<defs>` markers for ReferenceArrowSvg connectors.
 * Place once inside the parent `<svg>` element.
 */
export function ReferenceArrowDefs({ idPrefix }: ReferenceArrowDefsProps) {
  return (
    <defs>
      <marker
        id={`${idPrefix}-arrow-unchanged`}
        viewBox="0 0 10 10"
        refX="8.5"
        refY="5"
        markerWidth="6"
        markerHeight="6"
        orient="auto-start-reverse"
      >
        <path d="M 0 1.2 L 9.5 5 L 0 8.8 z" fill="var(--border-strong)" />
      </marker>

      <marker
        id={`${idPrefix}-arrow-changed`}
        viewBox="0 0 10 10"
        refX="8.5"
        refY="5"
        markerWidth="7"
        markerHeight="7"
        orient="auto-start-reverse"
      >
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent-primary)" />
      </marker>

      <marker
        id={`${idPrefix}-arrow-removed`}
        viewBox="0 0 10 10"
        refX="8.5"
        refY="5"
        markerWidth="5.5"
        markerHeight="5.5"
        orient="auto-start-reverse"
      >
        <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--text-muted)" />
      </marker>
    </defs>
  );
}

export interface ReferenceArrowSvgProps {
  idPrefix: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  state: ReferenceArrowState;
  reducedMotion?: boolean;
  label?: string;
}

/**
 * Smooth cubic-Bezier SVG reference connector from a namespace label to a value object.
 * Distinguishes changed/rebound arrows (terracotta, thick, solid), unchanged arrows
 * (muted hairline), and removed references (faint dashed).
 */
export function ReferenceArrowSvg({
  idPrefix,
  x1,
  y1,
  x2,
  y2,
  state,
  reducedMotion = false,
  label,
}: ReferenceArrowSvgProps) {
  const animId = useId().replace(/:/g, '');
  const dx = Math.max(48, Math.abs(x2 - x1) * 0.45);
  const pathD = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

  const stroke =
    state === 'changed'
      ? 'var(--accent-primary)'
      : state === 'removed'
        ? 'var(--text-muted)'
        : 'var(--border-strong)';

  const strokeWidth = state === 'changed' ? 2.6 : state === 'removed' ? 1.4 : 1.5;
  const strokeDasharray = state === 'removed' ? '5 4' : undefined;
  const opacity = state === 'removed' ? 0.52 : state === 'unchanged' ? 0.85 : 1;
  const markerEnd = `url(#${idPrefix}-arrow-${state})`;

  const shouldAnimate = state === 'changed' && !reducedMotion;

  return (
    <g opacity={opacity}>
      {shouldAnimate && (
        <style>{`
          @keyframes axiomArrowDraw_${animId} {
            from { stroke-dashoffset: 220; }
            to { stroke-dashoffset: 0; }
          }
        `}</style>
      )}
      <path
        data-arrow-state={state}
        d={pathD}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={shouldAnimate ? '320' : strokeDasharray}
        strokeLinecap="round"
        markerEnd={markerEnd}
        style={
          shouldAnimate
            ? {
                animation: `axiomArrowDraw_${animId} 320ms cubic-bezier(0.22, 1, 0.36, 1) forwards`,
                transition: 'd 240ms ease, stroke 180ms ease',
              }
            : {
                transition: reducedMotion ? 'none' : 'd 220ms ease, stroke 180ms ease, opacity 180ms ease',
              }
        }
      >
        {label && <title>{label}</title>}
      </path>
    </g>
  );
}
