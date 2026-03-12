import React from 'react';
import { AlertTriangle } from 'lucide-react';

import ReallocationCard from './ReallocationCard';

const ReallocationPanel = ({ suggestions, onRefresh }) => {
  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          Reallocations
        </h3>
        <span className="text-xs text-slate-400">{suggestions.length} pending</span>
      </div>

      <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
        {suggestions.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            <AlertTriangle className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No reallocation suggestions.
          </div>
        )}
        {suggestions.map((s, i) => (
          <ReallocationCard key={s.id || i} suggestion={s} onRefresh={onRefresh} />
        ))}
      </div>
    </div>
  );
};

export default ReallocationPanel;
