import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  GitCommit,
  GitMerge,
  TrendingUp,
  FileCode,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import api from '../../services/api';

const COLORS = ['#6366f1', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899'];

const StatCard = ({ icon: Icon, label, value, sub, trend }) => (
  <div className="bg-white rounded-xl border border-slate-200 p-5">
    <div className="flex items-center justify-between">
      <div className="p-2 bg-slate-100 rounded-lg">
        <Icon className="w-5 h-5 text-indigo-600" />
      </div>
      {trend !== undefined && (
        <span className={`flex items-center gap-1 text-xs font-medium ${trend >= 0 ? 'text-green-600' : 'text-red-500'}`}>
          {trend >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
          {Math.abs(trend)}%
        </span>
      )}
    </div>
    <p className="text-2xl font-bold text-slate-900 mt-3">{value}</p>
    <p className="text-sm text-slate-500">{label}</p>
    {sub && <p className="text-xs text-slate-400 mt-0.5">{sub}</p>}
  </div>
);

const AnalyticsDashboard = () => {
  const [overview, setOverview] = useState(null);
  const [commitStats, setCommitStats] = useState(null);
  const [mrStats, setMrStats] = useState(null);
  const [velocity, setVelocity] = useState(null);
  const [churn, setChurn] = useState(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState(30);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [ov, cs, mr, vel, ch] = await Promise.all([
        api.get('/api/v1/analytics/overview').catch(() => ({ data: {} })),
        api.get(`/api/v1/analytics/commits?days=${days}`).catch(() => ({ data: {} })),
        api.get(`/api/v1/analytics/merge-requests?days=${days}`).catch(() => ({ data: {} })),
        api.get(`/api/v1/analytics/velocity?days=${days}`).catch(() => ({ data: {} })),
        api.get(`/api/v1/analytics/churn?days=${days}`).catch(() => ({ data: {} })),
      ]);
      setOverview(ov.data);
      setCommitStats(cs.data);
      setMrStats(mr.data);
      setVelocity(vel.data);
      setChurn(ch.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, [days]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
      </div>
    );
  }

  const topContributors = commitStats?.top_contributors || [];
  const dailyCommits = (commitStats?.daily_trend || []).map(d => ({ date: d.date, count: d.commits }));
  const hotspotFiles = (commitStats?.hotspot_files?.slice(0, 8) || []).map(f => ({ file: f.file, count: f.changes }));
  const mrByAction = mrStats?.by_action || {};
  const mrDaily = (mrStats?.daily_trend || []).map(d => ({ date: d.date, count: d.merge_requests }));
  const churnData = (churn?.daily || []).map(d => ({ date: d.date, added: d.additions, deleted: d.deletions }));
  const velocityData = Array.isArray(velocity) ? velocity : (velocity?.developers || []);

  const mrActionData = Object.entries(mrByAction).map(([name, value]) => ({ name, value }));

  return (
    <div className="space-y-8">
      <header className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Analytics</h2>
          <p className="text-slate-500 mt-1">Commit analysis, merge requests, developer velocity & code churn</p>
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700"
        >
          <option value={7}>Last 7 days</option>
          <option value={14}>Last 14 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </select>
      </header>

      {/* Overview cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={GitCommit} label="Total Commits" value={overview?.commits_30d ?? 0} />
        <StatCard icon={GitMerge} label="Merge Requests" value={overview?.merge_requests_30d ?? 0} />
        <StatCard icon={Users} label="Active Contributors" value={overview?.active_developers ?? 0} />
        <StatCard icon={FileCode} label="Files Changed" value={overview?.files_changed_30d ?? 0} />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily commits */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-4">Commit Trend</h3>
          {dailyCommits.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={dailyCommits}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-400 text-center py-16">No commit data yet</p>
          )}
        </div>

        {/* MR daily trend */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-4">Merge Request Trend</h3>
          {mrDaily.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={mrDaily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="#0ea5e9" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-400 text-center py-16">No MR data yet</p>
          )}
        </div>
      </div>

      {/* Second row: churn + MR breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Code churn */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-1">Code Churn</h3>
          <p className="text-xs text-slate-400 mb-4">Lines added vs deleted</p>
          {churnData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={churnData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="added" fill="#10b981" radius={[4, 4, 0, 0]} name="Added" />
                <Bar dataKey="deleted" fill="#ef4444" radius={[4, 4, 0, 0]} name="Deleted" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-400 text-center py-16">No churn data yet</p>
          )}
        </div>

        {/* MR by action */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-4">MR Actions Breakdown</h3>
          {mrActionData.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={mrActionData} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}>
                  {mrActionData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-slate-400 text-center py-16">No MR actions data yet</p>
          )}
        </div>
      </div>

      {/* Third row: velocity + hotspot files + top contributors */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Developer velocity */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-500" /> Developer Velocity
          </h3>
          {velocityData.length > 0 ? (
            <ul className="space-y-3">
              {velocityData.map((d) => (
                <li key={d.developer} className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{d.developer}</p>
                    <p className="text-xs text-slate-400">{d.commits} commits &middot; {d.commits_per_day?.toFixed(1)}/day</p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-indigo-600">{d.velocity_score?.toFixed(0)}</span>
                    <p className="text-[10px] text-slate-400">velocity</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400 text-center py-8">No velocity data yet</p>
          )}
        </div>

        {/* Hotspot files */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <FileCode className="w-4 h-4 text-amber-500" /> Hotspot Files
          </h3>
          {hotspotFiles.length > 0 ? (
            <ul className="space-y-2">
              {hotspotFiles.map((f, i) => (
                <li key={i} className="flex items-center justify-between">
                  <span className="text-sm text-slate-700 truncate max-w-[180px]" title={f.file}>{f.file}</span>
                  <span className="text-xs font-medium bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full">{f.count} hits</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400 text-center py-8">No hotspot data yet</p>
          )}
        </div>

        {/* Top contributors */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4 text-green-500" /> Top Contributors
          </h3>
          {topContributors.length > 0 ? (
            <ul className="space-y-3">
              {topContributors.map((c) => (
                <li key={c.author} className="flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-800">{c.author}</span>
                  <span className="text-xs font-medium bg-green-50 text-green-600 px-2 py-0.5 rounded-full">{c.commits} commits</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400 text-center py-8">No contributor data yet</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDashboard;
