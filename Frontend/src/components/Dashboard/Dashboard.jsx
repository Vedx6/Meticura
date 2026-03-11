import React, { useState, useEffect } from 'react';
import { TrendingUp } from 'lucide-react';
import ChatWidget from '../ChatWidget/ChatWidget';
import InsightsFeed from '../InsightsFeed/InsightsFeed';
import RiskBadge from '../RiskBadge/RiskBadge';
import WorkloadTracker from '../WorkloadTracker/WorkloadTracker';
import api from '../../services/api';

const Dashboard = () => {
  useEffect(() => {
    // Quick login for hackathon demo if not logged in
    const checkAuth = async () => {
      let token = localStorage.getItem('token');
      if (!token) {
        try {
          const formData = new FormData();
          formData.append('username', 'demo@meticura.ai');
          formData.append('password', 'demo123');
          const authRes = await api.post('/auth/login', formData);
          localStorage.setItem('token', authRes.data.access_token);
          localStorage.setItem('user_email', authRes.data.user_email);
        } catch (err) {
          // silent demo auth fail
        }
      }
    };
    checkAuth();
  }, []);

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
