import React, { useEffect, useState } from 'react';
import { Plus, GripVertical, AlertCircle, Clock, CheckCircle2, Circle } from 'lucide-react';
import api from '../../services/api';

const COLUMNS = [
  { id: 'todo', label: 'To Do', icon: Circle, color: 'border-slate-300', bg: 'bg-slate-50', badge: 'bg-slate-200 text-slate-700' },
  { id: 'in_progress', label: 'In Progress', icon: Clock, color: 'border-blue-300', bg: 'bg-blue-50', badge: 'bg-blue-100 text-blue-700' },
  { id: 'review', label: 'In Review', icon: AlertCircle, color: 'border-amber-300', bg: 'bg-amber-50', badge: 'bg-amber-100 text-amber-700' },
  { id: 'done', label: 'Done', icon: CheckCircle2, color: 'border-green-300', bg: 'bg-green-50', badge: 'bg-green-100 text-green-700' },
];

const PRIORITY_COLORS = { high: 'bg-red-100 text-red-700', medium: 'bg-amber-100 text-amber-700', low: 'bg-green-100 text-green-700' };

const KanbanBoard = () => {
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [draggedTask, setDraggedTask] = useState(null);
  const [showAddForm, setShowAddForm] = useState(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  useEffect(() => {
    fetchProjects();
  }, []);

  useEffect(() => {
    if (selectedProject) fetchTasks(selectedProject);
  }, [selectedProject]);

  const fetchProjects = async () => {
    try {
      const res = await api.get('/api/v1/projects/');
      const list = res.data.projects || res.data || [];
      setProjects(list);
      if (list.length > 0) setSelectedProject(list[0].id);
    } catch {
      // demo fallback
      setProjects([{ id: 'demo', name: 'Traksha Platform' }]);
      setSelectedProject('demo');
      setTasks(DEMO_TASKS);
    }
  };

  const fetchTasks = async (projectId) => {
    try {
      const res = await api.get(`/api/v1/projects/${projectId}/tasks`);
      const list = res.data.tasks || res.data || [];
      setTasks(list.map(t => ({ ...t, status: normalizeStatus(t.status) })));
    } catch {
      setTasks(DEMO_TASKS);
    }
  };

  const normalizeStatus = (s) => {
    if (!s) return 'todo';
    const lower = s.toLowerCase().replace(/\s+/g, '_');
    if (['done', 'completed', 'closed'].includes(lower)) return 'done';
    if (['in_progress', 'active', 'started'].includes(lower)) return 'in_progress';
    if (['review', 'in_review', 'testing'].includes(lower)) return 'review';
    return 'todo';
  };

  const handleDragStart = (task) => setDraggedTask(task);

  const handleDrop = async (columnId) => {
    if (!draggedTask || draggedTask.status === columnId) {
      setDraggedTask(null);
      return;
    }
    const updated = tasks.map(t => t.id === draggedTask.id ? { ...t, status: columnId } : t);
    setTasks(updated);
    setDraggedTask(null);

    try {
      await api.put(`/api/v1/projects/tasks/${draggedTask.id}`, { status: columnId });
    } catch {}
  };

  const addTask = async (columnId) => {
    if (!newTaskTitle.trim()) return;
    const newTask = { id: `temp-${Date.now()}`, title: newTaskTitle, status: columnId, priority: 'medium', assignee: '' };
    setTasks([...tasks, newTask]);
    setNewTaskTitle('');
    setShowAddForm(null);

    if (selectedProject) {
      try {
        await api.post(`/api/v1/projects/${selectedProject}/tasks`, { title: newTaskTitle, status: columnId, priority: 'medium' });
        fetchTasks(selectedProject);
      } catch {}
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Board</h2>
          <p className="text-sm text-slate-500 mt-0.5">Drag and drop tasks between columns</p>
        </div>
        <select
          value={selectedProject || ''}
          onChange={(e) => setSelectedProject(e.target.value)}
          className="border border-white/40 rounded-xl px-3 py-2 text-sm bg-white/60 backdrop-blur-sm"
        >
          {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {COLUMNS.map(col => {
          const colTasks = tasks.filter(t => t.status === col.id);
          const Icon = col.icon;
          return (
            <div
              key={col.id}
              className={`rounded-xl border-2 ${col.color} ${col.bg} p-3 min-h-[500px]`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(col.id)}
            >
              <div className="flex items-center justify-between mb-3 px-1">
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-slate-500" />
                  <span className="font-semibold text-sm text-slate-700">{col.label}</span>
                  <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${col.badge}`}>{colTasks.length}</span>
                </div>
                <button
                  onClick={() => setShowAddForm(col.id)}
                  className="text-slate-400 hover:text-indigo-600 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {showAddForm === col.id && (
                <div className="mb-3 p-2 bg-white/70 rounded-xl border border-white/40 shadow-sm backdrop-blur-sm">
                  <input
                    autoFocus
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addTask(col.id)}
                    placeholder="Task title..."
                    className="w-full text-sm px-2 py-1.5 border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  />
                  <div className="flex gap-2 mt-2">
                    <button onClick={() => addTask(col.id)} className="text-xs bg-indigo-500 text-white px-3 py-1 rounded-lg hover:bg-indigo-600 transition-all duration-200">Add</button>
                    <button onClick={() => { setShowAddForm(null); setNewTaskTitle(''); }} className="text-xs text-slate-500 hover:text-slate-700">Cancel</button>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                {colTasks.map(task => (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => handleDragStart(task)}
                    className="bg-white/70 rounded-xl border border-white/40 p-3 shadow-sm hover:shadow-md cursor-grab active:cursor-grabbing transition-all duration-200 hover:scale-[1.02] group backdrop-blur-sm"
                  >
                    <div className="flex items-start gap-2">
                      <GripVertical className="w-3.5 h-3.5 text-slate-300 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 leading-snug">{task.title}</p>
                        <div className="flex items-center gap-2 mt-2">
                          {task.priority && (
                            <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${PRIORITY_COLORS[task.priority] || PRIORITY_COLORS.medium}`}>
                              {task.priority}
                            </span>
                          )}
                          {task.assignee && (
                            <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{task.assignee}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const DEMO_TASKS = [
  { id: '1', title: 'Setup authentication flow', status: 'done', priority: 'high', assignee: 'Alice' },
  { id: '2', title: 'Implement risk engine', status: 'done', priority: 'high', assignee: 'Bob' },
  { id: '3', title: 'Build dashboard layout', status: 'in_progress', priority: 'high', assignee: 'Charlie' },
  { id: '4', title: 'Add webhook integration', status: 'in_progress', priority: 'medium', assignee: 'Alice' },
  { id: '5', title: 'Create knowledge map UI', status: 'review', priority: 'medium', assignee: 'Diana' },
  { id: '6', title: 'Write API tests', status: 'todo', priority: 'medium', assignee: 'Bob' },
  { id: '7', title: 'Add notification system', status: 'in_progress', priority: 'high', assignee: 'Charlie' },
  { id: '8', title: 'Setup CI/CD pipeline', status: 'todo', priority: 'low', assignee: '' },
  { id: '9', title: 'Design team planner view', status: 'todo', priority: 'medium', assignee: 'Diana' },
  { id: '10', title: 'PR risk badges', status: 'review', priority: 'high', assignee: 'Alice' },
];

export default KanbanBoard;
