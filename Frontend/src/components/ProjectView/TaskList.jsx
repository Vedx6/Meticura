import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  Circle,
  Clock,
  History,
  Loader2,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import api from '../../services/api';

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

const TaskList = ({ projectId, projectName, onTaskChange }) => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newTask, setNewTask] = useState('');

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get(`/api/v1/projects/${projectId}/tasks`);
      setTasks(response.data || []);
    } catch {
      setTasks([]);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const addTask = async (event) => {
    event.preventDefault();
    if (!newTask.trim()) {
      return;
    }

    try {
      await api.post(`/api/v1/projects/${projectId}/tasks`, { title: newTask.trim() });
      setNewTask('');
      await fetchTasks();
      if (onTaskChange) {
        await onTaskChange();
      }
    } catch {
      window.alert('Failed to add task');
    }
  };

  const updateTaskStatus = async (taskId, newStatus) => {
    try {
      await api.put(`/api/v1/projects/tasks/${taskId}`, {
        status: newStatus,
        is_blocked: newStatus === 'blocked',
      });
      await fetchTasks();
      if (onTaskChange) {
        await onTaskChange();
      }
    } catch {
      return;
    }
  };

  const deleteTask = async (taskId) => {
    try {
      await api.delete(`/api/v1/projects/tasks/${taskId}`);
      await fetchTasks();
      if (onTaskChange) {
        await onTaskChange();
      }
    } catch {
      return;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
        <h3 className="font-bold text-slate-800">Tasks - {projectName}</h3>
        <span className="text-xs text-slate-400">{tasks.length} tasks</span>
      </div>

      <form onSubmit={addTask} className="px-6 py-3 border-b border-slate-50 flex gap-2">
        <input
          type="text"
          placeholder="Add a new task..."
          value={newTask}
          onChange={(event) => setNewTask(event.target.value)}
          className="flex-1 px-3 py-2 bg-slate-50 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button type="submit" className="p-2 bg-indigo-50 hover:bg-indigo-100 rounded-lg text-indigo-600">
          <Plus className="w-4 h-4" />
        </button>
      </form>

      <div className="divide-y divide-slate-50 max-h-[420px] overflow-y-auto">
        {loading && (
          <div className="px-6 py-8 flex items-center justify-center text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading tasks...
          </div>
        )}

        {!loading && tasks.length === 0 && (
          <div className="px-6 py-8 text-sm text-slate-500 text-center">No tasks yet for this project.</div>
        )}

        {!loading &&
          tasks.map((task) => {
            const Icon = STATUS_ICONS[task.status] || Circle;
            const color = STATUS_COLORS[task.status] || 'text-slate-400';
            return (
              <div key={task.id} className="px-6 py-3 flex items-center gap-3 hover:bg-slate-50 transition-colors">
                <button
                  type="button"
                  onClick={() => updateTaskStatus(task.id, NEXT_STATUS[task.status] || 'open')}
                >
                  <Icon className={`w-5 h-5 ${color}`} />
                </button>

                <div className="flex-1 min-w-0">
                  <p className={`text-sm ${task.status === 'done' ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                    {task.title}
                  </p>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-400">
                    {task.assignee && <span>{task.assignee}</span>}
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                        task.priority === 'critical'
                          ? 'bg-red-100 text-red-600'
                          : task.priority === 'high'
                            ? 'bg-amber-100 text-amber-600'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {task.priority || 'medium'}
                    </span>
                    {task.is_blocked && (
                      <span className="text-red-500 font-bold flex items-center gap-0.5">
                        <AlertTriangle className="w-3 h-3" />
                        BLOCKED
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  className="p-1 hover:bg-red-50 rounded text-slate-300 hover:text-red-500 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
};

export default TaskList;
