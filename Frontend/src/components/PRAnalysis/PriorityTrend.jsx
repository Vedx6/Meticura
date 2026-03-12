import React from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const PriorityTrend = ({ stats }) => {
  const trend = stats?.trend || [];

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
        <h4 className="text-sm font-bold text-slate-800">Priority Trend</h4>
      </div>
      <div className="p-4 h-56">
        {trend.length === 0 ? (
          <div className="flex items-center justify-center h-full text-xs text-slate-400">No trend data yet</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10 }}
                stroke="#94a3b8"
              />
              <YAxis
                domain={[0, 1]}
                tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
                tick={{ fontSize: 10 }}
                stroke="#94a3b8"
              />
              <Tooltip
                formatter={(v) => `${(v * 100).toFixed(1)}%`}
                labelStyle={{ fontSize: 11 }}
              />
              <Line
                type="monotone"
                dataKey="avg_score"
                stroke="#6366f1"
                strokeWidth={2}
                dot={{ r: 3, fill: '#6366f1' }}
                name="Avg Priority"
              />
              <Line
                type="monotone"
                dataKey="urgent_ratio"
                stroke="#ef4444"
                strokeWidth={1.5}
                strokeDasharray="4 2"
                dot={false}
                name="Urgent %"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};

export default PriorityTrend;
