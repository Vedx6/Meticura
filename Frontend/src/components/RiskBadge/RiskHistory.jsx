import React, { useEffect, useState } from 'react';
import { Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

import api from '../../services/api';

const RiskHistory = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await api.get('/api/v1/risk/history?limit=20');
        const entries = (response.data.entries || []).reverse().map((entry) => ({
          ...entry,
          time: new Date(entry.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        }));
        setHistory(entries);
      } catch {
        // Non-critical component.
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
  }, []);

  if (loading || history.length === 0) {
    return (
      <div className="mt-4 bg-white rounded-2xl border border-slate-200 p-6">
        <p className="text-sm text-slate-400 text-center">
          {loading ? 'Loading history...' : 'No risk history data yet'}
        </p>
      </div>
    );
  }

  return (
    <div className="mt-4 bg-white rounded-2xl border border-slate-200 p-6">
      <h4 className="text-sm font-bold text-slate-700 mb-4">Risk Score Timeline</h4>
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={history}>
          <XAxis dataKey="time" tick={{ fontSize: 10 }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
          <Tooltip
            content={({ payload }) => {
              if (!payload || !payload[0]) {
                return null;
              }
              const data = payload[0].payload;
              return (
                <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-lg text-xs">
                  <p className="font-bold">{data.risk_level} - Score: {data.risk_score}</p>
                  <p className="text-slate-500">{data.time}</p>
                </div>
              );
            }}
          />
          <ReferenceLine y={65} stroke="#ef4444" strokeDasharray="3 3" label="HIGH" />
          <ReferenceLine y={35} stroke="#f59e0b" strokeDasharray="3 3" label="MEDIUM" />
          <Line type="monotone" dataKey="risk_score" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default RiskHistory;
