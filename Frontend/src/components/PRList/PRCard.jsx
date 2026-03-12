import React from 'react';
import { Clock, GitBranch, Package, User } from 'lucide-react';

const PRCard = ({ event }) => {
  const timeAgo = (timestamp) => {
    const seconds = Math.floor((Date.now() - new Date(timestamp).getTime()) / 1000);
    if (seconds < 3600) {
      return `${Math.floor(seconds / 60)}m ago`;
    }
    if (seconds < 86400) {
      return `${Math.floor(seconds / 3600)}h ago`;
    }
    return `${Math.floor(seconds / 86400)}d ago`;
  };

  return (
    <div className="px-6 py-4 hover:bg-white/60 transition-all duration-200">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-[#0F172A]">{event.summary}</p>
          <div className="flex items-center gap-3 mt-2 text-xs text-[#475569]">
            <span className="flex items-center gap-1">
              <User className="w-3 h-3" /> {event.actor}
            </span>
            <span className="flex items-center gap-1">
              <GitBranch className="w-3 h-3" /> {event.branch || 'unknown'}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" /> {timeAgo(event.timestamp)}
            </span>
            {event.dependencies_changed && (
              <span className="flex items-center gap-1 text-amber-500 font-bold">
                <Package className="w-3 h-3" /> DEPS
              </span>
            )}
          </div>
        </div>
        <div className="ml-3 flex-shrink-0">
          <span className="text-[9px] font-bold uppercase px-2 py-1 rounded-full border bg-white/50 text-[#475569] border-white/40">
            {event.action || event.type}
          </span>
        </div>
      </div>
    </div>
  );
};

export default PRCard;
