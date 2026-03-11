import React, { useEffect, useRef, useState } from 'react';
import { History, Loader2, MessageSquare, Plus, Send, Sparkles, X } from 'lucide-react';
import api from '../../services/api';
import ChatHistory from './ChatHistory';
import ProactiveSuggestion from './ProactiveSuggestion';

const ChatWidget = () => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(() => `session_${Date.now()}`);
  const [showHistory, setShowHistory] = useState(false);
  const [summary, setSummary] = useState(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const generateSummary = async () => {
      setIsLoading(true);
      try {
        const response = await api.post('/api/v1/chat/', {
          messages: [{ role: 'user', content: 'Generate a brief project summary: current PR risk level, team workload status, recent activity highlights, and any critical issues. Be concise (3-4 sentences).' }],
          context: "You are an AI assistant for the Traksha engineering intelligence platform.",
          session_id: sessionId,
        });
        setMessages([{ role: 'assistant', content: response.data.response }]);
      } catch {
        setMessages([{ role: 'assistant', content: 'Welcome to Traksha AI Assistant! Ask me about sprint health, PR risks, or team workload.' }]);
      } finally {
        setIsLoading(false);
      }
    };
    generateSummary();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSendMessage = async (event) => {
    event.preventDefault();
    if (!inputMessage.trim() || isLoading) {
      return;
    }

    const userMessage = { role: 'user', content: inputMessage.trim() };
    setMessages((prev) => [...prev, userMessage]);
    setInputMessage('');
    setIsLoading(true);

    try {
      const response = await api.post('/api/v1/chat/', {
        messages: [...messages, userMessage].slice(-10),
        context: "You are an AI assistant for the Traksha engineering intelligence platform.",
        session_id: sessionId,
      });

      setMessages((prev) => [...prev, { role: 'assistant', content: response.data.response }]);
    } catch (error) {
      const errMsg =
        error.response?.status === 500
          ? 'The AI service encountered an error. Please try again.'
          : 'Unable to connect to the AI assistant.';
      setMessages((prev) => [...prev, { role: 'assistant', content: errMsg }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSummarize = async () => {
    if (messages.length === 0) return;
    setIsSummarizing(true);
    setSummary(null);
    try {
      const response = await api.post(`/api/v1/chat/summary/${sessionId}`);
      setSummary(response.data.summary);
    } catch {
      setSummary('Could not generate summary. Please try again.');
    } finally {
      setIsSummarizing(false);
    }
  };

  const startNewSession = () => {
    setMessages([]);
    setSummary(null);
    setSessionId(`session_${Date.now()}`);
    setShowHistory(false);
  };

  const loadSession = async (selectedSessionId) => {
    try {
      const response = await api.get(`/api/v1/chat/history/${selectedSessionId}`);
      const historyMessages = (response.data?.messages || []).map((item) => ({
        role: item.role,
        content: item.content,
      }));

      setSessionId(selectedSessionId);
      setMessages(historyMessages);
      setSummary(null);
      setShowHistory(false);
    } catch {
      setShowHistory(false);
    }
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[700px]">
      <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-indigo-500" />
          Traksha AI Assistant
        </h3>

        <div className="flex gap-1">
          <button
            onClick={handleSummarize}
            disabled={isSummarizing || messages.length === 0}
            className="p-2 hover:bg-indigo-100 rounded-lg text-slate-400 hover:text-indigo-600 transition-colors disabled:opacity-40"
            title="Summarize this conversation"
          >
            {isSummarizing
              ? <Loader2 className="w-4 h-4 animate-spin" />
              : <Sparkles className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setShowHistory((prev) => !prev)}
            className="p-2 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
            title="Chat history"
          >
            <History className="w-4 h-4" />
          </button>

          <button
            onClick={startNewSession}
            className="p-2 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
            title="New chat"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showHistory && (
        <div className="border-b border-slate-100">
          <ChatHistory onSelectSession={loadSession} currentSessionId={sessionId} />
        </div>
      )}

      {summary && (
        <div className="mx-4 mt-3 p-4 bg-indigo-50 border border-indigo-200 rounded-2xl relative">
          <button
            onClick={() => setSummary(null)}
            className="absolute top-2 right-2 p-1 hover:bg-indigo-100 rounded-lg text-indigo-400"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <p className="text-xs font-bold text-indigo-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Gemini Summary
          </p>
          <p className="text-sm text-indigo-800 whitespace-pre-wrap leading-relaxed">{summary}</p>
        </div>
      )}

      <ProactiveSuggestion />

      <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/20">
        {messages.length === 0 && (
          <div className="text-center py-10 opacity-50">
            <MessageSquare className="w-12 h-12 mx-auto mb-2 text-slate-300" />
            <p className="text-sm">Ask me about sprint health, risks, or developer workload.</p>
          </div>
        )}

        {messages.map((message, index) => (
          <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                message.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-tr-none'
                  : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-sm'
              }`}
            >
              {message.content}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-100 p-4 rounded-2xl rounded-tl-none flex gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span className="text-xs text-slate-500 font-medium">Analyzing project data...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-100 bg-white">
        <div className="relative">
          <input
            type="text"
            value={inputMessage}
            onChange={(event) => setInputMessage(event.target.value)}
            placeholder="Ask about risks, workload, or project health..."
            className="w-full bg-slate-100 border-none rounded-2xl px-5 py-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-12"
            disabled={isLoading}
          />

          <button
            type="submit"
            disabled={isLoading || !inputMessage.trim()}
            className="absolute right-2 top-2 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

export default ChatWidget;

