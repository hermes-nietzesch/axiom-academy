import { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import type { ThemeMode } from '@/features/progress/types';

interface PythonCodeEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  onRunShortcut?: () => void;
  theme: ThemeMode;
  ariaLabel: string;
  readOnly?: boolean;
  isBusy?: boolean;
}

function buildAxiomTheme(theme: ThemeMode) {
  const isDark = theme === 'dark';
  const uiTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: 'var(--bg-code)',
        color: 'var(--text-primary)',
      },
      '.cm-content': {
        caretColor: 'var(--accent-primary)',
        fontFamily: 'var(--font-mono)',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--accent-primary)',
      },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
        backgroundColor: isDark
          ? 'rgba(45, 212, 191, 0.22)'
          : 'rgba(15, 118, 110, 0.18)',
      },
    },
    { dark: isDark },
  );

  const highlight = HighlightStyle.define([
    { tag: tags.keyword, color: isDark ? '#7dd3fc' : '#0369a1', fontWeight: '600' },
    { tag: [tags.name, tags.deleted, tags.character], color: isDark ? '#e8edf4' : '#141b24' },
    { tag: [tags.function(tags.variableName), tags.labelName], color: isDark ? '#5eead4' : '#0f766e' },
    { tag: [tags.string, tags.special(tags.string)], color: isDark ? '#fbbf24' : '#92400e' },
    { tag: [tags.number, tags.bool, tags.null], color: isDark ? '#c4b5fd' : '#6d28d9' },
    { tag: tags.comment, color: isDark ? '#8b9bb0' : '#475569', fontStyle: 'italic' },
    { tag: tags.operator, color: isDark ? '#94a3b8' : '#475569' },
    { tag: tags.definition(tags.function(tags.variableName)), color: isDark ? '#2dd4bf' : '#0d5d56', fontWeight: '600' },
  ]);

  return [uiTheme, syntaxHighlighting(highlight)];
}

export function PythonCodeEditor({
  value,
  onChange,
  onRunShortcut,
  theme,
  ariaLabel,
  readOnly = false,
  isBusy = false,
}: PythonCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const isBusyRef = useRef(isBusy);

  onChangeRef.current = onChange;
  onRunRef.current = onRunShortcut;
  isBusyRef.current = isBusy;

  useEffect(() => {
    if (!hostRef.current) return;

    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        python(),
        EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
        themeCompartment.current.of(buildAxiomTheme(theme)),
        readOnlyCompartment.current.of(EditorState.readOnly.of(readOnly)),
        keymap.of([
          indentWithTab,
          {
            key: 'Mod-Enter',
            run: () => {
              if (!isBusyRef.current) {
                onRunRef.current?.();
              }
              return true;
            },
          },
          {
            key: 'Escape',
            run: (view) => {
              view.contentDOM.blur();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    view.scrollDOM.setAttribute('tabindex', '0');
    view.scrollDOM.setAttribute('aria-label', `${ariaLabel} scroll container`);
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (value !== currentDoc) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: value },
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.current.reconfigure(buildAxiomTheme(theme)),
    });
  }, [theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartment.current.reconfigure(EditorState.readOnly.of(readOnly)),
    });
  }, [readOnly]);

  return (
    <div>
      <div ref={hostRef} className="cm-host" />
      <div
        className="mono"
        style={{
          padding: '0.35rem 0.75rem',
          fontSize: '0.72rem',
          color: 'var(--text-muted)',
          backgroundColor: 'var(--bg-recessed)',
          borderBottom: '1px solid var(--border-subtle)',
        }}
      >
        Python 3 editor · Ctrl/Cmd+Enter to run · Esc to exit editor focus
      </div>
    </div>
  );
}
