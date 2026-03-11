import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Sidebar from '../Sidebar/Sidebar';

const AppLayout = () => {
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const WEBHOOK_URL = `${window.location.protocol}//${window.location.hostname}:8000/api/v1/webhooks/github`;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <Navbar onConnectGithub={() => setShowWebhookModal(true)} />

      {showWebhookModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="px-8 py-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-bold text-slate-800">Connect GitHub Webhook</h3>
              <button
                onClick={() => setShowWebhookModal(false)}
                className="text-slate-400 hover:text-slate-600 text-2xl"
              >
                ×
              </button>
            </div>
            <div className="p-8 space-y-6">
              <p className="text-slate-600">Add this Payload URL to your GitHub repo Settings -&gt; Webhooks.</p>
              <div className="bg-slate-900 rounded-2xl p-5">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">Payload URL</p>
                <code className="text-indigo-400 text-sm break-all font-mono">{WEBHOOK_URL}</code>
              </div>
              <button
                onClick={() => setShowWebhookModal(false)}
                className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-lg transition-all"
              >
                Got it!
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex">
        <Sidebar />
        <main className="flex-1 max-w-7xl p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
