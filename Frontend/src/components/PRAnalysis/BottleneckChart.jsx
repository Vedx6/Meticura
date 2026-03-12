import React, { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const BottleneckChart = ({ queue }) => {
  const data = useMemo(() => {
    const byReviewer = {};
    for (const pr of queue) {
      for (const r of pr.reviewers || []) {
        if (!byReviewer[r]) byReviewer[r] = { name: r, count: 0, urgent: 0 };
        byReviewer[r].count += 1;
        if (pr.priority_badge === 'URGENT') byReviewer[r].urgent += 1;
      }
    }
    return Object.values(byReviewer)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [queue]);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
        <h4 className="text-sm font-bold text-slate-800">Reviewer Bottlenecks</h4>
      </div>
      <div className="p-4 h-56">
        {data.length === 0 ? (
          <div className="flex items-center justify-center h-full text-xs text-slate-400">No reviewer data</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ left: 60 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 10 }} stroke="#94a3b8" />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fontSize: 10 }}
                stroke="#94a3b8"
                width={55}
              />
              <Tooltip />
              <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} name="Total PRs" />
              <Bar dataKey="urgent" fill="#ef4444" radius={[0, 4, 4, 0]} name="Urgent" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};

export default BottleneckChart;
