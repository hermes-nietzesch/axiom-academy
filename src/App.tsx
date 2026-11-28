import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { ProgressProvider } from '@/features/progress/ProgressContext';
import { AppShell } from '@/components/layout/AppShell';
import { MissionControlPage } from '@/pages/MissionControlPage';
import { ModuleOverviewPage } from '@/pages/ModuleOverviewPage';
import { ReviewPage } from '@/pages/ReviewPage';
import { ExamDemoPage } from '@/pages/ExamDemoPage';
import { PortfolioPage } from '@/pages/PortfolioPage';
import { SettingsPage } from '@/pages/SettingsPage';

const DiagnosticPage = lazy(() =>
  import('@/pages/DiagnosticPage').then((m) => ({ default: m.DiagnosticPage })),
);
const LessonPage = lazy(() =>
  import('@/pages/LessonPage').then((m) => ({ default: m.LessonPage })),
);
const LabStudioPage = lazy(() =>
  import('@/pages/LabStudioPage').then((m) => ({ default: m.LabStudioPage })),
);

function RouteLoadingFallback() {
  return (
    <div className="panel" role="status" aria-live="polite">
      <span className="mono">Loading workspace module...</span>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="panel" style={{ maxWidth: '64ch' }}>
      <h1>Route Not Found</h1>
      <p>That AXIOM route does not exist.</p>
      <Link to="/" className="btn btn-primary">
        Return to Mission Control
      </Link>
    </div>
  );
}

export function App() {
  return (
    <ProgressProvider>
      <BrowserRouter>
        <AppShell>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/" element={<MissionControlPage />} />
              <Route path="/modules/:id" element={<ModuleOverviewPage />} />
              <Route path="/learn/M01/diagnostic" element={<DiagnosticPage />} />
              <Route path="/learn/:module/:lesson" element={<LessonPage />} />
              <Route path="/lab/:id" element={<LabStudioPage />} />
              <Route path="/review" element={<ReviewPage />} />
              <Route path="/exam/:module" element={<ExamDemoPage />} />
              <Route path="/portfolio" element={<PortfolioPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </AppShell>
      </BrowserRouter>
    </ProgressProvider>
  );
}

export default App;
