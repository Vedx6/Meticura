import React from 'react';
<<<<<<< HEAD
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AuthProvider } from './components/Auth/AuthProvider';
import LoginPage from './components/Auth/LoginPage';
import RegisterPage from './components/Auth/RegisterPage';
import Dashboard from './components/Dashboard/Dashboard';
import AppLayout from './components/Layout/AppLayout';
import ProtectedRoute from './components/Layout/ProtectedRoute';
=======
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { TrendingUp } from 'lucide-react';
import Dashboard from './components/Dashboard/Dashboard';
import KnowledgeMap from './components/KnowledgeMap/KnowledgeMap';
import ProjectView from './components/ProjectView/ProjectView';
import Sidebar from './components/Sidebar/Sidebar';

const SidebarLayout = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center">
        <div className="flex items-center gap-2">
          <div className="bg-indigo-600 p-2 rounded-lg">
            <TrendingUp className="text-white w-5 h-5" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-slate-800">Meticura Intelligence</h1>
        </div>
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
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1

function App() {
  return (
    <BrowserRouter>
<<<<<<< HEAD
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/"
            element={(
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            )}
          >
            <Route index element={<Dashboard />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
=======
      <Routes>
        <Route path="/" element={<Dashboard />} />

        <Route element={<SidebarLayout />}>
          <Route path="/projects" element={<ProjectView />} />
          <Route path="/knowledge" element={<KnowledgeMap />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1
    </BrowserRouter>
  );
}

export default App;
