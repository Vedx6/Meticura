import React, { useEffect, useState } from 'react';
import {
  GitCommit, GitPullRequest, ShieldAlert, ShieldCheck,
  CheckSquare, FileText, UserPlus, Filter, AlertTriangle,
  RefreshCw, Loader2,
} from 'lucide-react';
import api from '../../services/api';

const TYPE_CONFIG = {
  event: { icon: GitCommit, color: 'bg-slate-500', label: 'Event' },
  risk: { icon: ShieldAlert, color: 'bg-red-500', label: 'Risk' },
  task: { icon: CheckSquare, color: 'bg-blue-500', label: 'Task' },
  pr: { icon: GitPullRequest, color: 'bg-purple-500', label: 'PR' },
  doc: { icon: FileText, color: 'bg-indigo-500', label: 'Document' },
  member: { icon: UserPlus, color: 'bg-green-500', label: 'Team' },
};

const RISK_BADGE = {
  HIGH: { bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-200' },
  MEDIUM: { bg: 'bg-amber-100', text: 'text-amber-700', border: 'border-amber-200' },
  LOW: { bg: 'bg-green-100', text: 'text-green-700', border: 'border-green-200' },
};

const FILTER_OPTIONS = ['all', 'event', 'risk', 'task', 'pr', 'doc', 'member'];

const ActivityTimeline = () => {
  const [activities, setActivities] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState(null);

  useEffect(() => {
    fetchActivities();
    const iv = setInterval(fetchActivities, 15000);
    return () => clearInterval(iv);
  }, [filter]);

  const fetchActivities = async () => {
    try {
      const params = {};
      if (filter !== 'all') params.activity_type = filter;
      const res = await api.get('/api/v1/activity/', { params });
      setActivities(res.data.activities || []);
    } catch {
      /* keep existing */
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await api.post('/api/v1/gitlab/sync');
      setLastSync(new Date());
      await fetchActivities();
    } catch {
      /* silent — activities still show from cache */
    } finally {
      setSyncing(false);
    }
  };

  const timeAgo = (iso) => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  const groupByDate = (items) => {
    const groups = {};
    items.forEach(item => {
      const d = new Date(item.timestamp).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
      if (!groups[d]) groups[d] = [];
      groups[d].push(item);
    });
    return groups;
  };

  const grouped = groupByDate(activities);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-[#0F172A]">Activity</h2>
          <p className="text-sm text-[#475569] mt-0.5">Everything happening across your workspace</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-indigo-50 text-indigo-600 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50 transition-colors"
          >
            {syncing
              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
              : <RefreshCw className="w-3.5 h-3.5" />}
            {syncing ? 'Syncing…' : 'Sync GitLab'}
          </button>
          {lastSync && (
            <span className="text-[10px] text-slate-400 whitespace-nowrap">synced {timeAgo(lastSync.toISOString())}</span>
          )}
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="border border-white/40 rounded-lg px-3 py-1.5 text-sm bg-white/60 backdrop-blur-sm"
          >
            {FILTER_OPTIONS.map(f => (
              <option key={f} value={f}>{f === 'all' ? 'All Activity' : TYPE_CONFIG[f]?.label || f}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-[#475569]">Loading...</div>
      ) : activities.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-[#475569]">
          <GitCommit className="w-10 h-10 mb-3" />
          <p className="text-sm">No activity yet</p>
        </div>
      ) : (
        <div className="space-y-8">
          {Object.entries(grouped).map(([date, items]) => (
            <div key={date}>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-4 px-1">{date}</h3>
              <div className="relative pl-8">
                <div className="absolute left-3 top-0 bottom-0 w-px bg-white/40" />
                <div className="space-y-4">
                  {items.map((item) => {
                    const cfg = TYPE_CONFIG[item.type] || TYPE_CONFIG.event;
                    const Icon = cfg.icon;
                    return (
                      <div key={item.id} className="relative flex items-start gap-4 group">
                        <div className={`absolute -left-5 w-6 h-6 rounded-full ${cfg.color} flex items-center justify-center ring-4 ring-[#F8FAFC]`}>
                          <Icon className="w-3 h-3 text-white" />
                        </div>
                        <div className="flex-1 bg-white/60 backdrop-blur-md rounded-lg border border-white/40 p-3 hover:shadow-sm transition-all duration-200">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-[#0F172A]">{item.title}</p>
                            <span className="text-[10px] text-[#475569] whitespace-nowrap ml-3">{timeAgo(item.timestamp)}</span>
                          </div>
                          {item.description && <p className="text-xs text-[#475569] mt-1">{item.description}</p>}
                          <div className="flex items-center gap-2 mt-2">
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-white/50 text-[#475569]">{cfg.label}</span>
                            {item.actor && <span className="text-[10px] text-[#475569]">by {item.actor}</span>}
                            {item.ml_risk && item.ml_risk.label && (() => {
                              const rs = RISK_BADGE[item.ml_risk.label] || RISK_BADGE.LOW;
                              return (
                                <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${rs.bg} ${rs.text} ${rs.border} flex items-center gap-0.5`}>
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  ML: {item.ml_risk.label} ({Math.round((item.ml_risk.probability || 0) * 100)}%)
                                </span>
                              );
                            })()}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ActivityTimeline;
