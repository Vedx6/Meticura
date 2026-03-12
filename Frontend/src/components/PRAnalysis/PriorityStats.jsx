import React from 'react';
import { AlertTriangle, GitPullRequest, TrendingUp } from 'lucide-react';

const StatCard = ({ label, value, icon: Icon, color, sub }) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex items-center gap-4">
    <div className={`p-2.5 rounded-xl ${color}`}>
      <Icon className="w-5 h-5 text-white" />
    </div>
    <div>
      <p className="text-2xl font-bold text-slate-800">{value ?? '—'}</p>
      <p className="text-xs text-slate-500">{label}</p>
      {sub && <p className="text-[10px] text-slate-400 mt-0.5">{sub}</p>}
    </div>
  </div>
);

const PriorityStats = ({ stats, loading }) => {
  if (loading || !stats) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 animate-pulse h-24" />
        ))}
      </div>
    );
  }

  const avgScore = stats.avg_score != null ? (stats.avg_score * 100).toFixed(0) + '%' : '—';

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <StatCard
        label="Total Open PRs"
        value={stats.total_scored ?? 0}
        icon={GitPullRequest}
        color="bg-indigo-500"
      />
      <StatCard
        label="Urgent PRs"
        value={stats.urgent_count ?? 0}
        icon={AlertTriangle}
        color="bg-red-500"
        sub={stats.total_scored ? `${((stats.urgent_count / stats.total_scored) * 100).toFixed(0)}% of total` : null}
      />
      <StatCard
        label="Avg Priority Score"
        value={avgScore}
        icon={TrendingUp}
        color="bg-amber-500"
      />
      <StatCard
        label="Reallocations"
        value={stats.reallocation_pending ?? 0}
        icon={AlertTriangle}
        color="bg-purple-500"
        sub="pending suggestions"
      />
    </div>
  );
};

export default PriorityStats;
