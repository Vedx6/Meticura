import React, { useEffect, useState } from 'react';
import { AlertCircle, GitPullRequest, ShieldAlert, ShieldCheck, TrendingUp } from 'lucide-react';
import api from '../../services/api';
import RiskHistory from './RiskHistory';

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
  const [showHistory, setShowHistory] = useState(false);

  const fetchRisk = async () => {
    try {
      const response = await api.get('/api/v1/risk/pr-summary');
      setRisk(response.data);
      setError(null);
    } catch (err) {
      setError('Unable to fetch PR risk data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRisk();
    const interval = setInterval(fetchRisk, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let unsubscribe = null;

    const bindSocket = async () => {
      try {
        const wsModule = await import('../../services/websocket');
        if (wsModule?.onMessage) {
          unsubscribe = wsModule.onMessage('risk_update', (data) => setRisk(data));
        }
      } catch {
        // WebSocket service is optional in this branch.
      }
    };

    bindSocket();

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  if (loading) {
    return (
      <div className="p-6 rounded-2xl border border-white/40 bg-white/60 backdrop-blur-md shadow-sm animate-pulse h-28" />
    );
  }

  if (error || !risk) {
    return (
      <div className="p-6 rounded-2xl border border-white/40 bg-white/60 backdrop-blur-md shadow-sm">
        <p className="text-sm text-[#475569]">{error || 'No risk data available'}</p>
      </div>
    );
  }

  const style = RISK_STYLES[risk.color] || RISK_STYLES.GREEN;
  const Icon = style.icon;

  return (
    <div>
      <div className={`p-6 rounded-2xl border ${style.border} ${style.bg} shadow-sm backdrop-blur-md`}>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${style.badge}`}>
              <Icon className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-sm font-bold uppercase tracking-wider opacity-80">PR Risk</span>
              <div className={`text-2xl font-black ${style.text}`}>{risk.level}</div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {risk.open_prs > 0 && (
              <div className="flex items-center gap-1.5 text-slate-500">
                <GitPullRequest className="w-4 h-4" />
                <span className="text-sm font-bold">{risk.open_prs}</span>
                <span className="text-xs">open PRs</span>
              </div>
            )}
            <div className={`text-4xl font-black ${style.text} opacity-30`}>{risk.score}</div>
            <button
              onClick={() => setShowHistory((v) => !v)}
              className={`p-2 rounded-lg hover:bg-white/50 ${style.text} transition-colors`}
              title="View Risk History"
            >
              <TrendingUp className="w-5 h-5" />
            </button>
          </div>
        </div>

        {risk.reasons?.length > 0 && (
          <div className="mt-3 space-y-1">
            {risk.reasons.map((reason, i) => (
              <p key={i} className={`text-xs ${style.text} opacity-80`}>
                • {reason}
              </p>
            ))}
          </div>
        )}
      </div>

      {showHistory && <RiskHistory />}
    </div>
  );
};

export default RiskBadge;
