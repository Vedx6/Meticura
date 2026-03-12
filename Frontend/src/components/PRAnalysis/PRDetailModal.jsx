import React from 'react';
import { X, BarChart3, Clock, FileText, GitBranch, User, AlertTriangle, Zap } from 'lucide-react';

import api from '../../services/api';

const BADGE_STYLES = {
  URGENT: 'bg-red-100 text-red-700',
  'REVIEW SOON': 'bg-amber-100 text-amber-700',
  NORMAL: 'bg-blue-100 text-blue-700',
  LOW: 'bg-slate-100 text-slate-600',
};

const ScoreRow = ({ label, value, max = 1 }) => (
  <div className="flex items-center gap-3">
    <span className="text-xs text-[#475569] w-28 shrink-0">{label}</span>
    <div className="flex-1 h-2 bg-white/40 rounded-full overflow-hidden">
      <div
        className="h-full bg-indigo-500 rounded-full"
        style={{ width: `${(value / max) * 100}%` }}
      />
    </div>
    <span className="text-xs font-mono text-[#475569] w-10 text-right">{(value * 100).toFixed(0)}%</span>
  </div>
);

const PRDetailModal = ({ detail, onClose, onRefresh }) => {
  if (!detail) return null;

  const badge = detail.priority_badge || 'NORMAL';
  const score = detail.priority_score != null ? (detail.priority_score * 100).toFixed(0) : '—';
  const components = detail.breakdown || {};
  const features = detail.features_snapshot || {};

  const handleCheckReallocation = async () => {
    try {
      await api.post(
        `/api/v1/pr-analysis/reallocations/check/${detail.pr_number}?repository=${encodeURIComponent(detail.repository || '')}`
      );
      onRefresh?.();
    } catch { /* silent */ }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm" onClick={onClose}>
      <div
        className="glass-modal w-full max-w-2xl max-h-[85vh] overflow-y-auto mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/30 flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${BADGE_STYLES[badge]}`}>
                {badge}
              </span>
              <span className="text-xs text-[#475569] font-mono">#{detail.pr_number}</span>
            </div>
            <h2 className="text-lg font-bold text-[#0F172A]">{detail.pr_title || `PR #${detail.pr_number}`}</h2>
            <div className="flex items-center gap-3 mt-1 text-xs text-[#475569]">
              {detail.author && (
                <span className="flex items-center gap-1"><User className="w-3 h-3" /> {detail.author}</span>
              )}
              {detail.repository && (
                <span className="flex items-center gap-1"><GitBranch className="w-3 h-3" /> {detail.repository}</span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white/60 rounded-lg transition-colors text-[#475569]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-6">
          {/* Overall score */}
          <div className="flex items-center gap-4">
            <div className="text-center">
              <p className="text-4xl font-bold text-[#0F172A]">{score}</p>
              <p className="text-[10px] text-[#475569] uppercase tracking-wider">Priority</p>
            </div>
            <div className="flex-1 space-y-2">
              {components.ml_model != null && <ScoreRow label="ML Model" value={components.ml_model} />}
              {components.risk_engine != null && <ScoreRow label="Risk Score" value={components.risk_engine} />}
              {components.staleness != null && <ScoreRow label="Staleness" value={components.staleness} />}
              {components.reviewer_load != null && <ScoreRow label="Reviewer Load" value={components.reviewer_load} />}
              {components.dependency_flag != null && <ScoreRow label="Dependencies" value={components.dependency_flag} />}
            </div>
          </div>

          {/* Feature snapshot */}
          {Object.keys(features).length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-[#475569] uppercase tracking-wider mb-2 flex items-center gap-1">
                <BarChart3 className="w-3.5 h-3.5" /> Feature Snapshot
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Object.entries(features).slice(0, 12).map(([k, v]) => (
                  <div key={k} className="bg-white/40 backdrop-blur-sm rounded-xl px-3 py-2">
                    <p className="text-[10px] text-[#475569]">{k.replace(/_/g, ' ')}</p>
                    <p className="text-sm font-medium text-[#0F172A]">
                      {typeof v === 'number' ? (v % 1 === 0 ? v : v.toFixed(2)) : String(v)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reviewers */}
          {detail.reviewers?.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-[#475569] uppercase tracking-wider mb-2">Reviewers</h4>
              <div className="flex flex-wrap gap-2">
                {detail.reviewers.map((r) => (
                  <span key={r} className="text-xs bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full">
                    {r}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 pt-2 border-t border-white/30">
            <button
              onClick={handleCheckReallocation}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-amber-50 text-amber-700 rounded-xl hover:bg-amber-100 transition-colors"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Check Reallocation
            </button>
            <button
              onClick={async () => {
                try {
                  await api.post('/api/v1/pr-analysis/score', {
                    pr_number: detail.pr_number,
                    repository: detail.repository || '',
                  });
                  onRefresh?.();
                  onClose?.();
                } catch { /* silent */ }
              }}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-indigo-50 text-indigo-700 rounded-xl hover:bg-indigo-100 transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              Re-score
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PRDetailModal;
