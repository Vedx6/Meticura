import React, { useState } from "react";
import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";
import Sidebar from "../Sidebar/Sidebar";

const AppLayout = () => {
  const [showWebhookModal, setShowWebhookModal] = useState(false);

  const WEBHOOK_URL = `${window.location.protocol}//${window.location.hostname}:8000/api/v1/webhooks/gitlab`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">

      {/* NAVBAR */}
      <Navbar onConnectGitlab={() => setShowWebhookModal(true)} />

      {/* MAIN GRID */}
      <div className="grid grid-cols-[260px_1fr] min-h-[calc(100vh-64px)]">

        {/* SIDEBAR */}
        <aside className="border-r border-slate-200 bg-white">
          <Sidebar />
        </aside>

        {/* CONTENT AREA */}
        <main className="p-8 overflow-y-auto">
          <div className="max-w-[1400px] mx-auto">
            <Outlet />
          </div>
        </main>

      </div>

      {/* MODAL */}
      {showWebhookModal && (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-50">

          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">

            <div className="p-6 border-b flex justify-between items-center">
              <h3 className="text-lg font-semibold">
                Connect GitLab Webhook
              </h3>

              <button
                onClick={() => setShowWebhookModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">

              <p className="text-gray-600 text-sm">
                Add this URL to your GitLab project settings → Webhooks.
              </p>

              <div className="bg-gray-900 rounded-lg p-4">
                <code className="text-indigo-400 text-sm break-all">
                  {WEBHOOK_URL}
                </code>
              </div>

              <button
                onClick={() => setShowWebhookModal(false)}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg"
              >
                Got it
              </button>

            </div>
          </div>

        </div>
      )}
    </div>
  );
};

export default AppLayout;