import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';

const DashboardPage = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.DashboardPage })));
const GeneratePage = lazy(() => import('./pages/Generate').then((m) => ({ default: m.GeneratePage })));
const BuildPage = lazy(() => import('./pages/Build').then((m) => ({ default: m.BuildPage })));
const PushPage = lazy(() => import('./pages/Push').then((m) => ({ default: m.PushPage })));
const ComposePage = lazy(() => import('./pages/Compose').then((m) => ({ default: m.ComposePage })));
const ImagesPage = lazy(() => import('./pages/Images').then((m) => ({ default: m.ImagesPage })));
const ContainersPage = lazy(() => import('./pages/Containers').then((m) => ({ default: m.ContainersPage })));
const CommandsPage = lazy(() => import('./pages/Commands').then((m) => ({ default: m.CommandsPage })));
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.SettingsPage })));

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center h-full text-muted-foreground text-sm">
      Loading...
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex h-screen overflow-hidden bg-background text-foreground">
        <Sidebar />
        <div className="flex flex-col flex-1 min-w-0">
          <TopBar />
          <main className="flex-1 overflow-hidden">
            <Suspense fallback={<LoadingFallback />}>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/generate" element={<GeneratePage />} />
                <Route path="/build" element={<BuildPage />} />
                <Route path="/push" element={<PushPage />} />
                <Route path="/compose" element={<ComposePage />} />
                <Route path="/images" element={<ImagesPage />} />
                <Route path="/containers" element={<ContainersPage />} />
                <Route path="/commands" element={<CommandsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}
