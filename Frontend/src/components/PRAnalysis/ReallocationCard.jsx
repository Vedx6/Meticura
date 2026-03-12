import React from 'react';
import { Check, UserMinus, X } from 'lucide-react';

import api from '../../services/api';

const TYPE_LABELS = {
  reviewer_reassign: 'Reviewer Reassign',
  escalate: 'Escalate',
  split_pr: 'Split PR',
  task_offload: 'Task Offload',
};

const TYPE_COLORS = {
  reviewer_reassign: 'bg-amber-100 text-amber-700',
  escalate: 'bg-red-100 text-red-700',
  split_pr: 'bg-purple-100 text-purple-700',
  task_offload: 'bg-blue-100 text-blue-700',
};

const ReallocationCard = ({ suggestion, onRefresh }) => {
  const type = suggestion.reallocation_type || 'reviewer_reassign';

  const handleAccept = async () => {
    try {
      await api.post(`/api/v1/pr-analysis/reallocations/${suggestion.id}/accept`);
      onRefresh?.();
    } catch { /* silent */ }
  };

  const handleDismiss = async () => {
    try {
      await api.post(`/api/v1/pr-analysis/reallocations/${suggestion.id}/dismiss`);
      onRefresh?.();
    } catch { /* silent */ }
  };

  return (
    <div className="px-4 py-3 hover:bg-white/60 transition-all duration-200">
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          <span className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded-full ${TYPE_COLORS[type] || 'bg-slate-100 text-slate-600'}`}>
            {TYPE_LABELS[type] || type}
          </span>
          <span className="text-xs text-[#475569] font-mono">#{suggestion.pr_number}</span>
        </div>
        <span className="text-[10px] text-[#475569]">
          {suggestion.confidence != null ? `${(suggestion.confidence * 100).toFixed(0)}%` : ''}
        </span>
      </div>

      <p className="text-xs text-[#475569] mb-1">{suggestion.reason}</p>

      {suggestion.ai_explanation && (
        <p className="text-[11px] text-[#475569]/70 italic mb-2">{suggestion.ai_explanation}</p>
      )}

      {suggestion.current_assignee && (
        <div className="flex items-center gap-2 text-[11px] text-[#475569] mb-2">
          <UserMinus className="w-3 h-3" />
          <span>{suggestion.current_assignee}</span>
          {suggestion.suggested_assignee && (
            <>
              <span className="text-[#475569]/50">&rarr;</span>
              <span className="font-medium text-indigo-600">{suggestion.suggested_assignee}</span>
            </>
          )}
        </div>
      )}

      <div className="flex gap-1.5">
        <button
          onClick={handleAccept}
          className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium bg-green-50 text-green-700 rounded-lg hover:bg-green-100 transition-colors"
        >
          <Check className="w-3 h-3" /> Accept
        </button>
        <button
          onClick={handleDismiss}
          className="flex items-center gap-1 px-2.5 py-1 text-[10px] font-medium bg-white/50 text-[#475569] rounded-lg hover:bg-white/70 transition-all duration-200"
        >
          <X className="w-3 h-3" /> Dismiss
        </button>
      </div>
    </div>
  );
};

export default ReallocationCard;
