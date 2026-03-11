import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Brain,
  CheckCircle2,
  Clock,
  FileBarChart,
  GitPullRequest,
  Loader2,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  Minus,
} from 'lucide-react';
import api from '../../services/api';

const RISK_CONFIG = {
  HIGH: { icon: ShieldAlert, color: 'text-red-600', bg: 'bg-red-50', border: 'border-red-200', bar: 'bg-red-500' },
  MEDIUM: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-200', bar: 'bg-amber-500' },
  LOW: { icon: ShieldCheck, color: 'text-emerald-600', bg: 'bg-emerald-50', border: 'border-emerald-200', bar: 'bg-emerald-500' },
};

const TREND_ICON = {
  increasing: TrendingUp,
  decreasing: TrendingDown,
  stable: Minus,
};

const SummaryReport = () => {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiSummary, setAiSummary] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/v1/reports/summary');
      setReport(res.data);
    } catch {
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const generateAiSummary = async () => {
    setAiLoading(true);
    try {
      const res = await api.post('/api/v1/reports/summary/ai');
      setAiSummary(res.data);
    } catch {
      setAiSummary({ summary: 'Could not generate AI summary.', generated_at: new Date().toISOString() });
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="text-center py-20 text-slate-400">
        <FileBarChart className="w-12 h-12 mx-auto mb-3" />
        <p>Could not load report data.</p>
        <button onClick={fetchReport} className="mt-4 text-sm text-indigo-600 hover:text-indigo-800">Try again</button>
      </div>
    );
  }

  const risk = report.risk || {};
  const current = risk.current || {};
  const riskLevel = (current.level || 'LOW').toUpperCase();
  const riskCfg = RISK_CONFIG[riskLevel] || RISK_CONFIG.LOW;
  const RiskIcon = riskCfg.icon;
  const trendKey = risk.trend || 'stable';
  const TrendIcon = TREND_ICON[trendKey] || Minus;

  const wl = report.workload || {};
  const proj = report.projects || {};
  const activity = report.activity || {};
  const insights = report.insights || {};
  const gitlab = report.gitlab || {};
  const ml = report.ml_model || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <FileBarChart className="w-7 h-7 text-indigo-500" />
            Summary Report
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {report.org_name} &middot; Generated {new Date(report.generated_at).toLocaleString()}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchReport} className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-medium text-slate-600 transition-colors">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
          <button
            onClick={generateAiSummary}
            disabled={aiLoading}
            className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-medium transition-colors disabled:opacity-50"
          >
            {aiLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Brain className="w-3.5 h-3.5" />}
            AI Summary
          </button>
        </div>
      </div>

      {/* AI Summary */}
      {aiSummary && (
        <div className="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl border border-indigo-200 p-6">
          <div className="flex items-center gap-2 mb-3">
            <Brain className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-indigo-800">AI Executive Summary</h3>
            <span className="text-[10px] text-indigo-400 ml-auto">
              {new Date(aiSummary.generated_at).toLocaleString()}
            </span>
          </div>
          <div className="prose prose-sm prose-indigo max-w-none text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
            {aiSummary.summary}
          </div>
        </div>
      )}

      {/* Top-level KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Risk Card */}
        <div className={`rounded-2xl border ${riskCfg.border} ${riskCfg.bg} p-4`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Risk Level</span>
            <RiskIcon className={`w-5 h-5 ${riskCfg.color}`} />
          </div>
          <p className={`text-2xl font-black ${riskCfg.color}`}>{riskLevel}</p>
          <div className="flex items-center gap-1 mt-1">
            <TrendIcon className={`w-3 h-3 ${trendKey === 'increasing' ? 'text-red-500' : trendKey === 'decreasing' ? 'text-emerald-500' : 'text-slate-400'}`} />
            <span className="text-[10px] text-slate-500 capitalize">{trendKey}</span>
            {current.score !== undefined && <span className="text-[10px] text-slate-400 ml-1">Score: {current.score}</span>}
          </div>
        </div>

        {/* Team Size */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Team</span>
            <Users className="w-5 h-5 text-blue-500" />
          </div>
          <p className="text-2xl font-black text-slate-800">{report.team_size}</p>
          <p className="text-[10px] text-slate-500 mt-1">
            {gitlab.connected_members || 0} GitLab connected
          </p>
        </div>

        {/* Tasks */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Tasks</span>
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-800">{wl.total_tasks || 0}</p>
          <p className="text-[10px] text-slate-500 mt-1">
            {wl.total_blocked || 0} blocked
          </p>
        </div>

        {/* Open MRs */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Open MRs</span>
            <GitPullRequest className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-2xl font-black text-slate-800">{gitlab.total_open_mrs || 0}</p>
          <p className="text-[10px] text-slate-500 mt-1">
            ML model {ml.trained ? 'active' : 'not trained'}
          </p>
        </div>
      </div>

      {/* Detail sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Details */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
            <Shield className="w-4 h-4 text-indigo-500" /> Risk Overview
          </h3>
          {current.reasons?.length > 0 ? (
            <ul className="space-y-1.5">
              {current.reasons.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 flex-shrink-0" />
                  {typeof r === 'string' ? r : JSON.stringify(r)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">No active risk factors.</p>
          )}
          {risk.history?.length > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100">
              <p className="text-[10px] font-bold uppercase text-slate-400 mb-2">Recent History</p>
              <div className="flex gap-1 items-end h-12">
                {risk.history.slice().reverse().map((h, i) => {
                  const score = h.risk_score || 0;
                  const height = Math.max(4, (score / 100) * 48);
                  const color = score > 60 ? 'bg-red-400' : score > 30 ? 'bg-amber-400' : 'bg-emerald-400';
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center">
                      <div className={`w-full rounded-t ${color}`} style={{ height: `${height}px` }} title={`${score}`} />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Workload Details */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-blue-500" /> Team Workload
          </h3>
          {wl.members?.length > 0 ? (
            <div className="space-y-2.5">
              {wl.members.slice(0, 8).map((m, i) => {
                const util = m.utilization || 0;
                const barColor = util > 80 ? 'bg-red-500' : util > 50 ? 'bg-amber-500' : 'bg-emerald-500';
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-sm text-slate-700 w-28 truncate">{m.member_name}</span>
                    <div className="flex-1 bg-slate-100 rounded-full h-2">
                      <div className={`${barColor} rounded-full h-2 transition-all`} style={{ width: `${Math.min(util, 100)}%` }} />
                    </div>
                    <span className="text-[10px] text-slate-500 w-12 text-right">{m.task_count || 0} tasks</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No workload data available.</p>
          )}
          {wl.avg_utilization > 0 && (
            <p className="text-[10px] text-slate-400 mt-3 pt-2 border-t border-slate-100">
              Avg utilization: {wl.avg_utilization}%
            </p>
          )}
        </div>

        {/* Project Summary */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
            <BarChart3 className="w-4 h-4 text-purple-500" /> Projects &amp; Tasks
          </h3>
          {proj.count > 0 ? (
            <>
              <p className="text-sm text-slate-600 mb-3">{proj.count} project{proj.count !== 1 ? 's' : ''} active</p>
              {Object.keys(proj.task_breakdown || {}).length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(proj.task_breakdown).map(([status, count]) => (
                    <div key={status} className="bg-slate-50 rounded-lg p-2 text-center">
                      <p className="text-lg font-bold text-slate-800">{count}</p>
                      <p className="text-[10px] text-slate-400 capitalize">{status.replace(/_/g, ' ')}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">No projects created yet.</p>
          )}
        </div>

        {/* Insights Summary */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4">
            <Brain className="w-4 h-4 text-orange-500" /> Active Insights
          </h3>
          {insights.unread_count > 0 ? (
            <>
              <p className="text-sm text-slate-600 mb-3">{insights.unread_count} unread insight{insights.unread_count !== 1 ? 's' : ''}</p>
              {Object.keys(insights.by_severity || {}).length > 0 && (
                <div className="flex gap-2 mb-3">
                  {Object.entries(insights.by_severity).map(([sev, count]) => {
                    const sevColor = sev === 'critical' ? 'bg-red-100 text-red-700' : sev === 'warning' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700';
                    return (
                      <span key={sev} className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${sevColor}`}>
                        {count} {sev}
                      </span>
                    );
                  })}
                </div>
              )}
              {insights.recent?.length > 0 && (
                <div className="space-y-2">
                  {insights.recent.map((ins, i) => (
                    <div key={i} className="text-xs text-slate-600 flex items-start gap-2">
                      <span className="text-slate-400">•</span>
                      <span>{ins.title}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">No active insights. Generate some from the AI Insights page.</p>
          )}
        </div>
      </div>

      {/* Activity & GitLab status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-3">
            <Clock className="w-4 h-4 text-slate-500" /> Recent Activity
          </h3>
          {activity.recent_events?.length > 0 ? (
            <div className="space-y-2">
              {activity.recent_events.map((ev, i) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 truncate mr-2">{ev.event_type} — {ev.repository}</span>
                  <span className="text-slate-400 flex-shrink-0">{new Date(ev.created_at).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No recent activity recorded.</p>
          )}
          <p className="text-[10px] text-slate-400 mt-2">{activity.total_events} total events tracked</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-3">
            <GitPullRequest className="w-4 h-4 text-orange-500" /> Integration Status
          </h3>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">GitLab Org</span>
              <span className={`text-xs font-bold ${gitlab.org_connected ? 'text-emerald-600' : 'text-slate-400'}`}>
                {gitlab.org_connected ? 'Connected' : 'Not set'}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Members w/ GitLab</span>
              <span className="text-xs font-bold text-slate-700">{gitlab.connected_members}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">ML Model</span>
              <span className={`text-xs font-bold ${ml.trained ? 'text-emerald-600' : 'text-amber-600'}`}>
                {ml.trained ? 'Trained & Active' : 'Not trained'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SummaryReport;
