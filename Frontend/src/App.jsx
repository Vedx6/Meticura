import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AuthProvider } from './components/Auth/AuthProvider';
import AppLayout from './components/Layout/AppLayout';
import ProtectedRoute from './components/Layout/ProtectedRoute';

const LoginPage = lazy(() => import('./components/Auth/LoginPage'));
const RegisterPage = lazy(() => import('./components/Auth/RegisterPage'));
const LandingPage = lazy(() => import('./components/Landing/LandingPage'));
const OnboardingPage = lazy(() => import('./components/Onboarding/OnboardingPage'));
const Dashboard = lazy(() => import('./components/Dashboard/Dashboard'));
const KnowledgeMap = lazy(() => import('./components/KnowledgeMap/KnowledgeMap'));
const ProjectView = lazy(() => import('./components/ProjectView/ProjectView'));
const KanbanBoard = lazy(() => import('./components/KanbanBoard/KanbanBoard'));
const ActivityTimeline = lazy(() => import('./components/ActivityTimeline/ActivityTimeline'));
const TeamPlanner = lazy(() => import('./components/TeamPlanner/TeamPlanner'));
const DocumentsView = lazy(() => import('./components/Documents/DocumentsView'));
const TeamManagement = lazy(() => import('./components/TeamManagement/TeamManagement'));
const AIInsights = lazy(() => import('./components/AIInsights/AIInsights'));
const SummaryReport = lazy(() => import('./components/SummaryReport/SummaryReport'));
const AnalyticsDashboard = lazy(() => import('./components/Analytics/AnalyticsDashboard'));
const GitHubConnect = lazy(() => import('./components/GitHubConnect/GitHubConnect'));
const ThreatModeling = lazy(() => import('./components/ThreatModeling/ThreatModeling'));
const CICDDashboard = lazy(() => import('./components/CICDForecasting/CICDDashboard'));
const TicketsView = lazy(() => import('./components/Tickets/TicketsView'));
const TeamChat = lazy(() => import('./components/TeamChat/TeamChat'));
const PRAnalysis = lazy(() => import('./components/PRAnalysis/PRAnalysis'));

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<div className="flex items-center justify-center h-screen"><div className="animate-spin h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full" /></div>}>
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Onboarding (protected but standalone layout) */}
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute>
                <OnboardingPage />
              </ProtectedRoute>
            }
          />

          {/* Main app (protected + full layout) */}
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="projects" element={<ProjectView />} />
            <Route path="board" element={<KanbanBoard />} />
            <Route path="knowledge" element={<KnowledgeMap />} />
            <Route path="activity" element={<ActivityTimeline />} />
            <Route path="planner" element={<TeamPlanner />} />
            <Route path="docs" element={<DocumentsView />} />
            <Route path="team" element={<TeamManagement />} />
            <Route path="insights" element={<AIInsights />} />
            <Route path="reports" element={<SummaryReport />} />
            <Route path="analytics" element={<AnalyticsDashboard />} />
            <Route path="github" element={<GitHubConnect />} />
            <Route path="threats" element={<ThreatModeling />} />
            <Route path="cicd" element={<CICDDashboard />} />
            <Route path="tickets" element={<TicketsView />} />
            <Route path="team-chat" element={<TeamChat />} />
            <Route path="pr-analysis" element={<PRAnalysis />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
