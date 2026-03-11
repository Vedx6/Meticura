import React from 'react';
import { TrendingUp } from 'lucide-react';
import ChatWidget from '../ChatWidget/ChatWidget';
import InsightsFeed from '../InsightsFeed/InsightsFeed';
import RiskBadge from '../RiskBadge/RiskBadge';
import WorkloadTracker from '../WorkloadTracker/WorkloadTracker';

const Dashboard = () => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Navbar */}
      <nav className="bg-white border-b border-slate-200 px-6 py-4 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <TrendingUp className="text-white w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-800">
              Meticura Intelligence
            </h1>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto p-6 space-y-8">
        {/* Header */}
        <header>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            Executive Overview
          </h2>
          <p className="text-slate-500 mt-1 text-lg">
            Real-time risk scoring and developer activity insights
          </p>
        </header>

        {/* Risk Badge */}
        <RiskBadge />

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
          {/* Left Column: Workload + Insights Feed */}
          <div className="lg:col-span-2 space-y-8">
            <WorkloadTracker />
            <InsightsFeed />
          </div>

          {/* Right Column: AI Chat */}
          <ChatWidget />
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
