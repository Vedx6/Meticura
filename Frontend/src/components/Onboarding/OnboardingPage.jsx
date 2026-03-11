import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  GitlabIcon as Gitlab,
  Loader2,
  Plus,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import api from '../../services/api';

const STEPS = [
  { id: 1, label: 'Create Organization', icon: Building2 },
  { id: 2, label: 'Add Team Members', icon: Users },
  { id: 3, label: 'Ready to Go', icon: Check },
];

const OnboardingPage = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Step 1 state
  const [orgName, setOrgName] = useState('');
  const [gitlabOrg, setGitlabOrg] = useState('');
  const [orgId, setOrgId] = useState(null);

  // Step 2 state
  const [members, setMembers] = useState([]);
  const [memberForm, setMemberForm] = useState({
    email: '',
    full_name: '',
    gitlab_username: '',
    role: 'member',
    password: '',
  });
  const [ghPreview, setGhPreview] = useState(null);
  const [ghLoading, setGhLoading] = useState(false);

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/org/create', {
        name: orgName.trim(),
        gitlab_org: gitlabOrg.trim() || null,
      });
      setOrgId(res.data.id);
      setStep(2);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Failed to create organization');
    } finally {
      setLoading(false);
    }
  };

  const lookupGitlab = async (username) => {
    if (!username || username.length < 2) {
      setGhPreview(null);
      return;
    }
    setGhLoading(true);
    try {
      const res = await api.get(`/api/v1/org/gitlab/${encodeURIComponent(username)}`);
      setGhPreview(res.data);
    } catch {
      setGhPreview(null);
    } finally {
      setGhLoading(false);
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!memberForm.email || !memberForm.gitlab_username || !memberForm.password) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/api/v1/org/members', memberForm);
      setMembers((prev) => [...prev, res.data]);
      setMemberForm({ email: '', full_name: '', gitlab_username: '', role: 'member', password: '' });
      setGhPreview(null);
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        setError(detail.map((e) => e.msg).join('; '));
      } else {
        setError(typeof detail === 'string' ? detail : 'Failed to add member');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFinish = () => {
    navigate('/');
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/30 to-slate-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl border border-slate-200 w-full max-w-2xl overflow-hidden">
        {/* Header */}
        <div className="px-8 py-6 bg-gradient-to-r from-indigo-600 to-indigo-700 text-white">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-white/20 p-2 rounded-lg">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold">Welcome to Meticura</h1>
          </div>
          <p className="text-indigo-100 text-sm">Set up your organization to get started with AI-powered project intelligence.</p>

          {/* Step indicator */}
          <div className="flex items-center gap-2 mt-6">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              const isActive = step === s.id;
              const isComplete = step > s.id;
              return (
                <React.Fragment key={s.id}>
                  <div
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-white text-indigo-700'
                        : isComplete
                          ? 'bg-white/30 text-white'
                          : 'bg-white/10 text-indigo-200'
                    }`}
                  >
                    {isComplete ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{s.label}</span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div className={`flex-1 h-0.5 rounded ${step > s.id ? 'bg-white/50' : 'bg-white/10'}`} />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="p-8">
          {error && (
            <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">{error}</div>
          )}

          {/* STEP 1: Create Organization */}
          {step === 1 && (
            <form onSubmit={handleCreateOrg} className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-slate-800 mb-1">Create Your Organization</h2>
                <p className="text-sm text-slate-500">This is your team workspace where members and projects live.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Organization Name *</label>
                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g., Acme Engineering"
                  required
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  GitLab Group
                  <span className="text-slate-400 font-normal ml-1">(optional)</span>
                </label>
                <div className="relative">
                  <Gitlab className="absolute left-3 top-3.5 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={gitlabOrg}
                    onChange={(e) => setGitlabOrg(e.target.value)}
                    placeholder="gitlab-group-name"
                    className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !orgName.trim()}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                Create &amp; Continue
              </button>
            </form>
          )}

          {/* STEP 2: Add Team Members */}
          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-slate-800 mb-1">Add Team Members</h2>
                <p className="text-sm text-slate-500">
                  Add your developers with their GitLab accounts. We&apos;ll fetch their skills and contributions.
                </p>
              </div>

              {/* Already added members */}
              {members.length > 0 && (
                <div className="space-y-2">
                  {members.map((m, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-xl">
                      {m.avatar_url ? (
                        <img src={m.avatar_url} alt="" className="w-8 h-8 rounded-full" />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold">
                          {(m.full_name || m.email || '?')[0].toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">{m.full_name || m.email}</p>
                        <p className="text-xs text-slate-500">{m.gitlab_username && `@${m.gitlab_username}`} &middot; {m.role}</p>
                      </div>
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    </div>
                  ))}
                </div>
              )}

              {/* Add member form */}
              <form onSubmit={handleAddMember} className="space-y-3 p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-700 mb-1">
                  <UserPlus className="w-4 h-4 text-indigo-500" />
                  Add a Member
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Full Name"
                    value={memberForm.full_name}
                    onChange={(e) => setMemberForm({ ...memberForm, full_name: e.target.value })}
                    className="px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <input
                    type="email"
                    placeholder="Email *"
                    required
                    value={memberForm.email}
                    onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                    className="px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <Gitlab className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="GitLab Username *"
                      required
                      value={memberForm.gitlab_username}
                      onChange={(e) => {
                        setMemberForm({ ...memberForm, gitlab_username: e.target.value });
                      }}
                      onBlur={() => lookupGitlab(memberForm.gitlab_username)}
                      className="w-full pl-10 pr-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <select
                    value={memberForm.role}
                    onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                    className="px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="member">Member</option>
                    <option value="manager">Manager</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>

                <input
                  type="password"
                  placeholder="Initial Password *"
                  required
                  minLength={8}
                  value={memberForm.password}
                  onChange={(e) => setMemberForm({ ...memberForm, password: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />

                {/* GitLab preview */}
                {ghLoading && (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-3 h-3 animate-spin" /> Looking up GitLab profile...
                  </div>
                )}
                {ghPreview && (
                  <div className="flex items-center gap-3 p-3 bg-white rounded-lg border border-slate-200">
                    {ghPreview.avatar_url && (
                      <img src={ghPreview.avatar_url} alt="" className="w-10 h-10 rounded-full" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800">{ghPreview.username}</p>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-slate-500">{ghPreview.public_repos} repos</span>
                        <span className="text-xs text-slate-500">{ghPreview.followers} followers</span>
                      </div>
                      {ghPreview.top_languages?.length > 0 && (
                        <div className="flex gap-1 mt-1 flex-wrap">
                          {ghPreview.top_languages.slice(0, 6).map((lang) => (
                            <span key={lang} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold rounded">
                              {lang}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Add Member
                </button>
              </form>

              {/* Continue */}
              <div className="flex justify-between items-center pt-2">
                <button
                  onClick={() => setStep(3)}
                  className="text-sm text-slate-500 hover:text-slate-700 transition-colors"
                >
                  Skip for now
                </button>
                <button
                  onClick={() => setStep(3)}
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm transition-colors flex items-center gap-2"
                >
                  Continue <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: All Done */}
          {step === 3 && (
            <div className="text-center space-y-6 py-4">
              <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto">
                <Check className="w-10 h-10 text-green-600" />
              </div>

              <div>
                <h2 className="text-2xl font-bold text-slate-800 mb-2">You&apos;re All Set!</h2>
                <p className="text-slate-500">
                  Your organization <strong className="text-slate-800">{orgName}</strong> is ready.
                  {members.length > 0 && (
                    <> You&apos;ve added <strong className="text-indigo-600">{members.length} team member{members.length > 1 ? 's' : ''}</strong>.</>
                  )}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="p-4 bg-indigo-50 rounded-xl">
                  <div className="text-2xl font-black text-indigo-600">{members.length + 1}</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Team Members</div>
                </div>
                <div className="p-4 bg-green-50 rounded-xl">
                  <div className="text-2xl font-black text-green-600">
                    {members.filter((m) => m.gitlab_username).length + (gitlabOrg ? 1 : 0)}
                  </div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">GitLab Connected</div>
                </div>
                <div className="p-4 bg-amber-50 rounded-xl">
                  <div className="text-2xl font-black text-amber-600">AI</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Insights Ready</div>
                </div>
              </div>

              <button
                onClick={handleFinish}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-lg transition-colors flex items-center justify-center gap-2"
              >
                Go to Dashboard <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OnboardingPage;
