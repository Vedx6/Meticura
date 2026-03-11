import React, { useEffect, useMemo, useState } from 'react';
import { Brain, FileCode, Loader2, GitlabIcon as Gitlab, AlertTriangle, Shield, Users, Code2 } from 'lucide-react';
import api from '../../services/api';

const RISK_COLORS = {
  high: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', bar: 'bg-red-500' },
  medium: { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', bar: 'bg-amber-500' },
  low: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', bar: 'bg-emerald-500' },
};

const KnowledgeMap = () => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterDev, setFilterDev] = useState('');
  const [tab, setTab] = useState('expertise'); // 'expertise' or 'gitlab'
  const [gitlabStats, setGitlabStats] = useState(null);
  const [gitlabLoading, setGitlabLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const fetchKnowledge = async () => {
    setLoading(true);
    try {
      const response = await api.get('/api/v1/knowledge/', {
        params: filterDev ? { developer: filterDev } : {},
      });
      setEntries(response.data || []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKnowledge();
  }, [filterDev]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await api.post('/api/v1/knowledge/sync');
      await fetchKnowledge();
    } catch {
      // ignore
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (tab === 'gitlab' && !gitlabStats) {
      const fetchGitlabStats = async () => {
        setGitlabLoading(true);
        try {
          const res = await api.get('/api/v1/knowledge/gitlab-stats');
          setGitlabStats(res.data);
        } catch {
          setGitlabStats({ profiles: [], project_stats: [] });
        } finally {
          setGitlabLoading(false);
        }
      };
      fetchGitlabStats();
    }
  }, [tab]);

  const grouped = useMemo(() => {
    return entries.reduce((acc, entry) => {
      const developer = entry.developer || 'Unknown';
      if (!acc[developer]) {
        acc[developer] = [];
      }
      acc[developer].push(entry);
      return acc;
    }, {});
  }, [entries]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <Brain className="w-7 h-7 text-indigo-500" />
          Knowledge Map
        </h2>
        <div className="flex items-center gap-3">
          <div className="flex gap-1 bg-slate-100 rounded-lg p-0.5">
            <button onClick={() => setTab('expertise')} className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors ${tab === 'expertise' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              <FileCode className="w-3 h-3 inline mr-1" />Expertise
            </button>
            <button onClick={() => setTab('gitlab')} className={`text-xs px-3 py-1.5 rounded-md font-medium transition-colors ${tab === 'gitlab' ? 'bg-white text-orange-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
              <Gitlab className="w-3 h-3 inline mr-1" />GitLab Risk
            </button>
          </div>
          {tab === 'expertise' && (
            <input
              type="text"
              placeholder="Filter by developer..."
              value={filterDev}
              onChange={(event) => setFilterDev(event.target.value)}
              className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 w-full sm:w-72"
            />
          )}
        </div>
      </div>

      {tab === 'expertise' ? (
        <>
          {Object.keys(grouped).length === 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-3">
              <p className="text-sm text-slate-500">No expertise entries yet.</p>
              <button
                onClick={handleSync}
                disabled={syncing}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              >
                {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {syncing ? 'Syncing from GitLab…' : 'Sync from GitLab'}
              </button>
            </div>
          )}

          {Object.entries(grouped).map(([developer, files]) => {
            const tech = [...new Set(files.flatMap((item) => item.tech_stack || []))].join(', ');

            return (
              <div key={developer} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-sm font-black">
                    {developer[0]}
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-800">{developer}</h3>
                    <p className="text-xs text-slate-400">{files.length} files{tech ? ` - ${tech}` : ''}</p>
                  </div>
                </div>

                <table className="w-full text-left">
                  <thead>
                    <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
                      <th className="px-6 py-3">File</th>
                      <th className="px-6 py-3">Commits</th>
                      <th className="px-6 py-3">Expertise</th>
                      <th className="px-6 py-3">Tech</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {files.slice(0, 10).map((file, index) => (
                      <tr key={`${developer}-${index}`} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2 text-sm text-slate-700">
                            <FileCode className="w-4 h-4 text-slate-400 flex-shrink-0" />
                            <span className="truncate max-w-[250px]">{file.file_path}</span>
                          </div>
                        </td>
                        <td className="px-6 py-3 text-sm text-slate-600">{file.commit_count}</td>
                        <td className="px-6 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-20 bg-slate-100 rounded-full h-2">
                              <div
                                className="bg-indigo-500 rounded-full h-2"
                                style={{ width: `${Math.min((file.expertise_score || 0) * 100, 100)}%` }}
                              />
                            </div>
                            <span className="text-xs text-slate-500">
                              {((file.expertise_score || 0) * 100).toFixed(0)}%
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-3">
                          <div className="flex gap-1 flex-wrap">
                            {(file.tech_stack || []).map((stackName, stackIndex) => (
                              <span
                                key={`${developer}-${index}-${stackIndex}`}
                                className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold rounded"
                              >
                                {stackName}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </>
      ) : (
        /* GitLab Risk Profiles Tab */
        gitlabLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
          </div>
        ) : (
          <div className="space-y-6">
            {/* ML Risk Profiles */}
            <div>
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
                <Shield className="w-5 h-5 text-indigo-500" />
                Developer Risk Profiles
                <span className="text-xs font-normal text-slate-400 ml-2">ML-predicted from recent GitLab MRs</span>
              </h3>

              {(!gitlabStats?.profiles || gitlabStats.profiles.length === 0) ? (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-sm text-slate-500 text-center">
                  <Gitlab className="w-8 h-8 mx-auto mb-2 opacity-40" />
                  No GitLab risk profiles available. Ensure team members have GitLab usernames set.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {gitlabStats.profiles.map((profile) => {
                    const risk = profile.risk_level || 'low';
                    const colors = RISK_COLORS[risk] || RISK_COLORS.low;
                    return (
                      <div key={profile.gitlab_username} className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${colors.border}`}>
                        <div className="px-5 py-4 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-sm font-black">
                            {(profile.full_name || profile.gitlab_username)[0].toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-slate-800 truncate">{profile.full_name || profile.gitlab_username}</h4>
                            <p className="text-[10px] text-slate-400">@{profile.gitlab_username} · {profile.open_mr_count || 0} open MRs</p>
                          </div>
                          <div className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${colors.bg} ${colors.text}`}>
                            {risk === 'high' && <AlertTriangle className="w-3 h-3 inline mr-0.5" />}
                            {risk}
                          </div>
                        </div>
                        <div className="px-5 pb-4">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-[10px] text-slate-400">Avg Risk</span>
                            <span className="text-xs font-bold text-slate-600">{((profile.avg_risk || 0) * 100).toFixed(0)}%</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-2">
                            <div className={`${colors.bar} rounded-full h-2 transition-all`} style={{ width: `${Math.min((profile.avg_risk || 0) * 100, 100)}%` }} />
                          </div>
                          {profile.max_risk > 0 && (
                            <p className="text-[9px] text-slate-400 mt-1">Max risk: {(profile.max_risk * 100).toFixed(0)}%</p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Project Stats */}
            {gitlabStats?.project_stats?.length > 0 && (
              <div>
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2 mb-4">
                  <Code2 className="w-5 h-5 text-orange-500" />
                  Project Overview
                </h3>
                <div className="grid gap-4 md:grid-cols-2">
                  {gitlabStats.project_stats.map((proj) => (
                    <div key={proj.project_id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-bold text-slate-800">{proj.project_name}</h4>
                        {proj.web_url && (
                          <a href={proj.web_url} target="_blank" rel="noopener noreferrer" className="text-[10px] text-orange-600 hover:text-orange-800">
                            GitLab &rarr;
                          </a>
                        )}
                      </div>
                      {/* Languages */}
                      {proj.languages && Object.keys(proj.languages).length > 0 && (
                        <div className="mb-3">
                          <p className="text-[10px] text-slate-400 font-bold uppercase mb-1.5">Languages</p>
                          <div className="flex gap-1.5 flex-wrap">
                            {Object.entries(proj.languages).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([lang, pct]) => (
                              <span key={lang} className="text-[9px] bg-orange-50 text-orange-600 px-2 py-0.5 rounded font-medium">
                                {lang} {pct.toFixed(0)}%
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {/* Contributors */}
                      {proj.contributors?.length > 0 && (
                        <div>
                          <p className="text-[10px] text-slate-400 font-bold uppercase mb-1.5 flex items-center gap-1">
                            <Users className="w-3 h-3" /> Contributors
                          </p>
                          <div className="space-y-1">
                            {proj.contributors.slice(0, 5).map((c, i) => (
                              <div key={i} className="flex items-center justify-between text-xs">
                                <span className="text-slate-700">{c.name}</span>
                                <span className="text-slate-400">{c.commits} commits</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
};

export default KnowledgeMap;
