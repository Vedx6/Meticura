import React, { useEffect, useState } from 'react';
import { GitCommit, GitPullRequest, AlertCircle, Loader2, ExternalLink, X, User } from 'lucide-react';
import api from '../../services/api';

const TAB_CONFIG = [
  { key: 'commits', label: 'Commits', icon: GitCommit, color: 'indigo' },
  { key: 'merge_requests', label: 'Merge Requests', icon: GitPullRequest, color: 'purple' },
  { key: 'issues', label: 'Issues', icon: AlertCircle, color: 'amber' },
];

const UserActivityPopup = ({ username, onClose, anchorRect }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('commits');

  useEffect(() => {
    if (!username) return;
    let cancelled = false;
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/api/v1/activity/user/${encodeURIComponent(username)}`, {
          params: { limit: 10 },
        });
        if (!cancelled) setData(res.data);
      } catch {
        if (!cancelled) setData({ commits: [], merge_requests: [], issues: [] });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchData();
    return () => { cancelled = true; };
  }, [username]);

  if (!username) return null;

  const items = data?.[activeTab] || [];

  return (
    <div className="fixed inset-0 z-[100]" onClick={onClose}>
      <div
        className="absolute bg-white rounded-2xl shadow-2xl border border-slate-200 w-[420px] max-h-[480px] flex flex-col"
        style={{
          top: anchorRect ? Math.min(anchorRect.bottom + 8, window.innerHeight - 500) : '50%',
          left: anchorRect ? Math.min(anchorRect.left, window.innerWidth - 440) : '50%',
          ...(!anchorRect && { transform: 'translate(-50%, -50%)' }),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center">
              <User className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">{username}</p>
              <p className="text-[10px] text-slate-400">Recent Activity</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-100 px-3 flex-shrink-0">
          {TAB_CONFIG.map(({ key, label, icon: Icon, color }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
                activeTab === key
                  ? `border-${color}-500 text-${color}-600`
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
              style={activeTab === key ? {
                borderBottomColor: color === 'indigo' ? '#6366f1' : color === 'purple' ? '#a855f7' : '#f59e0b',
                color: color === 'indigo' ? '#4f46e5' : color === 'purple' ? '#9333ea' : '#d97706',
              } : {}}
            >
              <Icon className="w-3 h-3" />
              {label}
              {data && <span className="ml-1 text-[10px] opacity-60">({(data[key] || []).length})</span>}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto min-h-0">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-5 h-5 animate-spin text-indigo-500" />
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-400">
              No {activeTab.replace('_', ' ')} found
            </div>
          ) : (
            <div className="divide-y divide-slate-50">
              {items.map((item, i) => (
                <ActivityRow key={item.id || i} item={item} tab={activeTab} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ActivityRow = ({ item, tab }) => {
  const title = item.title || item.message || '';
  const time = item.timestamp ? new Date(item.timestamp).toLocaleDateString() : '';

  return (
    <div className="px-4 py-2.5 hover:bg-slate-50 transition-colors group">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-slate-700 truncate leading-snug">
            {tab === 'commits' ? item.message : item.title}
          </p>
          <div className="flex items-center gap-2 mt-0.5">
            {item.repo && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 truncate max-w-[140px]">
                {item.repo}
              </span>
            )}
            {tab === 'commits' && item.id && (
              <span className="text-[10px] font-mono text-indigo-400">{item.id}</span>
            )}
            {tab === 'merge_requests' && item.iid && (
              <span className="text-[10px] font-bold text-purple-400">!{item.iid}</span>
            )}
            {tab === 'merge_requests' && item.state && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                item.state === 'opened' ? 'bg-green-50 text-green-600' :
                item.state === 'merged' ? 'bg-purple-50 text-purple-600' :
                'bg-slate-100 text-slate-500'
              }`}>{item.state}</span>
            )}
            {tab === 'merge_requests' && item.ml_risk != null && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                item.ml_risk >= 0.7 ? 'bg-red-50 text-red-600' :
                item.ml_risk >= 0.4 ? 'bg-amber-50 text-amber-600' :
                'bg-green-50 text-green-600'
              }`}>Risk {Math.round(item.ml_risk * 100)}%</span>
            )}
            {tab === 'issues' && item.state && (
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                item.state === 'opened' ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'
              }`}>{item.state}</span>
            )}
            {tab === 'issues' && item.labels?.length > 0 && (
              <span className="text-[10px] text-slate-400 truncate max-w-[100px]">
                {item.labels.slice(0, 2).join(', ')}
              </span>
            )}
            {time && <span className="text-[10px] text-slate-300 ml-auto flex-shrink-0">{time}</span>}
          </div>
        </div>
        {item.url && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0 mt-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <ExternalLink className="w-3 h-3 text-slate-400 hover:text-indigo-500" />
          </a>
        )}
      </div>
    </div>
  );
};

export default UserActivityPopup;
