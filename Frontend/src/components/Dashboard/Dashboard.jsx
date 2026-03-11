import React, { useState, useEffect } from 'react';
import { Layout, Users, BarChart2, MessageSquare, AlertCircle, TrendingUp, Github, Send, Loader2 } from 'lucide-react';
import api from '../../services/api';

const Dashboard = () => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [user, setUser] = useState(null);
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [githubEvents, setGithubEvents] = useState([]);
  const sessionId = "default_session";

  // Mock tunnel URL for hackathon - in real use, this would be your ngrok/server URL
  const WEBHOOK_URL = `${window.location.protocol}//${window.location.hostname}:8000/api/v1/webhooks/github`;

  useEffect(() => {
    // Quick login for hackathon demo if not logged in
    const checkAuth = async () => {
      let token = localStorage.getItem('token');
      if (!token) {
        try {
          // Automatic demo login
          const formData = new FormData();
          formData.append('username', 'demo@meticura.ai');
          formData.append('password', 'demo123');
          const authRes = await api.post('/auth/login', formData);
          localStorage.setItem('token', authRes.data.access_token);
          localStorage.setItem('user_email', authRes.data.user_email);
          token = authRes.data.access_token;
        } catch (err) {
          console.error("Auth failed:", err);
        }
      }
      setUser(localStorage.getItem('user_email'));
      
      if (token) {
        fetchHistory();
        fetchEvents();
      }
    };

    const fetchHistory = async () => {
      setIsRefreshing(true);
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
      } finally {
        setIsRefreshing(false);
      }
    };

    const fetchEvents = async () => {
      try {
        const response = await api.get('/webhooks/events');
        if (response.data && response.data.events) {
          setGithubEvents(response.data.events);
        }
      } catch (err) {
        console.error("Failed to fetch events:", err);
      }
    };

    checkAuth();
    // Poll for events
    const interval = setInterval(fetchEvents, 10000);
    return () => clearInterval(interval);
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
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setShowWebhookModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-sm font-medium transition-colors"
            >
              <Github className="w-4 h-4" />
              Connect GitHub
            </button>
            {user && (
              <span className="text-sm font-medium text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                {user}
              </span>
            )}
            <div className="flex -space-x-2">
              <div className="w-8 h-8 rounded-full bg-indigo-100 border-2 border-white flex items-center justify-center text-indigo-700 text-xs font-bold">JD</div>
            </div>
          </div>
        </div>
      </nav>

      {/* Webhook Connection Modal */}
      {showWebhookModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <Github className="w-6 h-6 text-slate-900" />
                Connect GitHub Webhook
              </h3>
              <button onClick={() => setShowWebhookModal(false)} className="text-slate-400 hover:text-slate-600 transition-colors text-2xl font-light">×</button>
            </div>
            <div className="p-8 space-y-6">
              <div className="space-y-4">
                <p className="text-slate-600 leading-relaxed">
                  To start tracking risks and commits, you need to add this Payload URL to your GitHub repository settings.
                </p>
                
                <div className="bg-slate-900 rounded-2xl p-5 relative group">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Payload URL</p>
                  <code className="text-indigo-400 text-sm break-all font-mono">
                    {WEBHOOK_URL}
                  </code>
                </div>

                <div className="space-y-4 pt-2">
                  <h4 className="font-bold text-slate-800 text-sm uppercase tracking-wider">Instructions:</h4>
                  <ol className="text-sm text-slate-600 space-y-3 list-decimal pl-4">
                    <li>Go to your repository **Settings** on GitHub.</li>
                    <li>Click **Webhooks** in the sidebar.</li>
                    <li>Click **Add webhook**.</li>
                    <li>Paste the URL above into **Payload URL**.</li>
                    <li>Set Content type to `application/json`.</li>
                    <li>Click **Add webhook** to save.</li>
                  </ol>
                </div>
              </div>
              <button 
                onClick={() => setShowWebhookModal(false)}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-lg shadow-lg shadow-indigo-200 transition-all hover:scale-[1.02]"
              >
                Got it, finished!
              </button>
            </div>
          </div>
        </div>
      )}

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
               <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                <h3 className="font-bold text-slate-800 flex items-center gap-2">
                  <Github className="w-5 h-5 text-indigo-500" />
                  Live Activity Feed
                </h3>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest bg-white px-2 py-1 rounded border">Real-time</span>
              </div>
              <div className="p-0">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-white text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
                      <th className="px-6 py-4">Event</th>
                      <th className="px-6 py-4">Repository</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4 text-right">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {githubEvents.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="px-6 py-20 text-center text-slate-400 italic">
                          No webhook activity detected yet.
                        </td>
                      </tr>
                    ) : (
                      githubEvents.map((event, i) => (
                        <tr key={i} className="hover:bg-slate-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="font-bold text-slate-800 capitalize">{event.event_type}</span>
                              <span className="text-xs text-slate-500 truncate max-w-[200px]">
                                {event.payload?.commits?.[0]?.message || event.payload?.pull_request?.title || 'System event'}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-600">{event.repository || 'N/A'}</td>
                          <td className="px-6 py-4">
                            <span className="px-2 py-1 rounded-full bg-green-50 text-green-600 text-[10px] font-bold uppercase tracking-tight">Logged</span>
                          </td>
                          <td className="px-6 py-4 text-right text-xs text-slate-400 font-medium">
                            {new Date(event.created_at).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))
                    )}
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
                  placeholder={isRefreshing ? "Reloading history..." : "Type your question..."}
                  className="w-full bg-slate-100 border-none rounded-2xl px-5 py-4 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 pr-12 transition-all"
                  disabled={isLoading || isRefreshing}
                />
                <button 
                  type="submit"
                  disabled={isLoading || isRefreshing || !inputMessage.trim()}
                  className="absolute right-2 top-2 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {isRefreshing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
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
