import React, { useEffect, useState } from 'react';
import { Clock, MessageSquare, Trash2 } from 'lucide-react';
import api from '../../services/api';

const ChatHistory = ({ onSelectSession, currentSessionId }) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSessions = async () => {
      try {
        const response = await api.get('/api/v1/chat/sessions');
        setSessions(response.data || []);
      } catch {
        setSessions([]);
      } finally {
        setLoading(false);
      }
    };

    fetchSessions();
  }, []);

  const deleteSession = async (sessionId, event) => {
    event.stopPropagation();

    try {
      await api.delete(`/api/v1/chat/session/${sessionId}`);
      setSessions((prev) => prev.filter((session) => session.session_id !== sessionId));
    } catch {
      // Ignore delete failures to avoid blocking the rest of chat UX.
    }
  };

  if (loading) {
    return <div className="p-4 text-center text-sm text-[#475569]">Loading sessions...</div>;
  }

  if (sessions.length === 0) {
    return (
      <div className="p-6 text-center text-sm text-[#475569]">
        <MessageSquare className="w-8 h-8 mx-auto mb-2 text-[#475569]/50" />
        No previous conversations
      </div>
    );
  }

  return (
    <div className="divide-y divide-white/30 max-h-[300px] overflow-y-auto">
      {sessions.map((session) => (
        <div
          key={session.session_id}
          onClick={() => onSelectSession(session.session_id)}
          className={`px-4 py-3 cursor-pointer hover:bg-white/60 transition-all duration-200 flex items-center justify-between ${
            session.session_id === currentSessionId ? 'bg-indigo-50' : ''
          }`}
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[#0F172A] truncate">{session.preview}</p>
            <div className="flex items-center gap-2 mt-1 text-xs text-[#475569]">
              <Clock className="w-3 h-3" />
              <span>{session.message_count} messages</span>
            </div>
          </div>

          <button
            onClick={(event) => deleteSession(session.session_id, event)}
            className="p-1 hover:bg-red-50 rounded text-[#475569]/40 hover:text-red-500 transition-colors ml-2"
            title="Delete session"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default ChatHistory;
