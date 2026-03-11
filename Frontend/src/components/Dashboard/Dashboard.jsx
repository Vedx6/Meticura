import React, { useState, useEffect } from 'react';
import { Layout, Users, BarChart2, MessageSquare, AlertCircle, TrendingUp, Github, Send, Loader2 } from 'lucide-react';
import api from '../../services/api';

const Dashboard = () => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const sessionId = "default_session"; // Use a unique ID per user in production

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const response = await api.get(`/chat/history/${sessionId}`);
        if (response.data && response.data.messages) {
          const history = response.data.messages.map(m => ({
            role: m.role,
            content: m.content
          }));
          setMessages(history);
        }
      } catch (error) {
        console.error("Failed to fetch chat history:", error);
      }
    };
    fetchHistory();
  }, []);

  const stats = [
    { label: 'Risk Score', value: 'LOW', color: 'bg-green-50 text-green-700 border-green-200', icon: AlertCircle },
    { label: 'Open PRs', value: '12', color: 'bg-blue-50 text-blue-700 border-blue-200', icon: Github },
    { label: 'Blocked Tasks', value: '2', color: 'bg-red-50 text-red-700 border-red-200', icon: AlertCircle },
    { label: 'Active Developers', value: '8', color: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: Users },
  ];

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputMessage.trim()) return;

    const newMessage = { role: 'user', content: inputMessage };
    setMessages(prev => [...prev, newMessage]);
    setInputMessage('');
    setIsLoading(true);

    try {
      const response = await api.post('/chat/', {
        messages: [...messages, newMessage].slice(-10),
        context: "The current project is 'Meticura Platform' on GitHub. The sprint is 92% healthy.",
        session_id: sessionId
      });

      setMessages(prev => [...prev, { role: 'assistant', content: response.data.response }]);
    } catch (error) {
      setMessages(prev => [...prev, { role: 'assistant', content: "I am having trouble connecting to the AI brain right now." }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <nav className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <TrendingUp className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">Meticura Intelligence</h1>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        <header>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Executive Overview</h2>
          <p className="text-slate-500 mt-1 text-lg">Real-time risk scoring and developer activity insights</p>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((stat, i) => (
            <div key={i} className={`p-6 rounded-2xl border ${stat.color} shadow-sm flex flex-col justify-between h-32 transition-transform hover:-translate-y-1`}>
              <div className="flex justify-between items-start">
                <span className="text-sm font-bold uppercase tracking-wider opacity-80">{stat.label}</span>
                <stat.icon className="w-5 h-5 opacity-80" />
              </div>
              <span className="text-4xl font-black">{stat.value}</span>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden min-h-[400px]">
               <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50">
                <h3 className="font-bold text-slate-800 flex items-center gap-2">
                  <Layout className="w-5 h-5 text-indigo-500" />
                  Team Workload Tracker
                </h3>
              </div>
              <div className="p-0">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-white text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
                      <th className="px-6 py-4">Developer</th>
                      <th className="px-6 py-4">Tasks</th>
                      <th className="px-6 py-4 text-center">PRs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {["Alice", "Bob", "Charlie", "Dave"].map((dev, i) => (
                      <tr key={i} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4 font-bold text-slate-700 flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-[10px]">{dev[0]}</div>
                          {dev}
                        </td>
                        <td className="px-6 py-4 text-slate-600">{5 + i}</td>
                        <td className="px-6 py-4 text-center text-indigo-600 font-bold">{3 - i > 0 ? 3 - i : 1}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden flex flex-col h-[600px]">
            <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-indigo-500" />
                Meticura AI Assistant
              </h3>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/20">
              {messages.length === 0 && (
                <div className="text-center py-10 opacity-50">
                  <MessageSquare className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm">Ask me about the current sprint health or developer risks.</p>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                    m.role === 'user' 
                    ? 'bg-indigo-600 text-white rounded-tr-none' 
                    : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none shadow-sm'
                  }`}>
                    {m.content}
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-white border border-slate-100 p-4 rounded-2xl rounded-tl-none flex gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    <span className="text-xs text-slate-500 font-medium">Analyzing sprint data...</span>
                  </div>
                </div>
              )}
            </div>
            <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-100 bg-white">
              <div className="relative">
                <input 
                  type="text" 
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  placeholder="Type your question..."
                  className="w-full bg-slate-100 border-none rounded-2xl px-5 py-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-12 transition-all"
                  disabled={isLoading}
                />
                <button 
                  type="submit"
                  disabled={isLoading || !inputMessage.trim()}
                  className="absolute right-2 top-2 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
