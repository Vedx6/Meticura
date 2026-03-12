import React from 'react';
import ChatWidget from '../ChatWidget/ChatWidget';
import ContributionChart from './ContributionChart';
import ErrorBoundary from '../ErrorBoundary';
import GitGraph from './GitGraph';
import InsightsFeed from '../InsightsFeed/InsightsFeed';
import RiskBadge from '../RiskBadge/RiskBadge';
import WorkloadTracker from '../WorkloadTracker/WorkloadTracker';

const Dashboard = () => {
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">Executive Overview</h2>
        <p className="text-slate-500 mt-1 text-lg">Real-time risk scoring and developer activity insights</p>
      </header>

      <ErrorBoundary label="Risk Badge">
        <RiskBadge />
      </ErrorBoundary>

      {/* Git Contribution Heatmap */}
      <ErrorBoundary label="Contribution Chart">
        <ContributionChart />
      </ErrorBoundary>

      {/* Git Graph + Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2">
          <ErrorBoundary label="Git Graph">
            <GitGraph />
          </ErrorBoundary>
        </div>
        <div>
          <ErrorBoundary label="Chat Widget">
            <ChatWidget />
          </ErrorBoundary>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-10">
        <div className="lg:col-span-2 space-y-8">
          <ErrorBoundary label="Workload Tracker">
            <WorkloadTracker />
          </ErrorBoundary>
          <ErrorBoundary label="Insights Feed">
            <InsightsFeed />
          </ErrorBoundary>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
