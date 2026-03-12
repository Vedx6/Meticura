import React, { useEffect, useState } from 'react';
import { FolderOpen, Loader2, Plus } from 'lucide-react';
import api from '../../services/api';
import TaskList from './TaskList';

const ProjectView = () => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);
  const [newProjectName, setNewProjectName] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const fetchProjects = async () => {
    try {
      const response = await api.get('/api/v1/projects/');
      const items = response.data || [];
      setProjects(items);

      if (!items.length) {
        setSelectedProject(null);
        return;
      }

      setSelectedProject((current) => {
        if (!current) {
          return items[0];
        }
        return items.find((project) => project.id === current.id) || items[0];
      });
    } catch {
      setProjects([]);
      setSelectedProject(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const createProject = async (event) => {
    event.preventDefault();
    if (!newProjectName.trim()) {
      return;
    }

    try {
      await api.post('/api/v1/projects/', { name: newProjectName.trim() });
      setNewProjectName('');
      setShowCreateForm(false);
      await fetchProjects();
    } catch (err) {
      window.alert(err.response?.data?.detail || 'Failed to create project');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-extrabold text-[#0F172A]">Projects</h2>
        <button
          onClick={() => setShowCreateForm((current) => !current)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-medium transition-colors active:scale-[0.97] shadow-sm"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      {showCreateForm && (
        <form onSubmit={createProject} className="flex gap-3">
          <input
            type="text"
            placeholder="Project name"
            value={newProjectName}
            onChange={(event) => setNewProjectName(event.target.value)}
            className="flex-1 px-4 py-2 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-indigo-500 text-white rounded-xl text-sm font-medium"
          >
            Create
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((project) => (
          <button
            key={project.id}
            type="button"
            onClick={() => setSelectedProject(project)}
            className={`text-left p-5 rounded-2xl border transition-all duration-200 ${
              selectedProject?.id === project.id
                ? 'border-indigo-300 bg-indigo-50/60 backdrop-blur-sm shadow-md'
                : 'border-white/40 bg-white/60 backdrop-blur-md hover:border-indigo-200 hover:shadow-sm hover:scale-[1.02]'
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              <FolderOpen className="w-5 h-5 text-indigo-500" />
              <h3 className="font-bold text-[#0F172A]">{project.name}</h3>
            </div>
            <div className="flex items-center flex-wrap gap-3 text-xs text-[#475569]">
              <span>Sprint {project.sprint_number || 1}</span>
              <span>{project.task_count || 0} tasks</span>
              {!!project.blocked_count && (
                <span className="text-red-500 font-bold">{project.blocked_count} blocked</span>
              )}
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                  project.risk_level === 'HIGH'
                    ? 'bg-red-100 text-red-600'
                    : project.risk_level === 'MEDIUM'
                      ? 'bg-amber-100 text-amber-600'
                      : 'bg-green-100 text-green-600'
                }`}
              >
                {project.risk_level || 'LOW'}
              </span>
            </div>
          </button>
        ))}
      </div>

      {selectedProject && (
        <TaskList
          projectId={selectedProject.id}
          projectName={selectedProject.name}
          onTaskChange={fetchProjects}
        />
      )}
    </div>
  );
};

export default ProjectView;
