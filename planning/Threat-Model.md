import React, { useState, useEffect } from 'react';
import {
  Shield,
  ShieldAlert,
  ShieldCheck,
  Loader2,
  Plus,
  ChevronRight,
  AlertTriangle,
  Eye,
  Trash2,
  TreePine,
  Wrench,
  X,
} from 'lucide-react';
import api from '../../services/api';

const SEVERITY_COLORS = {
  critical: 'bg-red-500/10 text-red-500 border-red-500/20',
  high: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
  medium: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
  low: 'bg-green-500/10 text-green-500 border-green-500/20',
};

const STRIDE_COLORS = {
  S: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
  T: 'bg-red-500/10 text-red-400 border-red-500/30',
  R: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  I: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
  D: 'bg-orange-500/10 text-orange-400 border-orange-500/30',
  E: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
};

const STRIDE_LABELS = {
  S: 'Spoofing',
  T: 'Tampering',
  R: 'Repudiation',
  I: 'Info Disclosure',
  D: 'Denial of Service',
  E: 'Elevation of Privilege',
};

/* ------------------------------------------------------------------ */
/*  New Threat Model Form (modal)                                      */
/* ------------------------------------------------------------------ */
const NewModelModal = ({ open, onClose, onCreated }) => {
  const [form, setForm] = useState({
    app_name: '',
    app_description: '',
    app_type: 'web',
    auth_methods: '',
    data_sensitivity: 'medium',
    internet_facing: true,
    components: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const payload = {
        ...form,
        auth_methods: form.auth_methods ? form.auth_methods.split(',').map((s) => s.trim()) : [],
        components: form.components ? form.components.split(',').map((s) => s.trim()) : [],
      };
      const res = await api.post('/api/v1/threats/generate', payload);
      if (res.data?.error) {
        setError(res.data.error);
      } else {
        onCreated(res.data);
        onClose();
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Generation failed');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-500" /> New Threat Model
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-sm text-red-600 dark:text-red-400">{error}</div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Application Name</label>
            <input
              required
              value={form.app_name}
              onChange={(e) => setForm({ ...form, app_name: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="e.g. Meticura Dashboard"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
            <textarea
              required
              rows={3}
              value={form.app_description}
              onChange={(e) => setForm({ ...form, app_description: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none resize-none"
              placeholder="Describe the application, its purpose, and key functionality..."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">App Type</label>
              <select
                value={form.app_type}
                onChange={(e) => setForm({ ...form, app_type: e.target.value })}
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="web">Web Application</option>
                <option value="api">API / Backend</option>
                <option value="mobile">Mobile App</option>
                <option value="desktop">Desktop App</option>
                <option value="microservice">Microservice</option>
                <option value="iot">IoT Device</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Data Sensitivity</label>
              <select
                value={form.data_sensitivity}
                onChange={(e) => setForm({ ...form, data_sensitivity: e.target.value })}
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical / PII</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Auth Methods (comma-separated)</label>
            <input
              value={form.auth_methods}
              onChange={(e) => setForm({ ...form, auth_methods: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="e.g. JWT, OAuth2, API Keys"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Key Components (comma-separated)</label>
            <input
              value={form.components}
              onChange={(e) => setForm({ ...form, components: e.target.value })}
              className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              placeholder="e.g. REST API, PostgreSQL, React SPA, WebSocket"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.internet_facing}
              onChange={(e) => setForm({ ...form, internet_facing: e.target.checked })}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Internet-facing application
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Analyzing with AI...
              </>
            ) : (
              <>
                <Shield className="w-4 h-4" /> Generate Threat Model
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Threat Detail View                                                 */
/* ------------------------------------------------------------------ */
const ThreatDetailView = ({ model, onBack, onGenerateTree, onGenerateMitigations, treeLoading, mitigationLoading }) => {
  const [attackTree, setAttackTree] = useState(null);
  const [mitigations, setMitigations] = useState(null);

  const threats = model?.threats || [];

  const handleTree = async (threat) => {
    const tree = await onGenerateTree(threat);
    if (tree && !tree.error) setAttackTree(tree);
  };

  const handleMitigations = async () => {
    const mits = await onGenerateMitigations(threats);
    if (mits && !mits.error) setMitigations(mits);
  };

  const severityCounts = threats.reduce((acc, t) => {
    acc[t.severity] = (acc[t.severity] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          onClick={onBack}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 transition-colors"
        >
          ←
        </button>
        <div className="flex-1">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{model.app_name}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {model.app_type} · {model.data_sensitivity} sensitivity · {threats.length} threats identified
          </p>
        </div>
        <button
          onClick={handleMitigations}
          disabled={mitigationLoading}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
        >
          {mitigationLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
          Generate Mitigations
        </button>
      </div>

      {/* Summary */}
      {model.summary && (
        <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800 rounded-xl p-4">
          <p className="text-sm text-indigo-800 dark:text-indigo-300">{model.summary}</p>
        </div>
      )}

      {/* Severity overview */}
      <div className="flex gap-3">
        {['critical', 'high', 'medium', 'low'].map((sev) => (
          <div key={sev} className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${SEVERITY_COLORS[sev]}`}>
            {(sev.charAt(0).toUpperCase() + sev.slice(1))}: {severityCounts[sev] || 0}
          </div>
        ))}
      </div>

      {/* Threats list */}
      <div className="space-y-3">
        {threats.map((threat, i) => (
          <div
            key={i}
            className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${STRIDE_COLORS[threat.stride_category] || 'bg-slate-100 text-slate-500'}`}>
                    {threat.stride_category} · {STRIDE_LABELS[threat.stride_category] || threat.category_name}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${SEVERITY_COLORS[threat.severity] || SEVERITY_COLORS.medium}`}>
                    {threat.severity}
                  </span>
                </div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{threat.title}</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{threat.description}</p>
                {threat.affected_component && (
                  <p className="text-[11px] text-slate-400 mt-1">Component: {threat.affected_component}</p>
                )}
                {threat.mitigation && (
                  <div className="mt-2 p-2 bg-emerald-50 dark:bg-emerald-900/10 rounded-lg">
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      <span className="font-semibold">Mitigation:</span> {threat.mitigation}
                    </p>
                  </div>
                )}
              </div>
              <button
                onClick={() => handleTree(threat)}
                disabled={treeLoading}
                className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors"
                title="Generate Attack Tree"
              >
                {treeLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <TreePine className="w-3 h-3" />}
                Attack Tree
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Attack Tree Result */}
      {attackTree && (
        <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <TreePine className="w-4 h-4 text-green-500" /> Attack Tree: {attackTree.threat}
            </h3>
            <button onClick={() => setAttackTree(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">Root goal: {attackTree.root_goal}</p>
          <div className="space-y-2">
            {(attackTree.nodes || []).map((node) => (
              <div
                key={node.id}
                className="flex items-start gap-2 ml-4 pl-3 border-l-2 border-slate-200 dark:border-slate-600"
                style={{ marginLeft: `${(parseInt(node.parent_id || '0') || 0) * 16 + 16}px` }}
              >
                <span className="text-[10px] font-bold text-indigo-500 mt-0.5">{node.type}</span>
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{node.label}</p>
                  <p className="text-xs text-slate-500">{node.description}</p>
                  <div className="flex gap-2 mt-0.5">
                    <span className="text-[10px] text-slate-400">Likelihood: {node.likelihood}</span>
                    <span className="text-[10px] text-slate-400">Impact: {node.impact}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mitigations Result */}
      {mitigations && (
        <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Wrench className="w-4 h-4 text-emerald-500" /> Detailed Mitigations
            </h3>
            <button onClick={() => setMitigations(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </div>
          {(mitigations.mitigations || []).map((mit, i) => (
            <div key={i} className="mb-4 last:mb-0">
              <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                <span className={`inline-block mr-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold border ${STRIDE_COLORS[mit.stride_category] || ''}`}>
                  {mit.stride_category}
                </span>
                {mit.threat_title}
              </h4>
              <div className="space-y-1.5 ml-4">
                {(mit.controls || []).map((ctrl, j) => (
                  <div key={j} className="flex items-start gap-2">
                    <ShieldCheck className="w-3 h-3 text-emerald-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300">{ctrl.control}</p>
                      <p className="text-[11px] text-slate-500">{ctrl.implementation}</p>
                      <div className="flex gap-2 mt-0.5">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${SEVERITY_COLORS[ctrl.priority] || ''}`}>{ctrl.priority}</span>
                        <span className="text-[10px] text-slate-400">Effort: {ctrl.effort}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {mitigations.general_recommendations && (
            <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700">
              <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">General Recommendations</h4>
              <ul className="space-y-1">
                {mitigations.general_recommendations.map((rec, i) => (
                  <li key={i} className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-1.5">
                    <span className="text-indigo-500 mt-0.5">•</span> {rec}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */
const ThreatModeling = () => {
  const [models, setModels] = useState([]);
  const [selected, setSelected] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [loading, setLoading] = useState(true);
  const [treeLoading, setTreeLoading] = useState(false);
  const [mitigationLoading, setMitigationLoading] = useState(false);

  const fetchModels = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/v1/threats/');
      setModels(res.data?.threat_models || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchModels();
  }, []);

  const viewModel = async (id) => {
    try {
      const res = await api.get(`/api/v1/threats/${id}`);
      setSelected(res.data);
    } catch {
      // ignore
    }
  };

  const deleteModel = async (id) => {
    try {
      await api.delete(`/api/v1/threats/${id}`);
      setModels(models.filter((m) => m.id !== id));
      if (selected?.id === id) setSelected(null);
    } catch {
      // ignore
    }
  };

  const handleCreated = (model) => {
    setModels([model, ...models]);
    setSelected(model);
  };

  const handleGenerateTree = async (threat) => {
    if (!selected) return null;
    setTreeLoading(true);
    try {
      const res = await api.post('/api/v1/threats/attack-tree', {
        app_name: selected.app_name,
        app_description: selected.summary || '',
        threat_title: threat.title,
        stride_category: threat.stride_category,
      });
      return res.data;
    } catch {
      return null;
    } finally {
      setTreeLoading(false);
    }
  };

  const handleGenerateMitigations = async (threats) => {
    if (!selected) return null;
    setMitigationLoading(true);
    try {
      const simplified = threats.map((t) => ({
        title: t.title,
        stride_category: t.stride_category,
        severity: t.severity,
        description: t.description,
      }));
      const res = await api.post('/api/v1/threats/mitigations', {
        app_name: selected.app_name,
        app_description: selected.summary || '',
        threats: simplified,
      });
      return res.data;
    } catch {
      return null;
    } finally {
      setMitigationLoading(false);
    }
  };

  if (selected) {
    return (
      <ThreatDetailView
        model={selected}
        onBack={() => setSelected(null)}
        onGenerateTree={handleGenerateTree}
        onGenerateMitigations={handleGenerateMitigations}
        treeLoading={treeLoading}
        mitigationLoading={mitigationLoading}
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Threat Modeling</h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1">AI-powered STRIDE threat analysis for your applications</p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold transition-colors"
        >
          <Plus className="w-4 h-4" /> New Analysis
        </button>
      </header>

      {/* STRIDE reference cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {Object.entries(STRIDE_LABELS).map(([key, label]) => (
          <div key={key} className={`rounded-xl border p-3 ${STRIDE_COLORS[key]}`}>
            <span className="text-lg font-black">{key}</span>
            <p className="text-xs font-medium mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Models list */}
      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        </div>
      ) : models.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl">
          <Shield className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-slate-500 dark:text-slate-400 font-medium">No threat models yet</p>
          <p className="text-sm text-slate-400 dark:text-slate-500 mt-1">Create your first STRIDE analysis to get started</p>
        </div>
      ) : (
        <div className="space-y-3">
          {models.map((model) => (
            <div
              key={model.id}
              className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors group"
            >
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0 cursor-pointer" onClick={() => viewModel(model.id)}>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{model.app_name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{model.summary}</p>
                  <div className="flex items-center gap-2 mt-1.5">
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full">{model.app_type}</span>
                    <span className="text-[10px] bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full">{model.data_sensitivity}</span>
                    <span className="text-[10px] text-slate-400">{model.created_at ? new Date(model.created_at).toLocaleDateString() : ''}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => viewModel(model.id)}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-400"
                    title="View"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => deleteModel(model.id)}
                    className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg text-slate-400 hover:text-red-500"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <ChevronRight className="w-4 h-4 text-slate-300" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <NewModelModal open={showNew} onClose={() => setShowNew(false)} onCreated={handleCreated} />
    </div>
  );
};

export default ThreatModeling;
make the backend and make sure proper 