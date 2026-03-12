import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from '../Sidebar/Sidebar';

const AppLayout = () => {
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const WEBHOOK_URL = `${window.location.protocol}//${window.location.hostname}:8000/api/v1/webhooks/gitlab`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans">
      <Navbar onConnectGitlab={() => setShowWebhookModal(true)} />

      {showWebhookModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-md z-[100] flex items-center justify-center p-4">
          <div className="glass-modal max-w-lg w-full overflow-hidden">
            <div className="px-8 py-6 border-b border-white/30 flex justify-between items-center bg-white/40">
              <h3 className="text-xl font-bold text-slate-800">Connect GitLab Webhook</h3>
              <button
                onClick={() => setShowWebhookModal(false)}
                className="text-slate-400 hover:text-slate-600 text-2xl"
              >
                ×
              </button>
            </div>
            <div className="p-8 space-y-6">
              <p className="text-slate-600">Add this URL to your GitLab project Settings -&gt; Webhooks.</p>
              <div className="bg-slate-900 rounded-2xl p-5">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Payload URL</p>
                <code className="text-indigo-400 text-sm break-all font-mono">{WEBHOOK_URL}</code>
              </div>
              <button
                onClick={() => setShowWebhookModal(false)}
                className="w-full py-4 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl font-bold text-lg transition-all duration-200 active:scale-[0.97]"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex">
        <Sidebar />
        <main className="flex-1 max-w-6xl p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
