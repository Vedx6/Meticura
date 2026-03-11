import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  GitlabIcon as Gitlab,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import api from '../../services/api';

const ROLE_STYLES = {
  admin: 'bg-red-100 text-red-700',
  manager: 'bg-amber-100 text-amber-700',
  member: 'bg-slate-100 text-slate-600',
};

const TeamManagement = () => {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [syncing, setSyncing] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    email: '',
    full_name: '',
    gitlab_username: '',
    role: 'member',
    password: '',
  });
  const [ghPreview, setGhPreview] = useState(null);
  const [ghLoading, setGhLoading] = useState(false);

  const fetchMembers = useCallback(async () => {
    try {
      const res = await api.get('/api/v1/org/members');
      setMembers(res.data || []);
    } catch {
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const lookupGitlab = async (username) => {
    if (!username || username.length < 2 || username.includes('@')) { setGhPreview(null); return; }
    setGhLoading(true);
    try {
      const res = await api.get(`/api/v1/org/gitlab/${encodeURIComponent(username)}`);
      setGhPreview(res.data);
    } catch { setGhPreview(null); }
    finally { setGhLoading(false); }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/api/v1/org/members', form);
      setForm({ email: '', full_name: '', gitlab_username: '', role: 'member', password: '' });
      setGhPreview(null);
      setShowAddForm(false);
      fetchMembers();
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) setError(detail.map((e) => e.msg).join('; '));
      else setError(typeof detail === 'string' ? detail : 'Failed to add member');
    }
  };

  const handleRemove = async (id, name) => {
    if (!window.confirm(`Remove ${name} from the organization?`)) return;
    try {
      await api.delete(`/api/v1/org/members/${id}`);
      fetchMembers();
    } catch {
      window.alert('Failed to remove member');
    }
  };

  const handleSyncGitlab = async (id) => {
    setSyncing(id);
    try {
      await api.post(`/api/v1/org/members/${id}/sync-gitlab`);
      fetchMembers();
    } catch {
      /* ignore */
    } finally {
      setSyncing(null);
    }
  };

  const handleRoleChange = async (id, newRole) => {
    try {
      await api.put(`/api/v1/org/members/${id}`, { role: newRole });
      fetchMembers();
    } catch {
      window.alert('Failed to update role');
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
          <h2 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Users className="w-7 h-7 text-indigo-500" />
            Team Management
          </h2>
          <p className="text-sm text-slate-500 mt-1">{members.length} member{members.length !== 1 ? 's' : ''} in your organization</p>
        </div>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
          {showAddForm ? 'Cancel' : 'Add Member'}
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">{error}</div>
      )}

      {/* Add Member Form */}
      {showAddForm && (
        <form onSubmit={handleAdd} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-700">
            <UserPlus className="w-4 h-4 text-indigo-500" />
            Add New Team Member
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input type="text" placeholder="Full Name" value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <input type="email" placeholder="Email *" required value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <div className="relative">
              <Gitlab className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
              <input type="text" placeholder="e.g., john-doe" required value={form.gitlab_username}
                autoComplete="username"
                onChange={(e) => setForm({ ...form, gitlab_username: e.target.value.replace(/@.*/, '') })}
                onBlur={() => lookupGitlab(form.gitlab_username)}
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              <p className="text-[10px] text-slate-400 mt-1 pl-1">GitLab username — found at gitlab.com/<strong>username</strong></p>
            </div>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
              <option value="member">Member</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <input type="password" placeholder="Initial Password * (min 8 chars, upper+lower+digit)" required minLength={8}
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />

          {ghLoading && <div className="text-xs text-slate-400 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Loading GitLab profile...</div>}
          {ghPreview && (
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              {ghPreview.avatar_url && <img src={ghPreview.avatar_url} alt="" className="w-10 h-10 rounded-full" />}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800">{ghPreview.username}</p>
                <div className="flex gap-3 text-xs text-slate-500 mt-0.5">
                  <span>{ghPreview.public_repos} repos</span>
                  <span>{ghPreview.followers} followers</span>
                  <span>{ghPreview.total_commits} recent commits</span>
                </div>
                {ghPreview.top_languages?.length > 0 && (
                  <div className="flex gap-1 mt-1 flex-wrap">
                    {ghPreview.top_languages.slice(0, 8).map((l) => (
                      <span key={l} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold rounded">{l}</span>
                    ))}
                  </div>
                )}
              </div>
              <Check className="w-5 h-5 text-green-500" />
            </div>
          )}

          <button type="submit"
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm transition-colors flex items-center justify-center gap-2">
            <Plus className="w-4 h-4" /> Add to Team
          </button>
        </form>
      )}

      {/* Members Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr className="bg-slate-50 text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
              <th className="px-6 py-4">Member</th>
              <th className="px-6 py-4">GitLab</th>
              <th className="px-6 py-4">Skills</th>
              <th className="px-6 py-4">Role</th>
              <th className="px-6 py-4 text-center">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {members.map((m) => {
              const ghData = m.gitlab_data || {};
              const langs = ghData.top_languages || [];
              return (
                <tr key={m.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt="" className="w-9 h-9 rounded-full" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-sm font-black">
                          {(m.full_name || m.email || '?')[0].toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-bold text-slate-800">{m.full_name || 'Unnamed'}</p>
                        <p className="text-xs text-slate-400">{m.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    {m.gitlab_username ? (
                      <a href={`https://gitlab.com/${m.gitlab_username}`} target="_blank" rel="noopener noreferrer"
                        className="text-sm text-indigo-600 hover:underline flex items-center gap-1">
                        <Gitlab className="w-3 h-3" /> {m.gitlab_username}
                      </a>
                    ) : (
                      <span className="text-xs text-slate-400">Not connected</span>
                    )}
                    {ghData.public_repos > 0 && (
                      <p className="text-[10px] text-slate-400 mt-0.5">{ghData.public_repos} repos &middot; {ghData.followers || 0} followers</p>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex gap-1 flex-wrap max-w-[200px]">
                      {langs.slice(0, 5).map((l) => (
                        <span key={l} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold rounded">{l}</span>
                      ))}
                      {langs.length === 0 && <span className="text-xs text-slate-400">—</span>}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <select value={m.role || 'member'}
                      onChange={(e) => handleRoleChange(m.id, e.target.value)}
                      className={`text-[10px] font-bold uppercase px-2 py-1 rounded-full border-none cursor-pointer ${ROLE_STYLES[m.role] || ROLE_STYLES.member}`}>
                      <option value="member">Member</option>
                      <option value="manager">Manager</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="px-6 py-4 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={() => handleSyncGitlab(m.id)} title="Sync GitLab"
                        className="p-1.5 hover:bg-indigo-50 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors">
                        {syncing === m.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      </button>
                      <button onClick={() => handleRemove(m.id, m.full_name || m.email)} title="Remove"
                        className="p-1.5 hover:bg-red-50 rounded-lg text-slate-300 hover:text-red-500 transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {members.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-400">
                  No team members yet. Add your first member above.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TeamManagement;
