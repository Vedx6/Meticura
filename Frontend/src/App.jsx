import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AuthProvider } from './components/Auth/AuthProvider';
import LoginPage from './components/Auth/LoginPage';
import RegisterPage from './components/Auth/RegisterPage';
import LandingPage from './components/Landing/LandingPage';
import OnboardingPage from './components/Onboarding/OnboardingPage';
import Dashboard from './components/Dashboard/Dashboard';
import KnowledgeMap from './components/KnowledgeMap/KnowledgeMap';
import AppLayout from './components/Layout/AppLayout';
import ProtectedRoute from './components/Layout/ProtectedRoute';
import ProjectView from './components/ProjectView/ProjectView';
import KanbanBoard from './components/KanbanBoard/KanbanBoard';
import ActivityTimeline from './components/ActivityTimeline/ActivityTimeline';
import TeamPlanner from './components/TeamPlanner/TeamPlanner';
import DocumentsView from './components/Documents/DocumentsView';
import TeamManagement from './components/TeamManagement/TeamManagement';
import AIInsights from './components/AIInsights/AIInsights';
import SummaryReport from './components/SummaryReport/SummaryReport';
import AnalyticsDashboard from './components/Analytics/AnalyticsDashboard';
import GitHubConnect from './components/GitHubConnect/GitHubConnect';
import ThreatModeling from './components/ThreatModeling/ThreatModeling';
import CICDDashboard from './components/CICDForecasting/CICDDashboard';
import TicketsView from './components/Tickets/TicketsView';
import TeamChat from './components/TeamChat/TeamChat';
import PRAnalysis from './components/PRAnalysis/PRAnalysis';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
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
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
