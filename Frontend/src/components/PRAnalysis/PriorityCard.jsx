import React from 'react';
import { Clock, FileText, GitBranch, User } from 'lucide-react';

const BADGE_STYLES = {
  URGENT: 'bg-red-100 text-red-700 border-red-200',
  'REVIEW SOON': 'bg-amber-100 text-amber-700 border-amber-200',
  NORMAL: 'bg-blue-100 text-blue-700 border-blue-200',
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
};

const SCORE_BAR_COLORS = {
  URGENT: 'bg-red-500',
  'REVIEW SOON': 'bg-amber-500',
  NORMAL: 'bg-blue-500',
  LOW: 'bg-slate-400',
};

const PriorityCard = ({ pr, onSelect }) => {
  const badge = pr.priority_badge || 'NORMAL';
  const score = pr.priority_score != null ? (pr.priority_score * 100).toFixed(0) : '—';

  const timeAgo = (ts) => {
    if (!ts) return '';
    const seconds = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  return (
    <div
      onClick={() => onSelect?.(pr)}
      className="px-5 py-4 hover:bg-white/60 cursor-pointer transition-all duration-200"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${BADGE_STYLES[badge]}`}>
              {badge}
            </span>
            <span className="text-xs text-[#475569] font-mono">#{pr.pr_number}</span>
          </div>
          <p className="text-sm font-medium text-[#0F172A] truncate">{pr.pr_title || `PR #${pr.pr_number}`}</p>
          <div className="flex items-center gap-3 mt-1.5 text-xs text-[#475569]">
            {pr.author && (
              <span className="flex items-center gap-1">
                <User className="w-3 h-3" /> {pr.author}
              </span>
            )}
            {pr.repository && (
              <span className="flex items-center gap-1">
                <GitBranch className="w-3 h-3" /> {pr.repository}
              </span>
            )}
            {pr.scored_at && (
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" /> {timeAgo(pr.scored_at)}
              </span>
            )}
            {pr.files_changed > 0 && (
              <span className="flex items-center gap-1">
                <FileText className="w-3 h-3" /> {pr.files_changed} files
              </span>
            )}
          </div>
        </div>

        {/* Score indicator */}
        <div className="flex flex-col items-end gap-1 flex-shrink-0">
          <span className="text-lg font-bold text-[#0F172A]">{score}</span>
          <div className="w-16 h-1.5 bg-white/40 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${SCORE_BAR_COLORS[badge]}`}
              style={{ width: `${Math.min(parseFloat(score) || 0, 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PriorityCard;
