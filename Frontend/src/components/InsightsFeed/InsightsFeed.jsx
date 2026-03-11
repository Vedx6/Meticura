import React, { useState, useEffect } from 'react';
import { Activity, GitBranch, GitPullRequest, Clock } from 'lucide-react';
import api from '../../services/api';

/**
 * InsightsFeed — Displays live GitHub events feed.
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

  const fetchEvents = async () => {
    try {
      const response = await api.get('/api/v1/events/');
      setEvents(response.data);
    } catch {
      // Silently fail — feed is non-critical
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
    const interval = setInterval(fetchEvents, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-500" />
          AI Insights Feed
        </h3>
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
            No events yet. Connect a GitHub webhook to see live activity.
          </div>
        )}

        {events.map((event, i) => {
          const Icon = EVENT_ICONS[event.type] || Activity;
          return (
            <div key={i} className="px-6 py-4 hover:bg-slate-50 transition-colors">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 p-1.5 rounded-lg bg-indigo-50">
                  <Icon className="w-4 h-4 text-indigo-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">
                    {event.summary}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                    <span className="font-medium text-slate-500">{event.actor}</span>
                    <span>•</span>
                    <span>{event.repo}</span>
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
    </div>
  );
};

export default InsightsFeed;
