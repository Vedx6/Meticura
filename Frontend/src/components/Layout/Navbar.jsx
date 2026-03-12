import React from 'react';
import { GitlabIcon as Gitlab, LogOut, TrendingUp } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../Auth/AuthProvider';
import NotificationInbox from '../Notifications/NotificationInbox';

const Navbar = ({ onConnectGitlab }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="glass-nav px-6 py-4 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-indigo-500 p-2 rounded-xl shadow-sm">
            <TrendingUp className="text-white w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">Traksha Intelligence</h1>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={onConnectGitlab}
            className="flex items-center gap-2 px-4 py-2 bg-white/60 hover:bg-white/80 text-slate-700 rounded-xl text-sm font-medium transition-all duration-200 border border-white/40"
          >
            <Gitlab className="w-4 h-4" />
            Connect GitLab
          </button>
          <NotificationInbox />
          {user && (
            <span className="text-sm font-medium text-[#475569] bg-white/60 px-3 py-1 rounded-full border border-white/40">
              {user.email}
            </span>
          )}
          <button
            onClick={handleLogout}
            className="p-2 hover:bg-red-50/60 rounded-xl text-slate-400 hover:text-red-500 transition-all duration-200"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
