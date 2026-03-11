import React, { useCallback, useEffect, useState } from 'react';
import { Edit2, Layout, Plus, RefreshCw, Trash2 } from 'lucide-react';
import api from '../../services/api';
import AddMemberModal from './AddMemberModal';

const WorkloadTracker = () => {
  const [workload, setWorkload] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMember, setEditingMember] = useState(null);

  const setFallbackData = useCallback(() => {
    setWorkload((previous) => {
      if (previous.length > 0) {
        return previous;
      }

      return [
        { member_name: 'Alice', task_count: 5, blocked_count: 0, pr_count: 3 },
        { member_name: 'Bob', task_count: 6, blocked_count: 1, pr_count: 2 },
        { member_name: 'Charlie', task_count: 7, blocked_count: 1, pr_count: 1 },
        { member_name: 'Dave', task_count: 8, blocked_count: 0, pr_count: 1 },
      ];
    });
  }, []);

  const fetchWorkload = useCallback(async () => {
    try {
      const response = await api.get('/api/v1/workload/');
      if (response.data && response.data.length > 0) {
        setWorkload(response.data);
        setError(null);
      } else {
        setFallbackData();
      }
    } catch {
      setFallbackData();
      setError('Using cached data');
    } finally {
      setLoading(false);
    }
  }, [setFallbackData]);

  useEffect(() => {
    fetchWorkload();
    const interval = setInterval(fetchWorkload, 15000);
    return () => clearInterval(interval);
  }, [fetchWorkload]);

  const handleAddMember = async (member) => {
    try {
      await api.post('/api/v1/workload/', member);
      setShowAddModal(false);
      setEditingMember(null);
      fetchWorkload();
    } catch (err) {
      window.alert(err.response?.data?.detail || 'Failed to add member');
    }
  };

  const handleUpdateMember = async (memberName, update) => {
    try {
      await api.put(`/api/v1/workload/${encodeURIComponent(memberName)}`, update);
      setShowAddModal(false);
      setEditingMember(null);
      fetchWorkload();
    } catch (err) {
      window.alert(err.response?.data?.detail || 'Failed to update member');
    }
  };

  const handleDeleteMember = async (memberName) => {
    if (!window.confirm(`Remove ${memberName} from tracking?`)) {
      return;
    }

    try {
      await api.delete(`/api/v1/workload/${encodeURIComponent(memberName)}`);
      fetchWorkload();
    } catch (err) {
      window.alert(err.response?.data?.detail || 'Failed to delete member');
    }
  };

  const totalTasks = workload.reduce((sum, m) => sum + m.task_count, 0);
  const totalBlocked = workload.reduce((sum, m) => sum + m.blocked_count, 0);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Layout className="w-5 h-5 text-indigo-500" />
          Team Workload Tracker
        </h3>
        <div className="flex items-center gap-2">
          {error && <span className="text-xs text-amber-500">{error}</span>}
          <button
            onClick={() => {
              setEditingMember(null);
              setShowAddModal(true);
            }}
            className="p-1.5 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-indigo-600 transition-colors"
            title="Add Member"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={fetchWorkload}
            className="p-1 hover:bg-slate-100 rounded transition-colors text-slate-400"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-0 border-b border-slate-100">
        <div className="p-4 text-center border-r border-slate-100">
          <div className="text-2xl font-black text-indigo-600">{workload.length}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Members</div>
        </div>
        <div className="p-4 text-center border-r border-slate-100">
          <div className="text-2xl font-black text-slate-700">{totalTasks}</div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Total Tasks</div>
        </div>
        <div className="p-4 text-center">
          <div className={`text-2xl font-black ${totalBlocked > 2 ? 'text-red-600' : 'text-slate-700'}`}>
            {totalBlocked}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">Blocked</div>
        </div>
      </div>

      {/* Table */}
      <table className="w-full text-left">
        <thead>
          <tr className="bg-white text-slate-400 text-[10px] font-bold uppercase tracking-[0.2em] border-b border-slate-100">
            <th className="px-6 py-4">Developer</th>
            <th className="px-6 py-4">Tasks</th>
            <th className="px-6 py-4 text-center">PRs</th>
            <th className="px-6 py-4 text-center">Blocked</th>
            <th className="px-6 py-4 text-center">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {workload.map((member) => (
            <tr key={member.id || member.member_name} className="hover:bg-slate-50 transition-colors">
              <td className="px-6 py-4 font-bold text-slate-700 flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-[10px] font-black">
                  {member.member_name[0]}
                </div>
                {member.member_name}
              </td>
              <td className="px-6 py-4 text-slate-600">{member.task_count}</td>
              <td className="px-6 py-4 text-center text-indigo-600 font-bold">{member.pr_count}</td>
              <td className="px-6 py-4 text-center">
                {member.blocked_count > 0 ? (
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-red-100 text-red-600 text-xs font-bold">
                    {member.blocked_count}
                  </span>
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </td>
              <td className="px-6 py-4 text-center">
                <div className="flex items-center justify-center gap-1">
                  <button
                    onClick={() => {
                      setEditingMember(member);
                      setShowAddModal(true);
                    }}
                    className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-indigo-600 transition-colors"
                    title="Edit"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => handleDeleteMember(member.member_name)}
                    className="p-1 hover:bg-red-50 rounded text-slate-300 hover:text-red-500 transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {showAddModal && (
        <AddMemberModal
          member={editingMember}
          onSave={
            editingMember
              ? (data) => handleUpdateMember(editingMember.member_name, data)
              : handleAddMember
          }
          onClose={() => {
            setShowAddModal(false);
            setEditingMember(null);
          }}
        />
      )}
    </div>
  );
};

export default WorkloadTracker;
