import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { M01_L01, resolveLessonChapters } from '@curriculum/index';
import { BlockRenderer } from '@/components/blocks/BlockRenderer';
import { InlineCodeText } from '@/components/common/InlineCodeText';
import { NameBindingStepper } from '@/components/visuals/NameBindingStepper';
import { ProgramExecutionVisualizer } from '@/components/visuals/ProgramExecutionVisualizer';
import {
  TypeConversionPlayground,
  analyzeConversionChars,
} from '@/components/visuals/TypeConversionPlayground';
import { VisualCanvasFrame } from '@/components/visuals/primitives/VisualCanvasFrame';
import { ProgressProvider } from '@/features/progress/ProgressContext';
import { resetStorageCacheForTesting } from '@/features/progress/storage';

describe('Sprint 0.1D — Illustrations, Expanded Mode, Activity Distinction & Chapter Nav', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStorageCacheForTesting();
    document.documentElement.removeAttribute('data-reduced-motion');
    document.body.style.overflow = '';
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-reduced-motion');
    document.body.style.overflow = '';
  });

  it('VisualCanvasFrame supports reusable Expanded Mode, Escape key, and preserves child state', () => {
    function CounterProbe() {
      const [count, setCount] = React.useState(0);
      return (
        <div>
          <span data-testid="probe-count">{count}</span>
          <button type="button" onClick={() => setCount((c) => c + 1)}>
            Increment Probe
          </button>
        </div>
      );
    }

    render(
      <VisualCanvasFrame testId="probe-frame" title="Probe Illustration">
        <CounterProbe />
      </VisualCanvasFrame>,
    );

    const frame = screen.getByTestId('probe-frame');
    expect(frame.getAttribute('data-expanded')).toBe('false');
    expect(frame.getAttribute('role')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Increment Probe' }));
    expect(screen.getByTestId('probe-count').textContent).toBe('1');

    // Expand preserves mounted state
    fireEvent.click(screen.getByTestId('visual-expand-btn'));
    expect(frame.getAttribute('data-expanded')).toBe('true');
    expect(frame.getAttribute('role')).toBe('dialog');
    expect(frame.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByTestId('probe-count').textContent).toBe('1');
    expect(document.body.style.overflow).toBe('hidden');

    // Increment while expanded -> persists when closing via Escape
    fireEvent.click(screen.getByRole('button', { name: 'Increment Probe' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(frame.getAttribute('data-expanded')).toBe('false');
    expect(screen.getByTestId('probe-count').textContent).toBe('2');
    expect(document.body.style.overflow).toBe('');
  });

  it('Illustration A preserves step, custom line edits, and highlights changed vs unchanged bindings across Expand/Collapse', () => {
    render(<NameBindingStepper defaultScenarioId="flagship_rebinding" />);

    const frame = screen.getByTestId('name-binding-stepper');
    expect(screen.getByTestId('name-binding-step-counter').textContent).toContain('Step 1 / 5');

    // Turn off Predict Before Step & advance to Step 3 (`score = score + 3`)
    fireEvent.click(screen.getByRole('button', { name: /Predict Before Step/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByTestId('name-binding-step-counter').textContent).toContain('Step 3 / 5');
    expect(screen.getByTestId('name-binding-rhs-eval').textContent).toContain('82 + 3 → 85');

    // Verify SVG distinguishes changed arrow (`score`) vs unchanged arrow (`original`) + ghost removed arrow
    const svg = screen.getByRole('img', { name: /Namespace binding diagram at line 3/i });
    expect(svg.querySelectorAll('path[data-arrow-state="changed"]').length).toBe(1);
    expect(svg.querySelectorAll('path[data-arrow-state="unchanged"]').length).toBe(1);
    expect(svg.querySelectorAll('path[data-arrow-state="removed"]').length).toBe(1);

    // Edit line 1 to `score = 90` and Expand
    fireEvent.click(screen.getByRole('button', { name: /Edit Values \/ Names/i }));
    fireEvent.change(screen.getByLabelText('L1'), { target: { value: 'score = 90' } });

    fireEvent.click(screen.getByTestId('visual-expand-btn'));
    expect(frame.getAttribute('data-expanded')).toBe('true');
    expect((screen.getByLabelText('L1') as HTMLInputElement).value).toBe('score = 90');

    // Step forward twice inside expanded mode, then collapse and verify preserved state
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByTestId('name-binding-step-counter').textContent).toContain('Step 3 / 5');
    expect(screen.getByTestId('name-binding-rhs-eval').textContent).toContain('90 + 3 → 93');

    fireEvent.click(screen.getByTestId('visual-close-expanded-btn'));
    expect(frame.getAttribute('data-expanded')).toBe('false');
    expect(screen.getByTestId('name-binding-step-counter').textContent).toContain('Step 3 / 5');
    expect((screen.getByLabelText('L1') as HTMLInputElement).value).toBe('score = 90');
  });

  it('analyzeConversionChars models Python 3.13 whitespace, signs, decimals, and ValueError boundaries conceptually', () => {
    const failPct = analyzeConversionChars('88%', 'int');
    expect(failPct.firstErrorIndex).toBe(2);
    expect(failPct.tokens.map((t) => t.status)).toEqual(['valid', 'valid', 'error']);

    const spaceFloat = analyzeConversionChars(' 84.5 ', 'float');
    expect(spaceFloat.firstErrorIndex).toBeNull();
    expect(spaceFloat.tokens.map((t) => t.status)).toEqual([
      'trimmed',
      'valid',
      'valid',
      'valid',
      'valid',
      'trimmed',
    ]);

    const signedInt = analyzeConversionChars(' -12 ', 'int');
    expect(signedInt.firstErrorIndex).toBeNull();
    expect(signedInt.tokens.map((t) => t.role)).toEqual([
      'whitespace',
      'sign',
      'digit',
      'digit',
      'whitespace',
    ]);

    const decimalInInt = analyzeConversionChars('82.5', 'int');
    expect(decimalInInt.firstErrorIndex).toBe(2);
    expect(decimalInInt.tokens[2].status).toBe('error');
    expect(decimalInInt.tokens[3].status).toBe('skipped');
  });

  it('Illustration B reveals conceptual character scan immediately in reduced-motion and preserves state on Expand', () => {
    document.documentElement.setAttribute('data-reduced-motion', 'true');
    render(<TypeConversionPlayground defaultScenarioId="int" />);

    fireEvent.click(screen.getByRole('button', { name: '"88%"' }));
    fireEvent.click(screen.getByRole('tab', { name: 'int(x)' }));
    fireEvent.click(screen.getByRole('radio', { name: /ValueError/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Evaluate' }));

    const scanner = screen.getByTestId('type-lab-scanner');
    expect(scanner.textContent).toContain('Raises ValueError');
    expect(scanner.textContent).toContain("Conceptual representation of character validation");
    const errTile = scanner.querySelector('[data-char-index="2"]');
    expect(errTile?.getAttribute('data-char-status')).toBe('error');

    // Expand and verify state remains intact
    fireEvent.click(screen.getByTestId('visual-expand-btn'));
    expect(screen.getByTestId('type-conversion-playground').getAttribute('data-expanded')).toBe(
      'true',
    );
    expect(screen.getByText('Result: ValueError (Exception)')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('type-conversion-playground').getAttribute('data-expanded')).toBe(
      'false',
    );
    expect(screen.getByText('Result: ValueError (Exception)')).toBeTruthy();
  });

  it('Illustration C highlights only the changed variable per step and new stdout lines', () => {
    render(<ProgramExecutionVisualizer defaultScenarioId="string_vs_numeric" />);

    // Step 3: text_wins = (raw_a > raw_b)
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByTestId('program-execution-step-counter').textContent).toContain('Step 3 / 8');

    const instC = screen.getByTestId('program-execution-visualizer');
    expect(instC.querySelector('[data-var-name="raw_a"]')?.getAttribute('data-changed')).toBe(
      'false',
    );
    expect(instC.querySelector('[data-var-name="raw_b"]')?.getAttribute('data-changed')).toBe(
      'false',
    );
    expect(instC.querySelector('[data-var-name="text_wins"]')?.getAttribute('data-changed')).toBe(
      'true',
    );

    // Step 8: prints second line to stdout
    fireEvent.click(screen.getByRole('button', { name: /Jump to step 8 of 8/i }));
    const stdoutNewLines = instC.querySelectorAll('[data-stdout-new="true"]');
    expect(stdoutNewLines.length).toBe(1);
    expect(stdoutNewLines[0].textContent).toBe('As numbers: False');
  });

  it('M01-L01 chapters provide intuitive navSubtitle and BlockRenderer attaches 5-activity cues', async () => {
    const chapters = resolveLessonChapters(M01_L01);
    expect(chapters.length).toBe(5);
    for (const ch of chapters) {
      expect(ch.navSubtitle).toBeTruthy();
      expect((ch.navSubtitle ?? '').length).toBeLessThanOrEqual(65);
    }

    const { container } = render(
      <MemoryRouter>
        <ProgressProvider>
          <BlockRenderer lesson={M01_L01} excludeTypes={['mechanism_stepper']} />
        </ProgressProvider>
      </MemoryRouter>,
    );

    await act(async () => {
      await Promise.resolve();
    });

    for (const activity of ['understand', 'explore', 'practice', 'demonstrate', 'remember'] as const) {
      const el = container.querySelector(`[data-activity="${activity}"]`);
      expect(el).not.toBeNull();
    }

    const hookSection = container.querySelector('#M01-L01-B-HOOK');
    expect(within(hookSection as HTMLElement).getByText('Understand')).toBeTruthy();

    const { container: inlineContainer } = render(
      <p>
        <InlineCodeText text="Compute **right-hand side (`RHS`)** before binding." />
      </p>,
    );
    expect(inlineContainer.textContent).not.toContain('**');
    expect(inlineContainer.textContent).not.toContain('`');
    expect(inlineContainer.querySelector('strong code')?.textContent).toBe('RHS');
  });
});
