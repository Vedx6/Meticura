import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle,
  Circle,
  Clock,
  Loader2,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../Auth/AuthProvider';

const STATUS_ICONS = {
  open: Circle,
  in_progress: Clock,
  review: AlertTriangle,
  done: CheckCircle,
  blocked: AlertTriangle,
};

const STATUS_COLORS = {
  open: 'text-slate-400',
  in_progress: 'text-blue-500',
  review: 'text-amber-500',
  done: 'text-green-500',
  blocked: 'text-red-500',
};

const NEXT_STATUS = {
  open: 'in_progress',
  in_progress: 'review',
  review: 'done',
  done: 'open',
  blocked: 'open',
};

function formatDeadline(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const now = new Date();
  const diff = d - now;
  const days = Math.ceil(diff / 86400000);
  const label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  if (days < 0) return { label, color: 'text-red-600', urgent: true };
  if (days <= 2) return { label, color: 'text-amber-600', urgent: true };
  return { label, color: 'text-slate-500', urgent: false };
}

const TaskList = ({ projectId, projectName, onTaskChange }) => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'manager';

  const [tasks, setTasks]       = useState([]);
  const [loading, setLoading]   = useState(true);
  const [members, setMembers]   = useState([]);
  const [newTask, setNewTask]   = useState('');
  const [assignModal, setAssignModal] = useState(null); // taskId | null
  const [assignee, setAssignee]       = useState('');
  const [deadline, setDeadline]       = useState('');
  const [assigning, setAssigning]     = useState(false);

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/v1/projects/${projectId}/tasks`);
      setTasks(res.data || []);
    } catch { setTasks([]); }
    finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  useEffect(() => {
    if (!isAdmin) return;
    api.get('/api/v1/org/members').then((r) => setMembers(r.data || [])).catch(() => {});
  }, [isAdmin]);

  const addTask = async (event) => {
    event.preventDefault();
    if (!newTask.trim()) return;
    try {
      await api.post(`/api/v1/projects/${projectId}/tasks`, { title: newTask.trim() });
      setNewTask('');
      await fetchTasks();
      onTaskChange?.();
    } catch { window.alert('Failed to add task'); }
  };

  const updateTaskStatus = async (taskId, newStatus) => {
    try {
      await api.put(`/api/v1/projects/tasks/${taskId}`, {
        status: newStatus, is_blocked: newStatus === 'blocked',
      });
      await fetchTasks();
      onTaskChange?.();
    } catch {}
  };

  const deleteTask = async (taskId) => {
    try {
      await api.delete(`/api/v1/projects/tasks/${taskId}`);
      await fetchTasks();
      onTaskChange?.();
    } catch {}
  };

  const openAssign = (task) => {
    setAssignModal(task.id);
    setAssignee(task.assignee || '');
    setDeadline(task.deadline ? task.deadline.slice(0, 10) : '');
  };

  const submitAssign = async () => {
    if (!assignModal) return;
    setAssigning(true);
    try {
      await api.put(`/api/v1/projects/tasks/${assignModal}`, {
        ...(assignee ? { assignee } : {}),
        ...(deadline ? { deadline: new Date(deadline).toISOString() } : { deadline: null }),
      });
      setAssignModal(null);
      await fetchTasks();
      onTaskChange?.();
    } catch (err) {
      window.alert(err.response?.data?.detail || 'Failed to assign task');
    } finally { setAssigning(false); }
  };

  return (
    <>
      {/* Assign modal */}
      {assignModal && isAdmin && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="glass-modal w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-[#0F172A]">Assign Task</h3>
              <button onClick={() => setAssignModal(null)} className="p-1 hover:bg-white/60 rounded-lg text-[#475569]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Assignee</label>
              <select value={assignee} onChange={(e) => setAssignee(e.target.value)}
                className="w-full px-3 py-2 bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="">-- Unassigned --</option>
                {members.map((m) => (
                  <option key={m.id || m.email} value={m.email}>{m.full_name || m.email}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Deadline</label>
              <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>

            <div className="flex gap-2 pt-1">
              <button onClick={() => setAssignModal(null)}
                className="flex-1 py-2 border border-white/40 text-[#475569] rounded-lg text-sm font-medium hover:bg-white/60 transition-all duration-200">
                Cancel
              </button>
              <button onClick={submitAssign} disabled={assigning}
                className="flex-1 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-lg text-sm font-bold transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                {assigning && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="glass-card overflow-hidden">
        <div className="px-6 py-4 border-b border-white/30 flex items-center justify-between">
          <h3 className="font-bold text-[#0F172A]">Tasks — {projectName}</h3>
          <span className="text-xs text-[#475569]">{tasks.length} tasks</span>
        </div>

        <form onSubmit={addTask} className="px-6 py-3 border-b border-white/30 flex gap-2">
          <input type="text" placeholder="Add a new task..." value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            className="flex-1 px-3 py-2 bg-white/60 backdrop-blur-sm rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          <button type="submit" className="p-2 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-indigo-600">
            <Plus className="w-4 h-4" />
          </button>
        </form>

        <div className="divide-y divide-white/30 max-h-[420px] overflow-y-auto">
          {loading && (
            <div className="px-6 py-8 flex items-center justify-center text-[#475569] gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks...
            </div>
          )}
          {!loading && tasks.length === 0 && (
            <div className="px-6 py-8 text-sm text-[#475569] text-center">No tasks yet for this project.</div>
          )}
          {!loading && tasks.map((task) => {
            const Icon = STATUS_ICONS[task.status] || Circle;
            const color = STATUS_COLORS[task.status] || 'text-slate-400';
            const dl = formatDeadline(task.deadline);
            return (
              <div key={task.id} className="px-6 py-3 flex items-center gap-3 hover:bg-white/40 transition-all duration-200 group">
                <button type="button" onClick={() => updateTaskStatus(task.id, NEXT_STATUS[task.status] || 'open')}>
                  <Icon className={`w-5 h-5 ${color}`} />
                </button>

                <div className="flex-1 min-w-0">
                  <p className={`text-sm ${task.status === 'done' ? 'line-through text-[#475569]/50' : 'text-[#0F172A]'}`}>
                    {task.title}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-[#475569] flex-wrap">
                    {task.assignee && (
                      <span className="flex items-center gap-0.5">
                        <UserCheck className="w-3 h-3" />{task.assignee}
                      </span>
                    )}
                    {dl && (
                      <span className={`flex items-center gap-0.5 ${dl.color} font-medium`}>
                        <Calendar className="w-3 h-3" />{dl.label}
                        {dl.urgent && ' ⚠'}
                      </span>
                    )}
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                      task.priority === 'critical' ? 'bg-red-100 text-red-600'
                        : task.priority === 'high' ? 'bg-amber-100 text-amber-600'
                        : 'bg-white/50 text-[#475569]'
                    }`}>{task.priority || 'medium'}</span>
                    {task.is_blocked && (
                      <span className="text-red-500 font-bold flex items-center gap-0.5">
                        <AlertTriangle className="w-3 h-3" />BLOCKED
                      </span>
                    )}
                  </div>
                </div>

                {isAdmin && (
                  <button type="button" onClick={() => openAssign(task)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-indigo-50 rounded-lg text-[#475569] hover:text-indigo-600 transition-all">
                    <Calendar className="w-3.5 h-3.5" />
                  </button>
                )}

                <button type="button" onClick={() => deleteTask(task.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 hover:bg-red-50 rounded text-[#475569]/40 hover:text-red-500 transition-all">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
};

export default TaskList;
