import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Code2,
  Compass,
  FolderGit2,
  Menu,
  Moon,
  RotateCcw,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { useProgress } from '@/features/progress/ProgressContext';
import { sharedPythonRuntime } from '@/features/python/pythonRuntime';
import type { PythonRuntimeState } from '@/features/python/types';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { state, dueReviewCount, toggleTheme } = useProgress();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [runtimeState, setRuntimeState] = useState<PythonRuntimeState>(
    () => sharedPythonRuntime.getState().state,
  );
  const location = useLocation();

  useEffect(() => {
    return sharedPythonRuntime.subscribe((nextState) => {
      setRuntimeState(nextState);
    });
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const navItems = [
    { to: '/', label: 'Mission Control', icon: Compass, end: true },
    { to: '/modules/M01', label: 'M01 Overview', icon: BookOpen, end: false },
    { to: '/lab/M01-L01-lab1', label: 'Lab Studio', icon: Code2, end: false },
    {
      to: '/review',
      label: dueReviewCount > 0 ? `Review (${dueReviewCount})` : 'Review',
      icon: RotateCcw,
      end: false,
    },
    { to: '/exam/M01', label: 'Exam Demo', icon: Activity, end: false },
    { to: '/portfolio', label: 'Portfolio', icon: FolderGit2, end: false },
    { to: '/settings', label: 'Settings', icon: Settings, end: false },
  ];

  const themeLabel =
    state.preferences.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand-group">
            <Link to="/" className="brand-link">
              <span className="brand-mark" aria-hidden="true">
                AX
              </span>
              <span>
                AXIOM<span className="sr-only"> Mission Control</span>
              </span>
            </Link>
            <span className="brand-subtitle">
              AI Evaluation Academy · v0.1
            </span>
          </div>

          <nav className="primary-nav" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="header-controls">
            <button
              type="button"
              className="btn btn-sm"
              onClick={toggleTheme}
              aria-label={themeLabel}
              title={themeLabel}
            >
              {state.preferences.theme === 'dark' ? (
                <>
                  <Sun size={14} aria-hidden="true" />
                  <span className="mono">Light</span>
                </>
              ) : (
                <>
                  <Moon size={14} aria-hidden="true" />
                  <span className="mono">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="btn btn-sm mobile-menu-btn"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? (
                <X size={16} aria-hidden="true" />
              ) : (
                <Menu size={16} aria-hidden="true" />
              )}
              <span>Menu</span>
            </button>
          </div>
        </div>

        <nav
          id="mobile-nav-drawer"
          className={`mobile-nav-drawer ${mobileMenuOpen ? 'open' : ''}`}
          aria-label="Mobile navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                <Icon size={15} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </header>

      <main id="main-content" className="app-main" tabIndex={-1}>
        {children}
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span className="mono">
            Storage: Local browser only (IndexedDB + localStorage mirror) · No cloud sync or live paid APIs active
          </span>
          <span className="mono">
            Python 3 Worker:{' '}
            {runtimeState === 'idle'
              ? 'Idle (loads lazily on first Run)'
              : runtimeState === 'loading'
                ? 'Loading Pyodide WASM...'
                : runtimeState === 'running'
                  ? 'Executing...'
                  : runtimeState === 'ready'
                    ? 'Ready (isolated worker)'
                    : 'Error (reset on next Run)'}
          </span>
        </div>
      </footer>
    </div>
  );
}
