import React from 'react';
import { GitPullRequest, RefreshCw } from 'lucide-react';

import PriorityCard from './PriorityCard';

const PriorityQueue = ({ queue, loading, onSelect }) => {
  return (
    <div className="glass-card overflow-hidden">
      <div className="px-6 py-5 border-b border-white/30 bg-white/30 flex items-center justify-between">
        <h3 className="font-bold text-[#0F172A] flex items-center gap-2">
          <GitPullRequest className="w-5 h-5 text-indigo-500" />
          Priority Queue
        </h3>
        <span className="text-xs text-[#475569]">{queue.length} PRs</span>
      </div>

      <div className="divide-y divide-white/30 max-h-[600px] overflow-y-auto">
        {loading && queue.length === 0 && (
          <div className="p-6 text-center text-sm text-[#475569]">
            <RefreshCw className="w-5 h-5 mx-auto mb-2 animate-spin text-[#475569]/50" />
            Loading priority queue...
          </div>
        )}
        {!loading && queue.length === 0 && (
          <div className="p-6 text-center text-sm text-[#475569]">
            <GitPullRequest className="w-8 h-8 mx-auto mb-2 text-[#475569]/50" />
            No scored PRs yet. Click &quot;Score All PRs&quot; to begin.
          </div>
        )}
        {queue.map((pr, i) => (
          <PriorityCard key={`${pr.pr_number}-${pr.repository}-${i}`} pr={pr} onSelect={onSelect} />
        ))}
      </div>
    </div>
  );
};

export default PriorityQueue;
