import React, { useEffect, useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import api from '../../services/api';

const SEVERITY_STYLES = {
  critical: {
    bg: 'bg-red-50',
    border: 'border-red-200',
    text: 'text-red-700',
    icon: AlertTriangle,
    iconColor: 'text-red-500',
  },
  warning: {
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-700',
    icon: AlertTriangle,
    iconColor: 'text-amber-500',
  },
  info: {
    bg: 'bg-blue-50',
    border: 'border-blue-200',
    text: 'text-blue-700',
    icon: Info,
    iconColor: 'text-blue-500',
  },
};

const ProactiveSuggestion = () => {
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    const fetchSuggestions = async () => {
      try {
        const response = await api.get('/api/v1/chat/suggestions');
        setSuggestions(response.data || []);
      } catch {
        setSuggestions([]);
      }
    };

    fetchSuggestions();
    const interval = setInterval(fetchSuggestions, 30000);
    return () => clearInterval(interval);
  }, []);

  const dismissSuggestion = async (id) => {
    try {
      await api.post(`/api/v1/chat/suggestions/${id}/dismiss`);
      setSuggestions((prev) => prev.filter((s) => s.id !== id));
    } catch {
      // Ignore dismiss failures and keep current UI state.
    }
  };

  if (suggestions.length === 0) {
    return null;
  }

  const suggestion = suggestions[0];
  const style = SEVERITY_STYLES[suggestion.severity] || SEVERITY_STYLES.info;
  const Icon = style.icon;

  return (
    <div className={`mx-4 mt-3 p-3 rounded-xl ${style.bg} border ${style.border}`}>
      <div className="flex items-start gap-2">
        <Icon className={`w-4 h-4 mt-0.5 ${style.iconColor} flex-shrink-0`} />

        <div className="flex-1 min-w-0">
          <p className={`text-xs font-bold ${style.text}`}>{suggestion.title}</p>
          <p className={`text-xs ${style.text} opacity-80 mt-0.5`}>{suggestion.description}</p>
        </div>

        <button
          onClick={() => dismissSuggestion(suggestion.id)}
          className="p-1 hover:bg-white/50 rounded text-[#475569] hover:text-[#0F172A] transition-colors flex-shrink-0"
          title="Dismiss suggestion"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export default ProactiveSuggestion;
