import React, { useEffect, useState } from 'react';
import { FileText, Plus, Search, Tag, Edit3, Trash2, X, Save, Clock, GitlabIcon as Gitlab, Loader2 } from 'lucide-react';
import api from '../../services/api';

const DocumentsView = () => {
  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTags, setNewTags] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTags, setEditTags] = useState('');
  const [source, setSource] = useState('team'); // 'team' or 'gitlab'
  const [gitlabDocs, setGitlabDocs] = useState([]);
  const [gitlabLoading, setGitlabLoading] = useState(false);

  useEffect(() => { fetchDocs(); }, [search, tagFilter]);

  useEffect(() => {
    if (source === 'gitlab' && gitlabDocs.length === 0) {
      fetchGitlabDocs();
    }
  }, [source]);

  const fetchDocs = async () => {
    try {
      const params = {};
      if (search) params.search = search;
      if (tagFilter) params.tag = tagFilter;
      const res = await api.get('/api/v1/documents/', { params });
      setDocuments(res.data.documents || []);
    } catch {}
  };

  const fetchGitlabDocs = async () => {
    setGitlabLoading(true);
    try {
      const res = await api.get('/api/v1/documents/gitlab-docs');
      setGitlabDocs(res.data.documents || []);
    } catch {
      setGitlabDocs([]);
    } finally {
      setGitlabLoading(false);
    }
  };

  const createDoc = async () => {
    if (!newTitle.trim()) return;
    try {
      await api.post('/api/v1/documents/', {
        title: newTitle,
        content: newContent,
        author: 'You',
        tags: newTags.split(',').map(t => t.trim()).filter(Boolean),
      });
      setShowNewForm(false);
      setNewTitle(''); setNewContent(''); setNewTags('');
      fetchDocs();
    } catch {}
  };

  const updateDoc = async () => {
    if (!selectedDoc) return;
    try {
      await api.put(`/api/v1/documents/${selectedDoc.id}`, {
        title: editTitle,
        content: editContent,
        tags: editTags.split(',').map(t => t.trim()).filter(Boolean),
      });
      setEditing(false);
      const res = await api.get(`/api/v1/documents/${selectedDoc.id}`);
      setSelectedDoc(res.data);
      fetchDocs();
    } catch {}
  };

  const deleteDoc = async (id) => {
    try {
      await api.delete(`/api/v1/documents/${id}`);
      if (selectedDoc?.id === id) setSelectedDoc(null);
      fetchDocs();
    } catch {}
  };

  const startEdit = () => {
    setEditTitle(selectedDoc.title);
    setEditContent(selectedDoc.content);
    setEditTags((selectedDoc.tags || []).join(', '));
    setEditing(true);
  };

  const allTags = [...new Set(documents.flatMap(d => d.tags || []))];

  const timeAgo = (iso) => {
    const diff = Date.now() - new Date(iso).getTime();
    const hrs = Math.floor(diff / 3600000);
    if (hrs < 1) return 'just now';
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  return (
    <div className="flex gap-6 h-[calc(100vh-140px)]">
      {/* Document list */}
      <div className="w-80 flex-shrink-0 flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-slate-800">Documents</h2>
          {source === 'team' && (
            <button onClick={() => setShowNewForm(true)} className="p-1.5 rounded-xl bg-indigo-500 text-white hover:bg-indigo-600 active:scale-[0.97] transition-all duration-200 shadow-sm">
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Source tabs */}
        <div className="flex gap-1 mb-3 bg-white/40 backdrop-blur-sm rounded-xl p-0.5 border border-white/40">
          <button onClick={() => setSource('team')} className={`flex-1 text-xs py-1.5 rounded-lg font-medium transition-all duration-200 ${source === 'team' ? 'bg-white/80 text-indigo-700 shadow-sm' : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/50'}`}>
            <FileText className="w-3 h-3 inline mr-1" />Team Docs
          </button>
          <button onClick={() => setSource('gitlab')} className={`flex-1 text-xs py-1.5 rounded-lg font-medium transition-all duration-200 ${source === 'gitlab' ? 'bg-white/80 text-orange-600 shadow-sm' : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/50'}`}>
            <Gitlab className="w-3 h-3 inline mr-1" />GitLab Docs
          </button>
        </div>

        {source === 'team' ? (
          <>
            <div className="relative mb-3">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search documents..."
                className="w-full pl-9 pr-3 py-2 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm"
              />
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                <button onClick={() => setTagFilter('')} className={`text-[10px] px-2 py-0.5 rounded-full transition-all duration-200 ${!tagFilter ? 'bg-indigo-100 text-indigo-700' : 'bg-white/50 text-[#475569] hover:bg-white/70'}`}>All</button>
                {allTags.map(tag => (
                  <button key={tag} onClick={() => setTagFilter(tag === tagFilter ? '' : tag)} className={`text-[10px] px-2 py-0.5 rounded-full transition-all duration-200 ${tag === tagFilter ? 'bg-indigo-100 text-indigo-700' : 'bg-white/50 text-[#475569] hover:bg-white/70'}`}>{tag}</button>
                ))}
              </div>
            )}

            <div className="space-y-1.5 overflow-y-auto flex-1">
              {documents.map(doc => (
                <div
                  key={doc.id}
                  onClick={() => { setSelectedDoc(doc); setEditing(false); }}
                  className={`p-3 rounded-xl border cursor-pointer transition-all duration-200 ${selectedDoc?.id === doc.id ? 'border-indigo-300 bg-indigo-50/60 shadow-sm' : 'border-white/40 bg-white/50 hover:bg-white/70 hover:shadow-sm'}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">{doc.title}</p>
                        <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" /> {timeAgo(doc.updated_at)} · {doc.author}
                        </p>
                      </div>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); deleteDoc(doc.id); }} className="text-slate-300 hover:text-red-500 ml-1">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  {(doc.tags || []).length > 0 && (
                    <div className="flex gap-1 mt-1.5 ml-6">
                      {doc.tags.map(t => (
                        <span key={t} className="text-[9px] bg-white/50 text-[#475569] px-1.5 py-0.5 rounded">{t}</span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-1.5 overflow-y-auto flex-1">
            {gitlabLoading ? (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Loading GitLab docs...
              </div>
            ) : gitlabDocs.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-sm">
                <Gitlab className="w-8 h-8 mx-auto mb-2 opacity-40" />
                No GitLab docs found
              </div>
            ) : (
              gitlabDocs.map((doc, i) => (
                <div
                  key={`gl-${i}`}
                  onClick={() => { setSelectedDoc({ ...doc, id: `gl-${i}`, isGitlab: true }); setEditing(false); }}
                  className={`p-3 rounded-xl border cursor-pointer transition-all duration-200 ${selectedDoc?.id === `gl-${i}` ? 'border-orange-300 bg-orange-50/60 shadow-sm' : 'border-white/40 bg-white/50 hover:bg-white/70 hover:shadow-sm'}`}
                >
                  <div className="flex items-start gap-2">
                    <Gitlab className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{doc.title}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{doc.project} · {doc.type}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Document content / editor */}
      <div className="flex-1 glass-card overflow-hidden flex flex-col">
        {showNewForm ? (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800">New Document</h3>
              <button onClick={() => setShowNewForm(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Title" className="w-full px-3 py-2 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm" />
            <textarea value={newContent} onChange={(e) => setNewContent(e.target.value)} placeholder="Write your document content (Markdown supported)..." rows={12} className="w-full px-3 py-2 border border-white/40 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm resize-none" />
            <input value={newTags} onChange={(e) => setNewTags(e.target.value)} placeholder="Tags (comma separated)" className="w-full px-3 py-2 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm" />
            <button onClick={createDoc} className="bg-indigo-500 text-white px-4 py-2 rounded-xl text-sm hover:bg-indigo-600 active:scale-[0.97] transition-all duration-200 shadow-sm flex items-center gap-2">
              <Save className="w-4 h-4" /> Create Document
            </button>
          </div>
        ) : selectedDoc?.isGitlab ? (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/30">
              <div className="flex items-center gap-2">
                <Gitlab className="w-5 h-5 text-orange-500" />
                <h3 className="text-lg font-bold text-[#0F172A]">{selectedDoc.title}</h3>
              </div>
              {selectedDoc.web_url && (
                <a href={selectedDoc.web_url} target="_blank" rel="noopener noreferrer" className="text-xs text-orange-600 hover:text-orange-800">
                  View on GitLab &rarr;
                </a>
              )}
            </div>
            <div className="px-6 py-2 border-b border-white/30 text-[10px] text-[#475569] flex gap-2">
              <span className="bg-orange-50 text-orange-600 px-1.5 py-0.5 rounded">{selectedDoc.type}</span>
              <span>{selectedDoc.project}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <div className="prose prose-sm prose-slate max-w-none whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {selectedDoc.content || 'No content available'}
              </div>
            </div>
          </div>
        ) : selectedDoc ? (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/30">
              {editing ? (
                <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="text-lg font-bold text-[#0F172A] border border-white/40 rounded-xl px-2 py-1 flex-1 mr-3 bg-white/60 backdrop-blur-sm" />
              ) : (
                <h3 className="text-lg font-bold text-slate-800">{selectedDoc.title}</h3>
              )}
              <div className="flex items-center gap-2">
                {editing ? (
                  <>
                    <button onClick={updateDoc} className="text-xs bg-indigo-500 text-white px-3 py-1.5 rounded-xl hover:bg-indigo-600 active:scale-[0.97] transition-all duration-200 flex items-center gap-1"><Save className="w-3 h-3" /> Save</button>
                    <button onClick={() => setEditing(false)} className="text-xs text-slate-500 hover:text-slate-700 px-2 py-1.5">Cancel</button>
                  </>
                ) : (
                  <button onClick={startEdit} className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1"><Edit3 className="w-3 h-3" /> Edit</button>
                )}
              </div>
            </div>
            <div className="px-6 py-2 flex items-center gap-3 border-b border-white/30 text-[10px] text-[#475569]">
              <span>{selectedDoc.author}</span>
              <span>·</span>
              <span>Updated {timeAgo(selectedDoc.updated_at)}</span>
              {(selectedDoc.tags || []).length > 0 && (
                <>
                  <span>·</span>
                  <div className="flex gap-1">
                    {selectedDoc.tags.map(t => <span key={t} className="bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded">{t}</span>)}
                  </div>
                </>
              )}
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              {editing ? (
                <div className="space-y-3">
                  <textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={20} className="w-full px-3 py-2 border border-white/40 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm resize-none" />
                  <input value={editTags} onChange={(e) => setEditTags(e.target.value)} placeholder="Tags (comma separated)" className="w-full px-3 py-2 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white/60 backdrop-blur-sm" />
                </div>
              ) : (
                <div className="prose prose-sm prose-slate max-w-none whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {selectedDoc.content}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-slate-400">
            <FileText className="w-12 h-12 mb-3" />
            <p className="text-sm">Select a document or create a new one</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default DocumentsView;
