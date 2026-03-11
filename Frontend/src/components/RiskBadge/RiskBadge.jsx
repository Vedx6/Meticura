import React, { useState, useEffect } from 'react';
import { AlertCircle, ShieldCheck, ShieldAlert } from 'lucide-react';
import api from '../../services/api';

/**
 * RiskBadge — Displays project risk level (RED/YELLOW/GREEN).
 * Owned by USER 3. This is the initial working version; USER 3 will enhance.
 */
const RISK_STYLES = {
  RED: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    text: 'text-red-700',
    badge: 'bg-red-600',
    icon: ShieldAlert,
  },
  YELLOW: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-700',
    badge: 'bg-amber-500',
    icon: AlertCircle,
  },
  GREEN: {
    bg: 'bg-green-50',
    border: 'border-green-200',
    text: 'text-green-700',
    badge: 'bg-green-600',
    icon: ShieldCheck,
  },
};

const RiskBadge = () => {
  const [risk, setRisk] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchRisk = async () => {
    try {
      const response = await api.get('/api/v1/risk/');
      setRisk(response.data);
      setError(null);
    } catch (err) {
      setError('Unable to fetch risk data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRisk();
    const interval = setInterval(fetchRisk, 10000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-sm animate-pulse h-28" />
    );
  }

  if (error || !risk) {
    return (
      <div className="p-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
        <p className="text-sm text-slate-400">{error || 'No risk data available'}</p>
      </div>
    );
  }

  const style = RISK_STYLES[risk.color] || RISK_STYLES.GREEN;
  const Icon = style.icon;

  return (
    <div className={`p-6 rounded-2xl border ${style.border} ${style.bg} shadow-sm`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className={`p-2 rounded-lg ${style.badge}`}>
            <Icon className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-sm font-bold uppercase tracking-wider opacity-80">
              Project Risk
            </span>
            <div className={`text-2xl font-black ${style.text}`}>
              {risk.level}
            </div>
          </div>
        </div>
        <div className={`text-4xl font-black ${style.text} opacity-30`}>
          {risk.score}
        </div>
      </div>

      {risk.reasons.length > 0 && (
        <div className="mt-3 space-y-1">
          {risk.reasons.map((reason, i) => (
            <p key={i} className={`text-xs ${style.text} opacity-80`}>
              • {reason}
            </p>
          ))}
        </div>
      )}
    </div>
  );
};

export default RiskBadge;
