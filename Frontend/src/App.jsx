import React from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { TrendingUp } from 'lucide-react';
import Dashboard from './components/Dashboard/Dashboard';
import KnowledgeMap from './components/KnowledgeMap/KnowledgeMap';
import ProjectView from './components/ProjectView/ProjectView';
import KanbanBoard from './components/KanbanBoard/KanbanBoard';
import ActivityTimeline from './components/ActivityTimeline/ActivityTimeline';
import TeamPlanner from './components/TeamPlanner/TeamPlanner';
import DocumentsView from './components/Documents/DocumentsView';
import NotificationInbox from './components/Notifications/NotificationInbox';
import Sidebar from './components/Sidebar/Sidebar';

const SidebarLayout = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-indigo-600 p-2 rounded-lg">
            <TrendingUp className="text-white w-5 h-5" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-slate-800">Meticura Intelligence</h1>
        </div>
        <NotificationInbox />
      </header>

      <div className="flex">
        <Sidebar />
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />

        <Route element={<SidebarLayout />}>
          <Route path="/projects" element={<ProjectView />} />
          <Route path="/board" element={<KanbanBoard />} />
          <Route path="/knowledge" element={<KnowledgeMap />} />
          <Route path="/activity" element={<ActivityTimeline />} />
          <Route path="/planner" element={<TeamPlanner />} />
          <Route path="/docs" element={<DocumentsView />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
