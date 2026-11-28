export type PyValueTypeName = 'int' | 'float' | 'str' | 'bool' | 'NoneType';

export interface TypeVisualSpec {
  typeName: PyValueTypeName;
  glyph: string;
  shapeLabel: string;
  borderRadius: string;
  svgRx: number;
  borderStyle: 'solid' | 'dashed';
  strokeDasharray?: string;
  fgColor: string;
  bgColor: string;
  borderColor: string;
}

const TYPE_SPECS: Record<PyValueTypeName, TypeVisualSpec> = {
  int: {
    typeName: 'int',
    glyph: '#',
    shapeLabel: 'sharp-cornered integer card',
    borderRadius: '4px',
    svgRx: 3,
    borderStyle: 'solid',
    fgColor: 'var(--accent-sage, var(--pass))',
    bgColor: 'var(--accent-sage-soft, var(--pass-soft))',
    borderColor: 'var(--accent-sage-border, var(--pass-border))',
  },
  float: {
    typeName: 'float',
    glyph: '≈',
    shapeLabel: 'beveled floating-point card',
    borderRadius: '11px',
    svgRx: 11,
    borderStyle: 'solid',
    fgColor: 'var(--accent-indigo, #46487D)',
    bgColor: 'var(--accent-indigo-soft, rgba(70, 72, 125, 0.12))',
    borderColor: 'var(--accent-indigo-border, rgba(70, 72, 125, 0.36))',
  },
  str: {
    typeName: 'str',
    glyph: '""',
    shapeLabel: 'quoted text card',
    borderRadius: '6px',
    svgRx: 6,
    borderStyle: 'solid',
    fgColor: 'var(--accent-primary)',
    bgColor: 'var(--accent-soft)',
    borderColor: 'var(--accent-border)',
  },
  bool: {
    typeName: 'bool',
    glyph: '◈',
    shapeLabel: 'capsule boolean pill',
    borderRadius: '999px',
    svgRx: 18,
    borderStyle: 'solid',
    fgColor: 'var(--amber)',
    bgColor: 'var(--amber-soft)',
    borderColor: 'var(--amber-border)',
  },
  NoneType: {
    typeName: 'NoneType',
    glyph: '∅',
    shapeLabel: 'dashed null-absence card',
    borderRadius: '6px',
    svgRx: 6,
    borderStyle: 'dashed',
    strokeDasharray: '5 3',
    fgColor: 'var(--text-muted)',
    bgColor: 'var(--bg-recessed)',
    borderColor: 'var(--border-strong)',
  },
};

export function getTypeVisualSpec(typeName: string): TypeVisualSpec {
  if (typeName === 'int') return TYPE_SPECS.int;
  if (typeName === 'float') return TYPE_SPECS.float;
  if (typeName === 'str') return TYPE_SPECS.str;
  if (typeName === 'bool') return TYPE_SPECS.bool;
  return TYPE_SPECS.NoneType;
}

export interface TypedValueTokenProps {
  valueRepr: string;
  typeName: PyValueTypeName | string;
  size?: 'sm' | 'md' | 'lg';
  highlight?: boolean;
  unreferenced?: boolean;
  label?: string;
  badgeText?: string;
  ariaLabel?: string;
}

/**
 * Cohesive Python value object badge/card that encodes type identity via
 * geometry (corner radius + border style), small glyph, explicit type tag,
 * AND editorial color — never relying on color alone.
 */
export function TypedValueToken({
  valueRepr,
  typeName,
  size = 'md',
  highlight = false,
  unreferenced = false,
  label,
  badgeText,
  ariaLabel,
}: TypedValueTokenProps) {
  const spec = getTypeVisualSpec(typeName);
  const padding =
    size === 'sm' ? '0.25rem 0.55rem' : size === 'lg' ? '0.65rem 0.9rem' : '0.4rem 0.7rem';
  const valueFontSize = size === 'sm' ? '0.82rem' : size === 'lg' ? '1.05rem' : '0.9rem';

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? `${label ? `${label}: ` : ''}${valueRepr} of type ${typeName}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: size === 'sm' ? '0.35rem' : '0.5rem',
        padding,
        borderRadius: spec.borderRadius,
        border: `${highlight ? '2px' : '1.5px'} ${spec.borderStyle} ${
          highlight ? 'var(--accent-primary)' : spec.borderColor
        }`,
        backgroundColor: spec.bgColor,
        opacity: unreferenced ? 0.62 : 1,
        boxShadow: highlight ? '0 0 0 2px var(--accent-soft)' : 'none',
        maxWidth: '100%',
      }}
    >
      {label && (
        <span
          className="mono"
          style={{
            fontSize: '0.76rem',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            paddingRight: '0.2rem',
            borderRight: '1px solid var(--border-subtle)',
          }}
        >
          {label}
        </span>
      )}

      {/* Geometry + glyph indicator */}
      <span
        aria-hidden="true"
        className="mono"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: size === 'sm' ? '18px' : '22px',
          height: size === 'sm' ? '18px' : '22px',
          padding: '0 0.2rem',
          borderRadius: spec.borderRadius,
          border: `1px ${spec.borderStyle} ${spec.borderColor}`,
          backgroundColor: 'var(--bg-surface)',
          color: spec.fgColor,
          fontSize: size === 'sm' ? '0.68rem' : '0.74rem',
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        {spec.glyph}
      </span>

      {/* Value representation */}
      <code
        style={{
          background: 'none',
          border: 'none',
          padding: 0,
          fontSize: valueFontSize,
          fontWeight: 600,
          color: 'var(--text-primary)',
          wordBreak: 'break-word',
        }}
      >
        {valueRepr}
      </code>

      {/* Explicit type tag */}
      <span
        className="mono"
        style={{
          fontSize: size === 'sm' ? '0.68rem' : '0.72rem',
          fontWeight: 600,
          color: spec.fgColor,
          backgroundColor: 'var(--bg-surface)',
          border: `1px solid ${spec.borderColor}`,
          borderRadius: spec.borderRadius,
          padding: '0.08rem 0.38rem',
          lineHeight: 1.35,
        }}
      >
        {typeName}
      </span>

      {badgeText && (
        <span
          className="mono"
          style={{
            fontSize: '0.68rem',
            fontWeight: 600,
            color: unreferenced ? 'var(--amber)' : 'var(--text-primary)',
          }}
        >
          {badgeText}
        </span>
      )}
    </div>
  );
}
