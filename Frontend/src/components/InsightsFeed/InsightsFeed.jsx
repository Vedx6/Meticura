import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Clock, Filter, GitBranch, GitPullRequest, Package } from 'lucide-react';
import api from '../../services/api';
import EventDetailModal from './EventDetailModal';

/**
 * InsightsFeed — Displays live GitLab events feed.
 * Owned by USER 3. This is the initial working version; USER 3 will enhance.
 */
const EVENT_ICONS = {
  push: GitBranch,
  pull_request: GitPullRequest,
};

const timeAgo = (timestamp) => {
  const seconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
};

const InsightsFeed = () => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [selectedEvent, setSelectedEvent] = useState(null);

  const fetchEvents = useCallback(async () => {
    try {
      const params = filter !== 'all' ? { activity_type: filter } : {};
      const response = await api.get('/api/v1/activity/', { params });
      const activities = response.data?.activities || [];
      const mapped = activities.map((a) => ({
        type: a.type === 'merge_request' || a.type === 'pr' ? 'pull_request' : 'push',
        actor: a.actor || 'unknown',
        repo: a.title?.split('—')[1]?.trim() || a.title || '',
        summary: a.description || a.title || '',
        timestamp: a.timestamp,
        branch: '',
        files_count: 0,
        dependencies_changed: false,
        ml_risk: a.ml_risk,
      }));
      setEvents(mapped);
    } catch {
      // Silently fail.
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    fetchEvents();
    const interval = setInterval(fetchEvents, 30000);
    return () => clearInterval(interval);
  }, [filter, fetchEvents]);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-500" />
          AI Insights Feed
        </h3>
        <div className="flex items-center gap-2">
          <Filter className="w-3 h-3 text-slate-400" />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-600"
          >
            <option value="all">All Activity</option>
            <option value="push">Pushes</option>
            <option value="merge_request">Pull Requests</option>
          </select>
        </div>
      </div>

      <div className="divide-y divide-slate-100 max-h-[400px] overflow-y-auto">
        {loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            Loading events...
          </div>
        )}

        {!loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            <Activity className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No recent activity. Sync a GitLab group to see live data.
          </div>
        )}

        {events.map((event, i) => {
          const Icon = EVENT_ICONS[event.type] || Activity;
          return (
            <div
              key={i}
              onClick={() => setSelectedEvent(event)}
              className="px-6 py-4 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 p-1.5 rounded-lg bg-indigo-50">
                  <Icon className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-800 truncate">{event.summary}</p>
                    {event.dependencies_changed && (
                      <span className="flex-shrink-0 px-1.5 py-0.5 bg-amber-100 text-amber-700 text-[9px] font-bold uppercase rounded">
                        <Package className="w-3 h-3 inline mr-0.5" />DEP
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                    <span className="font-medium text-slate-500">{event.actor}</span>
                    <span>•</span>
                    <span>{event.repo}</span>
                    {event.branch && (
                      <>
                        <span>•</span>
                        <span>{event.branch}</span>
                      </>
                    )}
                    <span>•</span>
                    <Clock className="w-3 h-3" />
                    <span>{timeAgo(event.timestamp)}</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {selectedEvent && <EventDetailModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />}
    </div>
  );
};

export default InsightsFeed;
