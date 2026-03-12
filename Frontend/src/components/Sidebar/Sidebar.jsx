import React, { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  AlertCircle,
  Brain,
  Calendar,
  FileText,
  FolderOpen,
  Kanban,
  LayoutDashboard,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Users,
  Sparkles,
  FileBarChart,
  BarChart3,
  Github,
  Shield,
  Workflow,
  Ticket,
  MessageSquare,
  GitPullRequest,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import api from '../../services/api';

const NAV_ITEMS = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/app/projects', label: 'Projects', icon: FolderOpen },
  { to: '/app/board', label: 'Board', icon: Kanban },
  { to: '/app/planner', label: 'Team Planner', icon: Calendar },
  { to: '/app/activity', label: 'Activity', icon: Activity },
  { to: '/app/docs', label: 'Documents', icon: FileText },
  { to: '/app/knowledge', label: 'Knowledge Map', icon: Brain },
  { to: '/app/team', label: 'Team', icon: Users },
  { to: '/app/insights', label: 'AI Insights', icon: Sparkles },
  { to: '/app/reports', label: 'Summary Report', icon: FileBarChart },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/app/github', label: 'GitHub', icon: Github },
  { to: '/app/threats', label: 'Threat Modeling', icon: Shield },
  { to: '/app/cicd', label: 'CI/CD Forecast', icon: Workflow },
  { to: '/app/tickets', label: 'Tickets', icon: Ticket },
  { to: '/app/team-chat', label: 'Team Chat', icon: MessageSquare },
  { to: '/app/pr-analysis', label: 'PR Analysis', icon: GitPullRequest },
];

const RISK_ICONS = {
  HIGH: ShieldAlert,
  MEDIUM: AlertCircle,
  LOW: ShieldCheck,
};

const RISK_COLORS = {
  HIGH: 'text-red-500',
  MEDIUM: 'text-amber-500',
  LOW: 'text-emerald-500',
};

const RISK_BG = {
  HIGH: 'bg-red-50',
  MEDIUM: 'bg-amber-50',
  LOW: 'bg-emerald-50',
};

const Sidebar = () => {
  const [riskLevel, setRiskLevel] = useState('LOW');
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const fetchRisk = async () => {
      try {
        const response = await api.get('/api/v1/risk/');
        const level = String(response.data?.level || 'LOW').toUpperCase();
        setRiskLevel(level);
      } catch {
        setRiskLevel('LOW');
      }
    };

    fetchRisk();
    const interval = setInterval(fetchRisk, 15000);
    return () => clearInterval(interval);
  }, []);

  const RiskIcon = RISK_ICONS[riskLevel] || ShieldCheck;
  const riskColor = RISK_COLORS[riskLevel] || 'text-emerald-500';
  const riskBg = RISK_BG[riskLevel] || 'bg-emerald-50';

  return (
    <aside className={`${collapsed ? 'w-20' : 'w-60'} glass-sidebar min-h-[calc(100vh-64px)] p-3 space-y-1 transition-all duration-300 relative`}>
      {/* Collapse Button */}
      <button 
        onClick={() => setCollapsed(!collapsed)}
        className="absolute -right-3 top-6 w-6 h-6 bg-white border border-gray-200 rounded-full flex items-center justify-center shadow-sm hover:bg-gray-50 transition-colors z-10"
      >
        {collapsed ? <ChevronRight className="w-4 h-4 text-gray-500" /> : <ChevronLeft className="w-4 h-4 text-gray-500" />}
      </button>

      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/app'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                isActive
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg shadow-indigo-500/25'
                  : 'text-[#475569] hover:bg-white/60 hover:text-[#0F172A]'
              }`
            }
            title={collapsed ? item.label : undefined}
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            {!collapsed && <span>{item.label}</span>}
          </NavLink>
        );
      })}

      {/* Risk Indicator */}
      <div className="pt-4 mt-4 border-t border-white/30">
        <div className={`flex items-center gap-3 px-3 py-3 rounded-xl ${riskBg} transition-all`}>
          <div className={`p-2 rounded-lg bg-white/80 shadow-sm`}>
            <RiskIcon className={`w-5 h-5 ${riskColor}`} />
          </div>
          {!collapsed && (
            <div>
              <div className={`text-xs font-bold uppercase tracking-wider ${riskColor}`}>
                Risk: {riskLevel}
              </div>
              <div className="text-xs text-gray-500">System Status</div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;

