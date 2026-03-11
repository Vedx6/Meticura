import React, { useEffect, useState } from 'react';
import { GitPullRequest, RefreshCw } from 'lucide-react';

import api from '../../services/api';
import PRCard from './PRCard';

const PRList = () => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchPRs = async () => {
    try {
      const response = await api.get('/api/v1/events/?event_type=pull_request&limit=20');
      const prEvents = Array.isArray(response.data) ? response.data : [];
      setEvents(prEvents);
    } catch {
      // Non-critical section.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPRs();
    const interval = setInterval(fetchPRs, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <GitPullRequest className="w-5 h-5 text-indigo-500" />
          Pull Request Tracker
        </h3>
        <button onClick={fetchPRs} className="p-1 hover:bg-slate-100 rounded transition-colors text-slate-400">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
        {loading && events.length === 0 && <div className="p-6 text-center text-sm text-slate-400">Loading PRs...</div>}
        {!loading && events.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            <GitPullRequest className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No pull request events yet.
          </div>
        )}
        {events.map((event, i) => (
          <PRCard key={i} event={event} />
        ))}
      </div>
    </div>
  );
};

export default PRList;
