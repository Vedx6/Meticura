import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Loader2,
  Cpu,
  GitBranch,
  FlaskConical,
  Settings2,
  Package,
  FileCode2,
  History,
  Zap,
  Info,
} from 'lucide-react';
import api from '../../services/api';

// ── helpers ──────────────────────────────────────────────────────────────────

const RISK_CONFIG = {
  critical: { bg: 'bg-red-50', border: 'border-red-300', text: 'text-red-700', badge: 'bg-red-100 text-red-700', icon: XCircle },
  high:     { bg: 'bg-orange-50', border: 'border-orange-300', text: 'text-orange-700', badge: 'bg-orange-100 text-orange-700', icon: AlertTriangle },
  medium:   { bg: 'bg-amber-50', border: 'border-amber-200', text: 'text-amber-700', badge: 'bg-amber-100 text-amber-700', icon: AlertTriangle },
  low:      { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', badge: 'bg-green-100 text-green-700', icon: CheckCircle2 },
};

function riskConfig(level) {
  return RISK_CONFIG[(level || 'low').toLowerCase()] || RISK_CONFIG.low;
}

function pct(prob) {
  return `${Math.round((prob || 0) * 100)}%`;
}

// Radial gauge bar
function ProbabilityGauge({ probability }) {
  const p = Math.min(Math.max(probability || 0, 0), 1);
  const angle = p * 180; // half-circle
  const level = p >= 0.7 ? 'critical' : p >= 0.45 ? 'high' : p >= 0.25 ? 'medium' : 'low';
  const colors = {
    critical: '#ef4444',
    high: '#f97316',
    medium: '#f59e0b',
    low: '#22c55e',
  };
  const color = colors[level];
  const cx = 80, cy = 80, r = 60;
  const startAngle = -180;
  const endAngle = startAngle + angle;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startAngle));
  const y1 = cy + r * Math.sin(toRad(startAngle));
  const x2 = cx + r * Math.cos(toRad(endAngle));
  const y2 = cy + r * Math.sin(toRad(endAngle));
  const largeArc = angle > 180 ? 1 : 0;

  return (
    <svg viewBox="0 0 160 100" className="w-40 h-24">
      {/* background track */}
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        stroke="#e2e8f0"
        strokeWidth="12"
        strokeLinecap="round"
      />
      {/* filled arc */}
      {p > 0 && (
        <path
          d={`M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
        />
      )}
      <text x={cx} y={cy + 4} textAnchor="middle" fontSize="22" fontWeight="bold" fill={color}>
        {pct(p)}
      </text>
    </svg>
  );
}

// Signal pill
function Signal({ label, active, icon: Icon, tooltip }) {
  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
        active
          ? 'bg-red-50 border-red-200 text-red-700'
          : 'bg-white/40 border-white/40 text-[#475569]'
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}

// Pipeline status dot
function StatusDot({ status }) {
  const map = {
    success: 'bg-green-500',
    failed:  'bg-red-500',
    canceled:'bg-slate-400',
    running: 'bg-blue-500',
    pending: 'bg-amber-400',
  };
  return (
    <span className={`inline-block w-2.5 h-2.5 rounded-full ${map[status] || 'bg-slate-300'}`} title={status} />
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export default function CICDDashboard() {
  const [projectId, setProjectId] = useState('');
  const [ref, setRef]             = useState('main');
  const [forecast, setForecast]   = useState(null);
  const [history, setHistory]     = useState(null);
  const [modelStatus, setModelStatus] = useState(null);
  const [predictions, setPredictions] = useState([]);
  const [loading, setLoading]     = useState(false);
  const [training, setTraining]   = useState(false);
  const [error, setError]         = useState('');
  const [tab, setTab]             = useState('forecast'); // 'forecast' | 'history' | 'predictions'

  // Load model status on mount
  useEffect(() => {
    api.get('/api/v1/cicd/model/status')
      .then(r => setModelStatus(r.data))
      .catch(() => {});
    api.get('/api/v1/cicd/predictions?limit=20')
      .then(r => setPredictions(r.data.predictions || []))
      .catch(() => {});
  }, []);

  // ── Actions ──────────────────────────────────────────────────────────────

  async function handleAnalyze() {
    if (!projectId.trim()) { setError('Enter a GitLab project ID or namespace/project-name'); return; }
    setError('');
    setLoading(true);
    setForecast(null);
    setHistory(null);
    try {
      const res = await api.post('/api/v1/cicd/analyze', {
        project_id: projectId.trim(),
        ref: ref.trim() || 'main',
        retrain: true,
      });
      setForecast(res.data);
      // Refresh model status after analysis (may have trained or retrained)
      api.get('/api/v1/cicd/model/status').then(r => setModelStatus(r.data)).catch(() => {});
      // Reload predictions list
      const predsRes = await api.get('/api/v1/cicd/predictions?limit=20');
      setPredictions(predsRes.data.predictions || []);
    } catch (err) {
      setError(err.response?.data?.detail || 'Analysis failed. Check project ID and GitLab token.');
    } finally {
      setLoading(false);
    }
  }

  async function handleForecastOnly() {
    if (!projectId.trim()) { setError('Enter a GitLab project ID or namespace/project-name'); return; }
    setError('');
    setLoading(true);
    setForecast(null);
    try {
      const res = await api.get(`/api/v1/cicd/forecast/${projectId.trim()}`, { params: { ref: ref.trim() || 'main' } });
      setForecast(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Forecast failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLoadHistory() {
    if (!projectId.trim()) { setError('Enter a GitLab project ID'); return; }
    setError('');
    setLoading(true);
    setHistory(null);
    try {
      const res = await api.get(
        `/api/v1/cicd/history/${projectId.trim()}?limit=40${ref ? `&ref=${encodeURIComponent(ref)}` : ''}`
      );
      setHistory(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to fetch pipeline history.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRetrain() {
    if (!projectId.trim()) { setError('Enter a GitLab project ID'); return; }
    setError('');
    setTraining(true);
    try {
      const res = await api.post(`/api/v1/cicd/train/${projectId.trim()}`);
      setModelStatus({ trained: true, ...res.data });
    } catch (err) {
      setError(err.response?.data?.detail || 'Training failed.');
    } finally {
      setTraining(false);
    }
  }

  // ── Render ───────────────────────────────────────────────────────────────

  const rc = forecast ? riskConfig(forecast.risk_level) : null;
  const RiskIcon = rc?.icon || CheckCircle2;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-3xl font-extrabold text-[#0F172A] tracking-tight">CI/CD Failure Forecasting</h2>
          <p className="text-[#475569] mt-1">
            Predicts pipeline failure probability from GitLab history + commit-level signals
          </p>
        </div>
        {/* Model status badge */}
        {modelStatus && (
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
            modelStatus.trained
              ? modelStatus.data_source === 'synthetic_baseline'
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-green-50 border-green-200 text-green-700'
              : 'bg-white/40 border-white/40 text-[#475569]'
          }`}>
            <Cpu className="w-3.5 h-3.5" />
            {modelStatus.trained
              ? `ML Model: ${modelStatus.model_type || 'Ensemble'}`
              : 'ML Model: untrained (using heuristic)'}
          </span>
        )}
      </header>

      {/* Input bar */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex flex-wrap gap-3">
          <div className="flex-1 min-w-48">
            <label className="text-xs font-semibold text-[#475569] uppercase tracking-widest mb-1 block">
              GitLab Project ID or namespace/project
            </label>
            <input
              value={projectId}
              onChange={e => setProjectId(e.target.value)}
              placeholder="e.g. 12345 or mygroup/myrepo"
              className="w-full px-4 py-2.5 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm"
            />
          </div>
          <div className="w-36">
            <label className="text-xs font-semibold text-[#475569] uppercase tracking-widest mb-1 block">Branch / Ref</label>
            <input
              value={ref}
              onChange={e => setRef(e.target.value)}
              placeholder="main"
              className="w-full px-4 py-2.5 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleAnalyze}
            disabled={loading || training}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-500 hover:bg-indigo-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-all duration-200 active:scale-[0.97] shadow-sm"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            Full Analysis (train + forecast)
          </button>
          <button
            onClick={handleForecastOnly}
            disabled={loading || training}
            className="flex items-center gap-2 px-5 py-2.5 bg-white/60 border border-white/40 hover:bg-white/80 disabled:opacity-50 text-[#475569] rounded-xl text-sm font-semibold transition-all duration-200"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Quick Forecast
          </button>
          <button
            onClick={() => { setTab('history'); handleLoadHistory(); }}
            disabled={loading || training}
            className="flex items-center gap-2 px-5 py-2.5 bg-white/60 border border-white/40 hover:bg-white/80 disabled:opacity-50 text-[#475569] rounded-xl text-sm font-semibold transition-all duration-200"
          >
            <History className="w-4 h-4" />
            Pipeline History
          </button>
          <button
            onClick={handleRetrain}
            disabled={loading || training}
            className="flex items-center gap-2 px-4 py-2.5 bg-white/60 border border-white/40 hover:bg-white/80 disabled:opacity-50 text-[#475569] rounded-xl text-sm font-medium transition-all duration-200"
          >
            {training ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
            Retrain Model
          </button>
        </div>
        {error && (
          <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
            <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
            {error}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white/40 backdrop-blur-sm rounded-xl p-1 w-fit border border-white/40">
        {['forecast', 'history', 'predictions'].map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 capitalize ${
              tab === t ? 'bg-white/80 text-[#0F172A] shadow-sm' : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/50'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ── Forecast tab ─────────────────────────────────────────────────── */}
      {tab === 'forecast' && (
        <div className="space-y-4">
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
              <span className="text-sm font-medium">Fetching pipelines, commits and training model…</span>
            </div>
          )}

          {forecast && !loading && (
            <>
              {/* Main forecast card */}
              <div className={`rounded-2xl border p-6 ${rc.bg} ${rc.border}`}>
                <div className="flex flex-wrap items-center gap-6">
                  <ProbabilityGauge probability={forecast.failure_probability} />
                  <div className="flex-1 min-w-48 space-y-2">
                    <div className="flex items-center gap-2">
                      <RiskIcon className={`w-5 h-5 ${rc.text}`} />
                      <span className={`text-lg font-bold ${rc.text} capitalize`}>
                        {forecast.risk_level} Risk
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${rc.badge}`}>
                        {forecast.prediction_method === 'ml_ensemble' ? 'ML Ensemble' : 'Heuristic'}
                      </span>
                    </div>
                    <p className="text-[#475569] text-sm">
                      <span className="font-semibold">{pct(forecast.failure_probability)}</span> probability the next pipeline on{' '}
                      <code className="bg-white/60 px-1 rounded text-xs">{forecast.ref}</code> will fail.
                    </p>
                    <div className="flex flex-wrap gap-3 text-xs text-[#475569] pt-1">
                      <span className="inline-flex items-center gap-1"><Package className="w-3 h-3" />{forecast.project_name || forecast.project_id}</span>
                      <span className="inline-flex items-center gap-1"><RefreshCw className="w-3 h-3" />{forecast.pipelines_in_history ?? '—'} pipelines analysed</span>
                      <span className="inline-flex items-center gap-1"><FileCode2 className="w-3 h-3" />{forecast.commits_analyzed ?? '—'} commits scanned</span>
                      {forecast.last_pipeline_status && (
                        <span>Last build: <b className="capitalize">{forecast.last_pipeline_status}</b></span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Commit signals */}
              {forecast.signals && (
                <div className="glass-card p-5">
                  <h3 className="text-sm font-bold text-[#475569] mb-3 flex items-center gap-1.5">
                    <Info className="w-4 h-4 text-indigo-400" />
                    Commit-Level Signals
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    <Signal label="Dependency files changed" active={!!forecast.signals.dep_files_changed}    icon={Package}    tooltip="package.json, requirements.txt, go.mod, etc." />
                    <Signal label="CI/CD config changed"     active={!!forecast.signals.config_files_changed} icon={Settings2}  tooltip=".gitlab-ci.yml, Dockerfile, k8s manifests, etc." />
                    <Signal label="Test files modified"      active={!!forecast.signals.test_files_modified}  icon={FlaskConical} tooltip="Files inside /test/, /spec/, test_*.py, *.spec.ts" />
                    <Signal label="Multi-commit push"        active={forecast.signals.num_commits > 1}        icon={GitBranch}  tooltip={`${forecast.signals.num_commits} commits in this push`} />
                    <Signal label="High churn"               active={(forecast.signals.lines_added + forecast.signals.lines_deleted) > 500} icon={FileCode2} tooltip="Total line churn > 500" />
                  </div>

                  <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Files changed', value: forecast.signals.files_changed ?? '—' },
                      { label: 'Lines added', value: forecast.signals.lines_added ?? '—' },
                      { label: 'Lines deleted', value: forecast.signals.lines_deleted ?? '—' },
                      { label: 'Commits', value: forecast.signals.num_commits ?? '—' },
                      { label: 'Recent failure rate', value: forecast.signals.recent_failure_rate != null ? pct(forecast.signals.recent_failure_rate) : '—' },
                      { label: 'Consecutive failures', value: forecast.signals.consecutive_failures ?? '—' },
                      { label: 'Hrs since success', value: forecast.signals.hours_since_last_success != null ? `${forecast.signals.hours_since_last_success}h` : '—' },
                      { label: 'Avg duration', value: forecast.signals.avg_pipeline_duration_mins != null ? `${forecast.signals.avg_pipeline_duration_mins}m` : '—' },
                    ].map(({ label, value }) => (
                      <div key={label} className="bg-white/40 backdrop-blur-sm rounded-xl p-3 border border-white/30">
                        <p className="text-xs text-[#475569]">{label}</p>
                        <p className="text-base font-bold text-[#0F172A] mt-0.5">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Training result */}
              {forecast.training && Object.keys(forecast.training).length > 0 && !forecast.training.warning && (
                <div className="glass-card p-5">
                  <h3 className="text-sm font-bold text-[#475569] mb-3 flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-indigo-400" />
                    Model Training Results
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Accuracy', value: forecast.training.accuracy != null ? `${(forecast.training.accuracy * 100).toFixed(1)}%` : '—' },
                      { label: 'AUC-ROC', value: forecast.training.auc != null ? forecast.training.auc.toFixed(3) : '—' },
                      { label: 'Training samples', value: forecast.training.samples ?? '—' },
                      { label: 'Training failure rate', value: forecast.training.failure_rate_in_training != null ? pct(forecast.training.failure_rate_in_training) : '—' },
                    ].map(({ label, value }) => (
                      <div key={label} className="bg-white/40 backdrop-blur-sm rounded-xl p-3 border border-white/30">
                        <p className="text-xs text-[#475569]">{label}</p>
                        <p className="text-base font-bold text-[#0F172A] mt-0.5">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {forecast.training?.warning && (
                <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-700">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  {forecast.training.warning}
                </div>
              )}
            </>
          )}

          {!loading && !forecast && (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-[#475569]">
              <Zap className="w-10 h-10 text-[#475569]/30" />
              <p className="text-sm font-medium">Enter a GitLab project ID and click "Full Analysis" to get a forecast.</p>
            </div>
          )}
        </div>
      )}

      {/* ── History tab ─────────────────────────────────────────────────── */}
      {tab === 'history' && (
        <div className="space-y-4">
          {loading && (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
            </div>
          )}
          {history && !loading && (
            <>
              <div className="flex flex-wrap gap-3">
                {[
                  { label: 'Total pipelines', value: history.summary?.total ?? 0 },
                  { label: 'Successful', value: history.summary?.success ?? 0 },
                  { label: 'Failed', value: history.summary?.failed ?? 0 },
                  { label: 'Failure rate', value: history.summary?.failure_rate != null ? pct(history.summary.failure_rate) : '—' },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-white/60 backdrop-blur-md border border-white/40 rounded-xl px-5 py-3 min-w-28">
                    <p className="text-xs text-[#475569]">{label}</p>
                    <p className="text-xl font-bold text-[#0F172A] mt-0.5">{value}</p>
                  </div>
                ))}
              </div>

              <div className="glass-card overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/30 bg-white/30 text-xs font-semibold text-[#475569] uppercase tracking-widest">
                      <th className="px-4 py-3 text-left">Pipeline</th>
                      <th className="px-4 py-3 text-left">Branch</th>
                      <th className="px-4 py-3 text-left">Status</th>
                      <th className="px-4 py-3 text-right">Files</th>
                      <th className="px-4 py-3 text-center">Dep?</th>
                      <th className="px-4 py-3 text-center">Config?</th>
                      <th className="px-4 py-3 text-center">Tests?</th>
                      <th className="px-4 py-3 text-right">Failure rate (prior)</th>
                      <th className="px-4 py-3 text-left">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/30">
                    {(history.pipelines || []).map((p) => (
                      <tr key={p.pipeline_id} className="hover:bg-white/40 transition-all duration-200">
                        <td className="px-4 py-3 font-mono text-xs text-[#475569]">#{p.pipeline_id}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-xs bg-white/50 text-[#475569] px-2 py-0.5 rounded-full">
                            <GitBranch className="w-3 h-3" />{p.ref || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-1.5">
                            <StatusDot status={p.status} />
                            <span className="capitalize text-xs font-medium">{p.status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{p.commit_signals?.files_changed ?? '—'}</td>
                        <td className="px-4 py-3 text-center">{p.commit_signals?.dep_files_changed ? '✓' : '·'}</td>
                        <td className="px-4 py-3 text-center">{p.commit_signals?.config_files_changed ? '✓' : '·'}</td>
                        <td className="px-4 py-3 text-center">{p.commit_signals?.test_files_modified ? '✓' : '·'}</td>
                        <td className="px-4 py-3 text-right text-xs">
                          {p.history_at_run?.recent_failure_rate != null
                            ? pct(p.history_at_run.recent_failure_rate)
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#475569]">
                          {p.created_at ? new Date(p.created_at).toLocaleDateString() : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {(!history.pipelines || history.pipelines.length === 0) && (
                  <p className="text-center py-12 text-[#475569] text-sm">No completed pipelines found for this project.</p>
                )}
              </div>
            </>
          )}
          {!loading && !history && (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-[#475569]">
              <History className="w-10 h-10 text-[#475569]/30" />
              <p className="text-sm font-medium">Enter a project ID and click "Pipeline History".</p>
            </div>
          )}
        </div>
      )}

      {/* ── Predictions tab ──────────────────────────────────────────────── */}
      {tab === 'predictions' && (
        <div className="space-y-3">
          {predictions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 gap-2 text-[#475569]">
              <History className="w-10 h-10 text-[#475569]/30" />
              <p className="text-sm font-medium">No stored predictions yet. Run an analysis to save one.</p>
            </div>
          ) : (
            <div className="glass-card overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/30 bg-white/30 text-xs font-semibold text-[#475569] uppercase tracking-widest">
                    <th className="px-4 py-3 text-left">Project</th>
                    <th className="px-4 py-3 text-left">Branch</th>
                    <th className="px-4 py-3 text-center">Risk</th>
                    <th className="px-4 py-3 text-right">Probability</th>
                    <th className="px-4 py-3 text-center">Method</th>
                    <th className="px-4 py-3 text-right">Accuracy</th>
                    <th className="px-4 py-3 text-left">Forecast Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/30">
                  {predictions.map((pred) => {
                    const rc2 = riskConfig(pred.risk_level);
                    return (
                      <tr key={pred.id} className="hover:bg-white/40 transition-all duration-200">
                        <td className="px-4 py-3 font-medium text-[#475569]">{pred.project_name || pred.project_id}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center gap-1 text-xs bg-white/50 text-[#475569] px-2 py-0.5 rounded-full">
                            <GitBranch className="w-3 h-3" />{pred.ref || '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${rc2.badge}`}>
                            {pred.risk_level}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold">{pct(pred.failure_probability)}</td>
                        <td className="px-4 py-3 text-center text-xs text-[#475569] capitalize">
                          {(pred.prediction_method || '').replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-[#475569]">
                          {pred.model_accuracy != null ? `${(pred.model_accuracy * 100).toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#475569]">
                          {pred.forecast_for ? new Date(pred.forecast_for).toLocaleString() : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
