import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';

const COLORS = {
  URGENT: '#ef4444',
  'REVIEW SOON': '#f59e0b',
  NORMAL: '#3b82f6',
  LOW: '#94a3b8',
};

const PriorityDistribution = ({ stats }) => {
  const dist = stats
    ? {
        URGENT: stats.urgent_count || 0,
        'REVIEW SOON': stats.review_soon_count || 0,
        NORMAL: stats.normal_count || 0,
      }
    : {};
  const data = Object.entries(dist)
    .filter(([, v]) => v > 0)
    .map(([name, value]) => ({ name, value }));

  return (
    <div className="glass-card overflow-hidden">
      <div className="px-6 py-4 border-b border-white/30 bg-white/30">
        <h4 className="text-sm font-bold text-[#0F172A]">Priority Distribution</h4>
      </div>
      <div className="p-4 h-56">
        {data.length === 0 ? (
          <div className="flex items-center justify-center h-full text-xs text-[#475569]">No data yet</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={40}
                outerRadius={70}
                dataKey="value"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              >
                {data.map((entry) => (
                  <Cell key={entry.name} fill={COLORS[entry.name] || '#cbd5e1'} />
                ))}
              </Pie>
              <Tooltip />
              <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
};

export default PriorityDistribution;
