import React from 'react';
import { Clock, FileCode, GitBranch, Package, User } from 'lucide-react';

const EventDetailModal = ({ event, onClose }) => {
  if (!event) {
    return null;
  }

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="glass-modal max-w-md w-full" onClick={(e) => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-white/30 flex justify-between items-center">
          <h3 className="font-bold text-[#0F172A] capitalize">{event.type.replace('_', ' ')} Event</h3>
          <button onClick={onClose} className="text-[#475569] hover:text-[#0F172A] text-xl">
            x
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-[#475569]">
              <User className="w-4 h-4 text-[#475569]" />
              <span className="font-medium">Author:</span> {event.actor}
            </div>
            <div className="flex items-center gap-2 text-[#475569]">
              <GitBranch className="w-4 h-4 text-[#475569]" />
              <span className="font-medium">Repository:</span> {event.repo}
            </div>
            {event.branch && (
              <div className="flex items-center gap-2 text-[#475569]">
                <GitBranch className="w-4 h-4 text-[#475569]" />
                <span className="font-medium">Branch:</span> {event.branch}
              </div>
            )}
            <div className="flex items-center gap-2 text-[#475569]">
              <Clock className="w-4 h-4 text-[#475569]" />
              <span className="font-medium">Time:</span> {new Date(event.timestamp).toLocaleString()}
            </div>
            {event.files_count > 0 && (
              <div className="flex items-center gap-2 text-[#475569]">
                <FileCode className="w-4 h-4 text-[#475569]" />
                <span className="font-medium">Files Changed:</span> {event.files_count}
              </div>
            )}
            {event.dependencies_changed && (
              <div className="flex items-center gap-2 text-amber-600">
                <Package className="w-4 h-4" />
                <span className="font-bold">Dependencies Modified</span>
              </div>
            )}
          </div>
          <div className="bg-white/40 backdrop-blur-sm rounded-xl p-4">
            <p className="text-xs font-bold text-[#475569] uppercase tracking-wider mb-2">Summary</p>
            <p className="text-sm text-[#0F172A]">{event.summary}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EventDetailModal;
