<<<<<<< HEAD
import React from 'react';
import ChatWidget from '../ChatWidget/ChatWidget';
=======
import React, { useState, useEffect } from 'react';
import { TrendingUp, MessageSquare, Send, Loader2, Github } from 'lucide-react';
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1
import InsightsFeed from '../InsightsFeed/InsightsFeed';
import RiskBadge from '../RiskBadge/RiskBadge';
import WorkloadTracker from '../WorkloadTracker/WorkloadTracker';

const Dashboard = () => {
<<<<<<< HEAD
=======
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

>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Executive Overview</h2>
        <p className="text-slate-500 mt-1 text-lg">Real-time risk scoring and developer activity insights</p>
      </header>

      <RiskBadge />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
        <div className="lg:col-span-2 space-y-8">
          <WorkloadTracker />
          <InsightsFeed />
        </div>

        <div>
          <ChatWidget />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
