import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  GitlabIcon as Gitlab,
  Loader2,
  LogIn,
  Plus,
  ShieldAlert,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import api from '../../services/api';

// ─────────────────────────────────────────────────────────────
// Steps:  choose → (join | create-org → connect-gitlab) → add-members → done
// ─────────────────────────────────────────────────────────────

const STEP_META = {
  choose:         { label: 'Choose Path',        icon: Building2 },
  'create-org':   { label: 'Create Org',          icon: Building2 },
  'connect-gitlab': { label: 'Connect GitLab',   icon: Gitlab },
  'add-members':  { label: 'Add Team Members',    icon: Users },
  done:           { label: 'Ready to Go',         icon: Check },
};

const CREATE_STEPS   = ['choose', 'create-org', 'connect-gitlab', 'add-members', 'done'];
const JOIN_STEPS     = ['choose', 'join'];

const OnboardingPage = () => {
  const navigate = useNavigate();
  const [step, setStep]       = useState('choose');
  const [path, setPath]       = useState(null); // 'create' | 'join'
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  // create-org state
  const [orgName, setOrgName]     = useState('');
  const [gitlabOrg, setGitlabOrg] = useState('');
  const [orgId, setOrgId]         = useState(null);
  const [orgSlug, setOrgSlug]     = useState('');

  // join state
  const [joinSlug, setJoinSlug]   = useState('');
  const [joinDenied, setJoinDenied] = useState(false);
  const [joinOrgName, setJoinOrgName] = useState('');

  // gitlab group update state (connect-gitlab step)
  const [gitlabOrgInput, setGitlabOrgInput] = useState('');
  const [gitlabUrlInput, setGitlabUrlInput] = useState('');
  const [gitlabProjectInput, setGitlabProjectInput] = useState('');
  const [gitlabSaved, setGitlabSaved]       = useState(false);

  const [members, setMembers]   = useState([]);
  const [memberForm, setMemberForm] = useState({
    email: '', full_name: '', gitlab_username: '', role: 'member', password: '',
  });
  const [ghPreview, setGhPreview]   = useState(null);
  const [ghLoading, setGhLoading]   = useState(false);

  // ── helpers ─────────────────────────────────────────────────
  const clearError = () => setError('');

  const lookupGitlab = async (username) => {
    if (!username || username.length < 2 || username.includes('@')) { setGhPreview(null); return; }
    setGhLoading(true);
    try {
      const res = await api.get(`/api/v1/org/gitlab/${encodeURIComponent(username)}`);
      setGhPreview(res.data);
    } catch { setGhPreview(null); }
    finally { setGhLoading(false); }
  };

  // ── handlers ────────────────────────────────────────────────
  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    clearError(); setLoading(true);
    try {
      const res = await api.post('/api/v1/org/create', {
        name: orgName.trim(),
        gitlab_org: gitlabOrg.trim() || null,
      });
      setOrgId(res.data.id);
      setOrgSlug(res.data.slug || '');
      setStep('connect-gitlab');
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : 'Failed to create organization');
    } finally { setLoading(false); }
  };

  const handleJoinOrg = async (e) => {
    e.preventDefault();
    if (!joinSlug.trim()) return;
    clearError(); setLoading(true);
    try {
      const res = await api.post('/api/v1/org/join', { slug: joinSlug.trim() });
      setJoinOrgName(res.data.org?.name || joinSlug);
      // Refresh auth context by reloading — the ProtectedRoute will now let through
      navigate('/');
      window.location.reload();
    } catch (err) {
      const status = err.response?.status;
      if (status === 403 || status === 401) {
        setJoinDenied(true);
      } else if (status === 404) {
        setError('Organization not found. Check the slug and try again.');
      } else {
        const d = err.response?.data?.detail;
        setError(typeof d === 'string' ? d : 'Failed to join organization');
      }
    } finally { setLoading(false); }
  };

  const handleSaveGitlabGroup = async (e) => {
    e.preventDefault();
    const val = gitlabOrgInput.trim() || gitlabOrg.trim();
    if (!val) { setStep('add-members'); return; }
    clearError(); setLoading(true);
    try {
      await api.patch('/api/v1/org/gitlab-group', {
        gitlab_org: val,
        gitlab_url: gitlabUrlInput.trim() || null,
        gitlab_project: gitlabProjectInput.trim() || null,
      });
      if (val !== gitlabOrg) setGitlabOrg(val);
      setGitlabSaved(true);
      setTimeout(() => setStep('add-members'), 600);
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : 'Failed to save GitLab group');
    } finally { setLoading(false); }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!memberForm.email || !memberForm.gitlab_username || !memberForm.password) return;
    clearError(); setLoading(true);
    try {
      const res = await api.post('/api/v1/org/members', memberForm);
      setMembers((prev) => [...prev, res.data]);
      setMemberForm({ email: '', full_name: '', gitlab_username: '', role: 'member', password: '' });
      setGhPreview(null);
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(Array.isArray(d) ? d.map((e) => e.msg).join('; ') : (typeof d === 'string' ? d : 'Failed to add member'));
    } finally { setLoading(false); }
  };

  const handleFinish = () => { navigate('/'); window.location.reload(); };

  // ── step indicator (only for create path) ─────────────────
  const stepsForPath = path === 'create' ? CREATE_STEPS : JOIN_STEPS;
  const stepIndex    = stepsForPath.indexOf(step);

  // ── render ──────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="glass-modal w-full max-w-2xl overflow-hidden">

        {/* Header */}
        <div className="px-8 py-6 bg-gradient-to-r from-indigo-500 to-indigo-600 text-white">
          <div className="flex items-center gap-3 mb-4">
            <div className="bg-white/20 p-2 rounded-lg">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-bold">Welcome to Traksha</h1>
          </div>
          <p className="text-indigo-100 text-sm">AI-powered project intelligence for engineering teams.</p>

          {/* Step indicator */}
          {path && (
            <div className="flex items-center gap-2 mt-5">
              {stepsForPath.map((s, i) => {
                const Icon = STEP_META[s]?.icon || Check;
                const isActive   = s === step;
                const isComplete = i < stepIndex;
                return (
                  <React.Fragment key={s}>
                    <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                      isActive ? 'bg-white text-indigo-700' : isComplete ? 'bg-white/30 text-white' : 'bg-white/10 text-indigo-200'
                    }`}>
                      {isComplete ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                      <span className="hidden sm:inline">{STEP_META[s]?.label}</span>
                    </div>
                    {i < stepsForPath.length - 1 && (
                      <div className={`flex-1 h-0.5 rounded ${i < stepIndex ? 'bg-white/50' : 'bg-white/10'}`} />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>

        {/* Body */}
        <div className="p-8">
          {error && (
            <div className="mb-6 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">{error}</div>
          )}

          {/* ── STEP: choose ── */}
          {step === 'choose' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-1">Get Started</h2>
                <p className="text-sm text-[#475569]">Create a new organization or join an existing one.</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => { setPath('create'); setStep('create-org'); }}
                  className="group flex flex-col items-center gap-4 p-6 rounded-2xl border-2 border-white/40 hover:border-indigo-500 hover:bg-indigo-50/60 transition-all text-left"
                >
                  <div className="w-14 h-14 rounded-2xl bg-indigo-100 group-hover:bg-indigo-200 flex items-center justify-center transition-colors">
                    <Building2 className="w-7 h-7 text-indigo-600" />
                  </div>
                  <div>
                    <p className="font-bold text-[#0F172A] text-center">Create Organization</p>
                    <p className="text-xs text-[#475569] text-center mt-1">Set up your team workspace and become admin</p>
                  </div>
                </button>

                <button
                  onClick={() => { setPath('join'); setStep('join'); }}
                  className="group flex flex-col items-center gap-4 p-6 rounded-2xl border-2 border-white/40 hover:border-emerald-500 hover:bg-emerald-50/60 transition-all text-left"
                >
                  <div className="w-14 h-14 rounded-2xl bg-emerald-100 group-hover:bg-emerald-200 flex items-center justify-center transition-colors">
                    <LogIn className="w-7 h-7 text-emerald-600" />
                  </div>
                  <div>
                    <p className="font-bold text-[#0F172A] text-center">Join Organization</p>
                    <p className="text-xs text-[#475569] text-center mt-1">Enter a slug if your admin added you</p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* ── STEP: join ── */}
          {step === 'join' && !joinDenied && (
            <form onSubmit={handleJoinOrg} className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-1">Join Your Organization</h2>
                <p className="text-sm text-[#475569]">Ask your admin for the organization slug (found in settings).</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Organization Slug *</label>
                <input
                  type="text"
                  value={joinSlug}
                  onChange={(e) => setJoinSlug(e.target.value)}
                  placeholder="e.g., acme-engineering"
                  required
                  className="w-full px-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => { setPath(null); setStep('choose'); setError(''); }}
                  className="px-4 py-3 border border-slate-300 text-slate-600 rounded-xl text-sm font-medium hover:bg-slate-50 transition-colors">
                  Back
                </button>
                <button type="submit" disabled={loading || !joinSlug.trim()}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                  Join
                </button>
              </div>
            </form>
          )}

          {/* ── STEP: join → DENIED ── */}
          {step === 'join' && joinDenied && (
            <div className="text-center space-y-5 py-4">
              <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-10 h-10 text-red-500" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-[#0F172A] mb-2">Access Denied</h2>
                <p className="text-[#475569] text-sm">
                  You are not a member of <strong className="text-[#0F172A]">{joinSlug}</strong>.<br />
                  Ask your organization admin to add your email first, then try again.
                </p>
              </div>
              <button onClick={() => { setJoinDenied(false); setJoinSlug(''); clearError(); }}
                className="px-6 py-2.5 border border-white/40 text-[#0F172A] rounded-xl text-sm font-medium hover:bg-white/60 transition-all duration-200">
                Try Again
              </button>
            </div>
          )}

          {/* ── STEP: create-org ── */}
          {step === 'create-org' && (
            <form onSubmit={handleCreateOrg} className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-1">Create Your Organization</h2>
                <p className="text-sm text-[#475569]">This is your team workspace. You will be the admin.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">Organization Name *</label>
                <input type="text" value={orgName} onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g., Acme Engineering" required
                  className="w-full px-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                  GitLab Group <span className="text-[#475569] font-normal ml-1">(optional — add now or later)</span>
                </label>
                <div className="relative">
                  <Gitlab className="absolute left-3 top-3.5 w-4 h-4 text-[#475569]" />
                  <input type="text" value={gitlabOrg} onChange={(e) => setGitlabOrg(e.target.value)}
                    placeholder="gitlab-group-name"
                    className="w-full pl-10 pr-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
              </div>
              <div className="flex gap-3">
                <button type="button" onClick={() => { setPath(null); setStep('choose'); setError(''); }}
                  className="px-4 py-3 border border-white/40 text-[#475569] rounded-xl text-sm font-medium hover:bg-white/60 transition-all duration-200">
                  Back
                </button>
                <button type="submit" disabled={loading || !orgName.trim()}
                  className="flex-1 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  Create &amp; Continue
                </button>
              </div>
            </form>
          )}

          {/* ── STEP: connect-gitlab ── */}
          {step === 'connect-gitlab' && (
            <form onSubmit={handleSaveGitlabGroup} className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-1">Connect GitLab</h2>
                <p className="text-sm text-[#475569]">
                  Traksha fetches commits, MRs, and pipeline data directly from the GitLab API — no webhook setup required.
                </p>
              </div>

              {/* How it works */}
              <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-indigo-700 uppercase tracking-wide">How data is fetched</p>
                <ul className="space-y-1.5">
                  {[
                    'Commits and contributors are pulled from your GitLab group via the API',
                    'Merge requests, pipelines, and build status are synced on demand',
                    'Use the "Sync GitLab" button on the Activity page to pull the latest data anytime',
                  ].map((txt) => (
                    <li key={txt} className="flex items-start gap-2 text-xs text-indigo-700">
                      <Check className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-indigo-500" />
                      {txt}
                    </li>
                  ))}
                </ul>
              </div>

              {/* GitLab group input */}
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                  GitLab Group or Username *
                  <span className="text-[#475569] font-normal ml-1 text-xs">— the namespace that owns your projects</span>
                </label>
                <div className="relative">
                  <Gitlab className="absolute left-3 top-3.5 w-4 h-4 text-[#475569]" />
                  <input
                    type="text"
                    value={gitlabOrgInput || gitlabOrg}
                    onChange={(e) => setGitlabOrgInput(e.target.value)}
                    placeholder="e.g., my-company  or  john-doe"
                    className="w-full pl-10 pr-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <p className="text-xs text-[#475569] mt-1.5">
                  Found in your GitLab URL: <span className="font-mono">gitlab.com/<strong>your-group</strong>/project</span>
                </p>
              </div>

              {/* GitLab instance URL (self-hosted) */}
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                  Specific Repository <span className="text-[#475569] font-normal ml-1 text-xs">— optional, for single-repo or public repos without a token</span>
                </label>
                <input
                  type="text"
                  value={gitlabProjectInput}
                  onChange={(e) => setGitlabProjectInput(e.target.value)}
                  placeholder="e.g., my-app  or  my-group/my-app"
                  className="w-full px-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <p className="text-xs text-[#475569] mt-1.5">
                  If you only want to track one repo, enter its name here. Public repos work without a GitLab token.
                </p>
              </div>

              {/* GitLab instance URL (self-hosted) */}
              <div>
                <label className="block text-sm font-medium text-[#0F172A] mb-1.5">
                  GitLab Instance URL
                  <span className="text-[#475569] font-normal ml-1 text-xs">— leave blank for public gitlab.com</span>
                </label>
                <input
                  type="url"
                  value={gitlabUrlInput}
                  onChange={(e) => setGitlabUrlInput(e.target.value)}
                  placeholder="https://gitlab.company.com"
                  className="w-full px-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <p className="text-xs text-[#475569] mt-1.5">Only needed for self-hosted GitLab instances.</p>
              </div>

              {gitlabSaved && (
                <div className="flex items-center gap-2 text-sm text-green-700 font-medium">
                  <Check className="w-4 h-4 text-green-600" /> Saved — continuing…
                </div>
              )}

              <div className="flex gap-3">
                <button type="button" onClick={() => { setStep('create-org'); clearError(); }}
                  className="px-4 py-3 border border-white/40 text-[#475569] rounded-xl text-sm font-medium hover:bg-white/60 transition-all duration-200">
                  Back
                </button>
                <button type="submit" disabled={loading}
                  className="flex-1 py-3 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                  {loading
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : gitlabSaved ? <Check className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                  {(gitlabOrgInput.trim() || gitlabOrg.trim()) ? 'Save & Continue' : 'Skip for now'}
                </button>
              </div>
            </form>
          )}

          {/* ── STEP: add-members ── */}
          {step === 'add-members' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[#0F172A] mb-1">Add Team Members</h2>
                <p className="text-sm text-[#475569]">Add team members with their GitLab accounts. Assign roles (admin / manager / member).</p>
              </div>

              {members.length > 0 && (
                <div className="space-y-2">
                  {members.map((m, i) => (
                    <div key={i} className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-xl">
                      {m.avatar_url
                        ? <img src={m.avatar_url} alt="" className="w-8 h-8 rounded-full" />
                        : <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold">
                            {(m.full_name || m.email || '?')[0].toUpperCase()}
                          </div>}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#0F172A] truncate">{m.full_name || m.email}</p>
                        <p className="text-xs text-[#475569]">{m.gitlab_username && `@${m.gitlab_username}`} · <span className="capitalize">{m.role}</span></p>
                      </div>
                      <Check className="w-4 h-4 text-green-600 flex-shrink-0" />
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddMember} className="space-y-3 p-4 bg-white/40 backdrop-blur-sm rounded-xl border border-white/40">
                <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A] mb-1">
                  <UserPlus className="w-4 h-4 text-indigo-500" /> Add a Member
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="text" placeholder="Full Name" value={memberForm.full_name}
                    onChange={(e) => setMemberForm({ ...memberForm, full_name: e.target.value })}
                    className="px-3 py-2.5 bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  <input type="email" placeholder="Email *" required value={memberForm.email}
                    onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                    className="px-3 py-2.5 bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="relative">
                    <Gitlab className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                    <input type="text" placeholder="e.g., john-doe" required value={memberForm.gitlab_username}
                      autoComplete="username"
                      onChange={(e) => setMemberForm({ ...memberForm, gitlab_username: e.target.value.replace(/@.*/, '') })}
                      onBlur={() => lookupGitlab(memberForm.gitlab_username)}
                      className="w-full pl-10 pr-3 py-2.5 bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                  </div>
                  <select value={memberForm.role} onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value })}
                    className="px-3 py-2.5 bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                    <option value="member">Member</option>
                    <option value="manager">Manager</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <input type="password" placeholder="Initial Password *" required minLength={8}
                  value={memberForm.password} onChange={(e) => setMemberForm({ ...memberForm, password: e.target.value })}
                  className="w-full px-3 py-2.5 bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />

                {ghLoading && <p className="text-xs text-[#475569] flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Looking up GitLab profile...</p>}
                {ghPreview && (
                  <div className="flex items-center gap-3 p-3 bg-white/60 backdrop-blur-sm rounded-lg border border-white/40">
                    {ghPreview.avatar_url && <img src={ghPreview.avatar_url} alt="" className="w-10 h-10 rounded-full" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[#0F172A]">{ghPreview.username}</p>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-[#475569]">{ghPreview.public_repos} repos</span>
                        <span className="text-xs text-[#475569]">{ghPreview.followers} followers</span>
                      </div>
                      {ghPreview.top_languages?.length > 0 && (
                        <div className="flex gap-1 mt-1 flex-wrap">
                          {ghPreview.top_languages.slice(0, 6).map((lang) => (
                            <span key={lang} className="px-1.5 py-0.5 bg-indigo-50 text-indigo-600 text-[9px] font-bold rounded">{lang}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button type="submit" disabled={loading}
                  className="w-full py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg font-bold text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  Add Member
                </button>
              </form>

              <div className="flex justify-between items-center pt-1">
                <button onClick={() => setStep('connect-gitlab')}
                  className="text-sm text-[#475569] hover:text-[#0F172A] transition-colors">← Back</button>
                <button onClick={() => setStep('done')}
                  className="px-6 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-bold text-sm transition-colors flex items-center gap-2">
                  {members.length > 0 ? 'Continue' : 'Skip for now'} <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ── STEP: done ── */}
          {step === 'done' && (
            <div className="text-center space-y-6 py-4">
              <div className="w-20 h-20 rounded-full bg-green-100 flex items-center justify-center mx-auto">
                <Check className="w-10 h-10 text-green-600" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-[#0F172A] mb-2">You&apos;re All Set!</h2>
                <p className="text-[#475569]">
                  <strong className="text-[#0F172A]">{orgName}</strong> is ready.
                  {members.length > 0 && (
                    <> You&apos;ve added <strong className="text-indigo-600">{members.length} member{members.length > 1 ? 's' : ''}</strong>.</>
                  )}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="p-4 bg-indigo-50 rounded-xl">
                  <div className="text-2xl font-black text-indigo-600">{members.length + 1}</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#475569] mt-1">Team Members</div>
                </div>
                <div className="p-4 bg-green-50 rounded-xl">
                  <div className="text-2xl font-black text-green-600">{gitlabOrg ? '✓' : '–'}</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#475569] mt-1">GitLab Connected</div>
                </div>
                <div className="p-4 bg-amber-50 rounded-xl">
                  <div className="text-2xl font-black text-amber-600">AI</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#475569] mt-1">Insights Ready</div>
                </div>
              </div>
              <button onClick={handleFinish}
                className="w-full py-3.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-bold text-lg transition-colors flex items-center justify-center gap-2">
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
