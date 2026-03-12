import React, { useCallback, useEffect, useState } from 'react';
import { GitPullRequest, RefreshCw, Zap } from 'lucide-react';

import api from '../../services/api';
import PriorityQueue from './PriorityQueue';
import PriorityStats from './PriorityStats';
import PriorityDistribution from './PriorityDistribution';
import PriorityTrend from './PriorityTrend';
import BottleneckChart from './BottleneckChart';
import ReallocationPanel from './ReallocationPanel';
import PRDetailModal from './PRDetailModal';

const PRAnalysis = () => {
  const [queue, setQueue] = useState([]);
  const [stats, setStats] = useState(null);
  const [reallocations, setReallocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [selectedPR, setSelectedPR] = useState(null);

  const fetchAll = useCallback(async () => {
    try {
      const [queueRes, statsRes, reallocRes] = await Promise.all([
        api.get('/api/v1/pr-analysis/queue?limit=30'),
        api.get('/api/v1/pr-analysis/stats'),
        api.get('/api/v1/pr-analysis/reallocations'),
      ]);
      setQueue(Array.isArray(queueRes.data) ? queueRes.data : []);
      setStats(statsRes.data || null);
      setReallocations(Array.isArray(reallocRes.data) ? reallocRes.data : []);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  // On first load: if queue is empty, auto-score so live GitLab MRs appear immediately
  useEffect(() => {
    const init = async () => {
      try {
        const queueRes = await api.get('/api/v1/pr-analysis/queue?limit=30');
        const existing = Array.isArray(queueRes.data) ? queueRes.data : [];
        if (existing.length === 0) {
          setScoring(true);
          try { await api.post('/api/v1/pr-analysis/score-all'); } catch { /* silent */ }
          setScoring(false);
        }
      } catch { /* silent */ }
      await fetchAll();
    };
    init();
    const interval = setInterval(fetchAll, 30000);
    return () => clearInterval(interval);
  }, [fetchAll]);

  // WebSocket listener
  useEffect(() => {
    const wsUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000')
      .replace(/^http/, 'ws') + '/ws';
    let ws;
    try {
      ws = new WebSocket(wsUrl);
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          if (msg.type === 'pr_priority_update' || msg.type === 'pr_reallocation_suggestion') {
            fetchAll();
          }
        } catch { /* ignore */ }
      };
    } catch { /* ignore */ }
    return () => { if (ws) ws.close(); };
  }, [fetchAll]);

  const handleScoreAll = async () => {
    setScoring(true);
    try {
      await api.post('/api/v1/pr-analysis/score-all');
      await fetchAll();
    } catch { /* silent */ } finally {
      setScoring(false);
    }
  };

  const handleSelectPR = async (pr) => {
    try {
      const res = await api.get(`/api/v1/pr-analysis/detail/${pr.pr_number}?repository=${encodeURIComponent(pr.repository || '')}`);
      setSelectedPR(res.data);
    } catch {
      setSelectedPR(pr);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-indigo-100 rounded-xl">
            <GitPullRequest className="w-6 h-6 text-indigo-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">PR Priority Analysis</h1>
            <p className="text-sm text-[#475569]">ML-powered priority scoring and reallocation recommendations</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleScoreAll}
            disabled={scoring}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white text-sm font-medium rounded-xl hover:bg-indigo-600 active:scale-[0.97] disabled:opacity-50 transition-all duration-200 shadow-sm"
          >
            <Zap className={`w-4 h-4 ${scoring ? 'animate-pulse' : ''}`} />
            {scoring ? 'Scoring...' : 'Score All PRs'}
          </button>
          <button
            onClick={fetchAll}
            className="p-2 hover:bg-white/60 rounded-xl transition-all duration-200 text-[#475569]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Stats row */}
      <PriorityStats stats={stats} loading={loading} />

      {/* Main grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Priority queue — 2 cols */}
        <div className="lg:col-span-2">
          <PriorityQueue queue={queue} loading={loading} onSelect={handleSelectPR} />
        </div>

        {/* Reallocation panel — 1 col */}
        <div>
          <ReallocationPanel
            suggestions={reallocations}
            onRefresh={fetchAll}
          />
        </div>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <PriorityDistribution stats={stats} />
        <PriorityTrend stats={stats} />
        <BottleneckChart queue={queue} />
      </div>

      {/* Detail modal */}
      {selectedPR && (
        <PRDetailModal
          detail={selectedPR}
          onClose={() => setSelectedPR(null)}
          onRefresh={fetchAll}
        />
      )}
    </div>
  );
};

export default PRAnalysis;
