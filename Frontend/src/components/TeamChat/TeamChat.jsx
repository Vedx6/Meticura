import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquarePlus, Send, Sparkles, X } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../Auth/AuthProvider';

const POLL_INTERVAL_MS = 4000;

const TeamChat = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [summarizing, setSummarizing] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const latestTimestampRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  // Initial load
  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/api/v1/team-chat/?limit=80');
        const msgs = res.data || [];
        setMessages(msgs);
        if (msgs.length > 0) {
          latestTimestampRef.current = msgs[msgs.length - 1].created_at;
        }
      } catch (e) {
        setError(e.response?.data?.detail || 'Failed to load messages');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Polling for new messages
  useEffect(() => {
    const poll = async () => {
      try {
        const params = latestTimestampRef.current
          ? `/api/v1/team-chat/?limit=50`
          : '/api/v1/team-chat/?limit=80';
        const res = await api.get(params);
        const incoming = res.data || [];
        if (incoming.length === 0) return;

        const latestIncoming = incoming[incoming.length - 1].created_at;
        if (latestIncoming !== latestTimestampRef.current) {
          // Only append truly new ones based on timestamp
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const newOnes = incoming.filter((m) => !existingIds.has(m.id));
            if (newOnes.length === 0) return prev;
            latestTimestampRef.current = latestIncoming;
            return [...prev, ...newOnes];
          });
        }
      } catch {
        // silent — don't disrupt UI on poll failure
      }
    };

    const interval = setInterval(poll, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  const handleSend = async (e) => {
    e.preventDefault();
    const content = input.trim();
    if (!content || sending) return;

    setSending(true);
    const optimistic = {
      id: `opt-${Date.now()}`,
      user_email: user?.email || '',
      full_name: user?.full_name || user?.email || '',
      content,
      created_at: new Date().toISOString(),
      _optimistic: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    setInput('');

    try {
      const res = await api.post('/api/v1/team-chat/', { content });
      // Replace optimistic with real message
      setMessages((prev) =>
        prev.map((m) => (m.id === optimistic.id ? res.data : m))
      );
      latestTimestampRef.current = res.data.created_at;
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setError(err.response?.data?.detail || 'Failed to send message');
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleSummarize = async () => {
    setSummarizing(true);
    setSummary(null);
    try {
      const res = await api.post('/api/v1/team-chat/summary');
      setSummary(res.data);
    } catch (err) {
      setSummary({ summary: err.response?.data?.detail || 'Summary failed.', message_count: 0 });
    } finally {
      setSummarizing(false);
    }
  };

  const isMine = (msg) => msg.user_email === user?.email;

  const formatTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  };

  // Group messages by date for date separators
  const groupedMessages = [];
  let lastDate = null;
  for (const msg of messages) {
    const dateLabel = formatDate(msg.created_at);
    if (dateLabel !== lastDate) {
      groupedMessages.push({ type: 'separator', label: dateLabel });
      lastDate = dateLabel;
    }
    groupedMessages.push({ type: 'message', msg });
  }

  const initials = (name) =>
    (name || '?')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

  const avatarColor = (email) => {
    const colors = [
      'bg-indigo-500', 'bg-violet-500', 'bg-emerald-500',
      'bg-amber-500', 'bg-rose-500', 'bg-cyan-500', 'bg-pink-500',
    ];
    let hash = 0;
    for (const c of email || '') hash += c.charCodeAt(0);
    return colors[hash % colors.length];
  };

  return (
    <div className="flex flex-col h-[calc(100vh-112px)] max-w-4xl mx-auto">
      {/* Header */}
      <div className="bg-white/60 backdrop-blur-md rounded-t-3xl border border-white/40 border-b-0 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-100/60 p-2 rounded-xl">
            <MessageSquarePlus className="w-5 h-5 text-indigo-600" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">Team Chat</h2>
            <p className="text-xs text-[#475569]">Org-scoped · messages visible to your whole team</p>
          </div>
        </div>
        <button
          onClick={handleSummarize}
          disabled={summarizing || messages.length === 0}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-sm font-medium transition-colors disabled:opacity-40"
          title="Generate Gemini summary of recent chat"
        >
          {summarizing
            ? <Loader2 className="w-4 h-4 animate-spin" />
            : <Sparkles className="w-4 h-4" />}
          Summarize
        </button>
      </div>

      {/* Summary panel */}
      {summary && (
        <div className="bg-indigo-50 border-x border-indigo-200 px-6 py-4 relative">
          <button
            onClick={() => setSummary(null)}
            className="absolute top-3 right-3 p-1 hover:bg-indigo-100 rounded-lg text-indigo-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <p className="text-xs font-bold text-indigo-700 uppercase tracking-wide mb-2 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Gemini Summary · {summary.message_count} messages
          </p>
          <p className="text-sm text-indigo-900 whitespace-pre-wrap leading-relaxed">{summary.summary}</p>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="bg-red-50 border-x border-red-200 px-6 py-3 flex items-center justify-between">
          <p className="text-sm text-red-700">{error}</p>
          <button onClick={() => setError('')} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto bg-white/20 backdrop-blur-sm border-x border-white/40 px-4 py-4 space-y-1">
        {loading && (
          <div className="flex justify-center py-16">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="text-center py-20 opacity-50">
            <MessageSquarePlus className="w-12 h-12 mx-auto mb-3 text-[#475569]/30" />
            <p className="text-sm text-[#475569]">No messages yet. Say hello to your team!</p>
          </div>
        )}

        {groupedMessages.map((item, idx) => {
          if (item.type === 'separator') {
            return (
              <div key={`sep-${idx}`} className="flex items-center gap-3 py-3">
                <div className="flex-1 h-px bg-white/40" />
                <span className="text-xs font-medium text-[#475569] px-2">{item.label}</span>
                <div className="flex-1 h-px bg-white/40" />
              </div>
            );
          }

          const { msg } = item;
          const mine = isMine(msg);
          const sender = msg.full_name || msg.user_email;

          // Check if previous message is also from same sender (for avatar grouping)
          const prevItem = groupedMessages[idx - 1];
          const prevMsg = prevItem?.type === 'message' ? prevItem.msg : null;
          const groupWithPrev = prevMsg && prevMsg.user_email === msg.user_email;

          return (
            <div
              key={msg.id}
              className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : 'flex-row'} ${groupWithPrev ? 'mt-0.5' : 'mt-3'}`}
            >
              {/* Avatar */}
              <div className={`flex-shrink-0 w-8 h-8 ${groupWithPrev ? 'invisible' : ''}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold ${avatarColor(msg.user_email)}`}>
                  {initials(sender)}
                </div>
              </div>

              {/* Bubble */}
              <div className={`max-w-[70%] ${mine ? 'items-end' : 'items-start'} flex flex-col`}>
                {!groupWithPrev && (
                  <p className={`text-xs text-[#475569] mb-1 ${mine ? 'text-right' : 'text-left'}`}>
                    {mine ? 'You' : sender}
                  </p>
                )}
                <div
                  className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    mine
                      ? 'bg-indigo-500 text-white rounded-br-none'
                      : 'bg-white/70 border border-white/40 text-[#0F172A] rounded-bl-none shadow-sm'
                  } ${msg._optimistic ? 'opacity-70' : ''}`}
                >
                  {msg.content}
                </div>
                <p className={`text-[10px] text-[#475569]/50 mt-0.5 ${mine ? 'text-right' : 'text-left'}`}>
                  {formatTime(msg.created_at)}
                </p>
              </div>
            </div>
          );
        })}

        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <form
        onSubmit={handleSend}
        className="bg-white/60 backdrop-blur-md rounded-b-3xl border border-white/40 border-t px-4 py-3"
      >
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-white text-xs font-bold ${avatarColor(user?.email)}`}>
            {initials(user?.full_name || user?.email)}
          </div>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message your team…"
            maxLength={2000}
            className="flex-1 bg-white/60 backdrop-blur-sm rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 border border-white/40"
            disabled={sending}
            autoFocus
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            className="flex-shrink-0 p-3 bg-indigo-500 text-white rounded-2xl hover:bg-indigo-600 active:scale-[0.97] disabled:opacity-40 transition-all duration-200 shadow-sm"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </div>
      </form>
    </div>
  );
};

export default TeamChat;
