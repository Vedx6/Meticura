import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Github,
  Search,
  Star,
  GitFork,
  AlertCircle,
  CheckCircle,
  Loader2,
  MessageSquare,
  GitPullRequest,
  GitCommit,
  GitBranch,
  Users,
  Sparkles,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';
import api from '../../services/api';

const GitHubConnect = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [userData, setUserData] = useState(null);
  const [repos, setRepos] = useState([]);
  const [selectedRepo, setSelectedRepo] = useState(null);
  const [repoSummary, setRepoSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!username.trim()) return;

    setLoading(true);
    setError('');
    setUserData(null);
    setRepos([]);
    setSelectedRepo(null);
    setRepoSummary(null);

    try {
      // Get user profile
      const userRes = await api.get(`/api/v1/github/user/${username.trim()}`);
      setUserData(userRes.data);

      // Get repositories
      const reposRes = await api.get(`/api/v1/github/user/${username.trim()}/repos`, {
        params: { limit: 20 },
      });
      setRepos(reposRes.data);
    } catch (err) {
      const status = err.response?.status;
      if (status === 404) {
        setError(`User "${username}" not found on GitHub. Please check the username and try again.`);
      } else if (status === 403) {
        setError('GitHub API rate limit exceeded. Please try again later or add a GitHub token.');
      } else {
        setError(err.response?.data?.detail || 'Failed to fetch GitHub data');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRepoSelect = async (repo) => {
    setSelectedRepo(repo);
    setRepoSummary(null);
    setSummaryLoading(true);

    try {
      const [owner, repoName] = repo.full_name.split('/');
      const summaryRes = await api.get(`/api/v1/github/repos/${owner}/${repoName}/summary`);
      setRepoSummary(summaryRes.data);
    } catch (err) {
      console.error('Failed to fetch repo summary:', err);
    } finally {
      setSummaryLoading(false);
    }
  };

  const getLanguageColor = (language) => {
    const colors = {
      JavaScript: '#f1e05a',
      TypeScript: '#2b7489',
      Python: '#3572A5',
      Java: '#b07219',
      Go: '#00ADD8',
      Rust: '#dea584',
      Ruby: '#701516',
      PHP: '#4F5D95',
      'C++': '#f34b7d',
      C: '#555555',
      'C#': '#178600',
    };
    return colors[language] || '#858585';
  };

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          GitHub Integration
        </h2>
        <p className="text-slate-500 dark:text-slate-400 mt-1 text-lg">
          Connect any GitHub repository and get AI-powered insights
        </p>
      </header>

      {/* Search Form */}
      <div className="bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50 rounded-2xl p-6">
        <form onSubmit={handleSearch} className="flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter GitHub username..."
              className="w-full pl-12 pr-4 py-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !username.trim()}
            className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white font-semibold rounded-xl transition-colors flex items-center gap-2"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Github className="w-5 h-5" />}
            Search
          </button>
        </form>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4 flex items-center gap-3 text-red-600 dark:text-red-400">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          {error}
        </div>
      )}

      {/* User Profile */}
      {userData && (
        <div className="bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50 rounded-2xl p-6">
          <div className="flex items-center gap-4">
            <img
              src={userData.avatar_url}
              alt={userData.login}
              className="w-16 h-16 rounded-full"
            />
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {userData.name || userData.login}
              </h3>
              <p className="text-slate-500 dark:text-slate-400">@{userData.login}</p>
              {userData.bio && (
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{userData.bio}</p>
              )}
            </div>
            <div className="ml-auto flex items-center gap-6">
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-900 dark:text-white">{userData.public_repos}</p>
                <p className="text-xs text-slate-500">Repos</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-900 dark:text-white">{userData.followers}</p>
                <p className="text-xs text-slate-500">Followers</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-slate-900 dark:text-white">{userData.following}</p>
                <p className="text-xs text-slate-500">Following</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Repositories Grid */}
      {repos.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {repos.map((repo) => (
            <div
              key={repo.id}
              onClick={() => handleRepoSelect(repo)}
              className={`bg-white dark:bg-slate-800/40 border rounded-xl p-5 cursor-pointer transition-all hover:shadow-lg hover:border-indigo-300 dark:hover:border-indigo-700 ${
                selectedRepo?.id === repo.id
                  ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                  : 'border-slate-200 dark:border-slate-700/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <h4 className="font-bold text-slate-900 dark:text-white truncate">{repo.name}</h4>
                <ExternalLink className="w-4 h-4 text-slate-400 flex-shrink-0" />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                {repo.description || 'No description'}
              </p>
              <div className="flex items-center gap-4 mt-4">
                {repo.language && (
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: getLanguageColor(repo.language) }}
                    />
                    <span className="text-xs text-slate-500 dark:text-slate-400">{repo.language}</span>
                  </div>
                )}
                <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Star className="w-4 h-4" />
                  <span className="text-xs">{repo.stargazers_count}</span>
                </div>
                <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <GitFork className="w-4 h-4" />
                  <span className="text-xs">{repo.forks_count}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Repository Summary with AI */}
      {selectedRepo && (
        <div className="bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/50 rounded-2xl overflow-hidden">
          <div className="border-b border-slate-200 dark:border-slate-700/50 px-6 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">{selectedRepo.full_name}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">{selectedRepo.description}</p>
              </div>
              <a
                href={selectedRepo.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                Open in GitHub
              </a>
            </div>
          </div>

          <div className="p-6">
            {summaryLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
                <span className="ml-3 text-slate-500">Analyzing with AI...</span>
              </div>
            ) : repoSummary ? (
              <div className="space-y-6">
                {/* Quick Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-1">
                      <GitPullRequest className="w-4 h-4" />
                      <span className="text-xs">Open PRs</span>
                    </div>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">
                      {repoSummary.metrics?.total_prs || 0}
                    </p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-1">
                      <GitCommit className="w-4 h-4" />
                      <span className="text-xs">Recent Commits</span>
                    </div>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">
                      {repoSummary.metrics?.recent_commits_count || 0}
                    </p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-1">
                      <AlertCircle className="w-4 h-4" />
                      <span className="text-xs">Issues</span>
                    </div>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">
                      {repoSummary.metrics?.open_issues_count || 0}
                    </p>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-900 rounded-xl p-4">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 mb-1">
                      <Users className="w-4 h-4" />
                      <span className="text-xs">Contributors</span>
                    </div>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white">
                      {repoSummary.metrics?.contributors_count || 0}
                    </p>
                  </div>
                </div>

                {/* AI Summary */}
                <div className="bg-gradient-to-br from-indigo-50 to-purple-50 dark:from-indigo-900/20 dark:to-purple-900/20 rounded-xl p-6 border border-indigo-200 dark:border-indigo-800/30">
                  <div className="flex items-center gap-2 mb-4">
                    <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                    <h4 className="font-bold text-slate-900 dark:text-white">AI Analysis</h4>
                  </div>
                  <div className="prose dark:prose-invert max-w-none">
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {repoSummary.ai_summary}
                    </p>
                  </div>
                </div>

                {/* Recent Activity */}
                {repoSummary.recent_activity && (
                  <div className="space-y-4">
                    {/* Recent Commits */}
                    {repoSummary.recent_activity.commits?.length > 0 && (
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                          <GitCommit className="w-4 h-4" />
                          Recent Commits
                        </h4>
                        <div className="space-y-2">
                          {repoSummary.recent_activity.commits.slice(0, 5).map((commit, idx) => (
                            <div
                              key={idx}
                              className="bg-slate-50 dark:bg-slate-900 rounded-lg p-3 flex items-start gap-3"
                            >
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                  {commit.message?.split('\n')[0]}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {commit.author} • {new Date(commit.date).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Open PRs */}
                    {repoSummary.recent_activity.open_prs?.length > 0 && (
                      <div>
                        <h4 className="font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                          <GitPullRequest className="w-4 h-4" />
                          Open Pull Requests
                        </h4>
                        <div className="space-y-2">
                          {repoSummary.recent_activity.open_prs.slice(0, 5).map((pr) => (
                            <a
                              key={pr.id}
                              href={pr.html_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block bg-slate-50 dark:bg-slate-900 rounded-lg p-3 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                    {pr.title}
                                  </p>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    #{pr.number} by {pr.user?.login} • {pr.commits} commits
                                  </p>
                                </div>
                                <ExternalLink className="w-4 h-4 text-slate-400 flex-shrink-0" />
                              </div>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-12 text-slate-500">
                <Sparkles className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>Select a repository to get AI insights</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!userData && !loading && !error && (
        <div className="text-center py-16 bg-slate-50 dark:bg-slate-800/20 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700">
          <Github className="w-16 h-16 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Connect GitHub Repository
          </h3>
          <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Enter a GitHub username to analyze their repositories and get AI-powered insights on code quality,
            team velocity, and potential risks.
          </p>
        </div>
      )}
    </div>
  );
};

export default GitHubConnect;