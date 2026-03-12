import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  GitPullRequest,
  Info,
  Lightbulb,
  Loader2,
  RefreshCw,
  Shield,
  Users,
  Zap,
} from 'lucide-react';
import api from '../../services/api';

const TYPE_CONFIG = {
  risk: { icon: Shield, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200' },
  workload: { icon: Users, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200' },
  performance: { icon: Zap, color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-200' },
  dependency: { icon: GitPullRequest, color: 'text-purple-600', bg: 'bg-purple-50', border: 'border-purple-200' },
  recommendation: { icon: Lightbulb, color: 'text-green-600', bg: 'bg-green-50', border: 'border-green-200' },
};

const SEVERITY_COLORS = {
  critical: 'bg-red-600',
  warning: 'bg-amber-500',
  info: 'bg-blue-500',
};

const AIInsights = () => {
  const [insights, setInsights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const fetchInsights = useCallback(async () => {
    try {
      const res = await api.get('/api/v1/org/insights');
      setInsights(res.data || []);
    } catch {
      setInsights([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInsights();
  }, [fetchInsights]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.post('/api/v1/org/insights/generate', { force: true });
      if (res.data?.length) {
        setInsights((prev) => [...res.data, ...prev]);
      }
    } catch {
      /* ignore */
    } finally {
      setGenerating(false);
    }
  };

  const handleMarkRead = async (id) => {
    try {
      await api.post(`/api/v1/org/insights/${id}/read`);
      setInsights((prev) => prev.filter((i) => i.id !== id));
    } catch {
      /* ignore */
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
            <Brain className="w-7 h-7 text-indigo-500" />
            AI Insights
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            AI-generated intelligence about your project health, risks, and team performance
          </p>
        </div>
        <button
          onClick={handleGenerate}
          disabled={generating}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-medium transition-all duration-200 disabled:opacity-50 active:scale-[0.97]"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Generate New Insights
        </button>
      </div>

      {insights.length === 0 && (
        <div className="glass-card p-12 text-center">
          <Lightbulb className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <p className="text-slate-500 text-sm">
            No insights yet. Click &ldquo;Generate New Insights&rdquo; to analyze your project data with AI.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {insights.map((insight) => {
          const config = TYPE_CONFIG[insight.insight_type] || TYPE_CONFIG.recommendation;
          const Icon = config.icon;
          const severityColor = SEVERITY_COLORS[insight.severity] || SEVERITY_COLORS.info;
          return (
            <div
              key={insight.id}
              className={`rounded-2xl border ${config.border} ${config.bg} p-5 transition-all duration-200 hover:shadow-md hover:scale-[1.01] backdrop-blur-sm`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-lg bg-white/60`}>
                    <Icon className={`w-4 h-4 ${config.color}`} />
                  </div>
                  <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full text-white ${severityColor}`}>
                    {insight.severity}
                  </span>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    {insight.insight_type}
                  </span>
                </div>
                <button
                  onClick={() => handleMarkRead(insight.id)}
                  className="p-1 hover:bg-white/50 rounded text-slate-400 hover:text-green-600 transition-colors"
                  title="Mark as read"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>

              <h3 className={`text-sm font-bold ${config.color} mb-1`}>{insight.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{insight.summary}</p>

              {insight.details && Object.keys(insight.details).length > 0 && (
                <div className="mt-3 p-2 bg-white/50 rounded-lg">
                  {Object.entries(insight.details).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between text-[10px] py-0.5">
                      <span className="text-slate-500 capitalize">{key.replace(/_/g, ' ')}</span>
                      <span className="font-bold text-slate-700">
                        {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {insight.created_at && (
                <p className="text-[10px] text-slate-400 mt-2">
                  {new Date(insight.created_at).toLocaleString()}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AIInsights;
