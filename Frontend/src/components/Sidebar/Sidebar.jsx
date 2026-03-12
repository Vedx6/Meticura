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
  LOW: 'text-green-500',
};

const Sidebar = () => {
  const [riskLevel, setRiskLevel] = useState('LOW');

  useEffect(() => {
    const fetchRisk = async () => {
      try {
        const response = await api.get('/api/v1/risk/');
        const level = String(response.data?.level || 'LOW').toUpperCase();
        setRiskLevel(level);
      } catch {
        return;
      }
    };

    fetchRisk();
    const interval = setInterval(fetchRisk, 15000);
    return () => clearInterval(interval);
  }, []);

  const RiskIcon = RISK_ICONS[riskLevel] || ShieldCheck;
  const riskColor = RISK_COLORS[riskLevel] || 'text-green-500';

  return (
    <aside className="w-56 glass-sidebar min-h-[calc(100vh-64px)] p-4 space-y-1">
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
                  ? 'bg-indigo-500/10 text-indigo-600 shadow-sm'
                  : 'text-[#475569] hover:bg-white/60 hover:text-[#0F172A]'
              }`
            }
          >
            <Icon className="w-4 h-4" />
            {item.label}
          </NavLink>
        );
      })}

      <div className="pt-6 mt-6 border-t border-white/30">
        <div className="flex items-center gap-2 px-3 py-2">
          <RiskIcon className={`w-4 h-4 ${riskColor}`} />
          <span className={`text-xs font-bold uppercase tracking-wider ${riskColor}`}>
            Risk: {riskLevel}
          </span>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
