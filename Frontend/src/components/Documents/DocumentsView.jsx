import React, { useEffect, useState } from 'react';
import { FileText, Plus, Search, Tag, Edit3, Trash2, X, Save, Clock } from 'lucide-react';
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

  useEffect(() => { fetchDocs(); }, [search, tagFilter]);

  const fetchDocs = async () => {
    try {
      const params = {};
      if (search) params.search = search;
      if (tagFilter) params.tag = tagFilter;
      const res = await api.get('/api/v1/documents/', { params });
      setDocuments(res.data.documents || []);
    } catch {}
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
          <button onClick={() => setShowNewForm(true)} className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search documents..."
            className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
          />
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-3">
            <button onClick={() => setTagFilter('')} className={`text-[10px] px-2 py-0.5 rounded-full ${!tagFilter ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500'}`}>All</button>
            {allTags.map(tag => (
              <button key={tag} onClick={() => setTagFilter(tag === tagFilter ? '' : tag)} className={`text-[10px] px-2 py-0.5 rounded-full ${tag === tagFilter ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>{tag}</button>
            ))}
          </div>
        )}

        <div className="space-y-1.5 overflow-y-auto flex-1">
          {documents.map(doc => (
            <div
              key={doc.id}
              onClick={() => { setSelectedDoc(doc); setEditing(false); }}
              className={`p-3 rounded-lg border cursor-pointer transition-colors ${selectedDoc?.id === doc.id ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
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
                    <span key={t} className="text-[9px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">{t}</span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Document content / editor */}
      <div className="flex-1 bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
        {showNewForm ? (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800">New Document</h3>
              <button onClick={() => setShowNewForm(false)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
            </div>
            <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Title" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            <textarea value={newContent} onChange={(e) => setNewContent(e.target.value)} placeholder="Write your document content (Markdown supported)..." rows={12} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none" />
            <input value={newTags} onChange={(e) => setNewTags(e.target.value)} placeholder="Tags (comma separated)" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
            <button onClick={createDoc} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-indigo-700 flex items-center gap-2">
              <Save className="w-4 h-4" /> Create Document
            </button>
          </div>
        ) : selectedDoc ? (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              {editing ? (
                <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="text-lg font-bold text-slate-800 border border-slate-200 rounded px-2 py-1 flex-1 mr-3" />
              ) : (
                <h3 className="text-lg font-bold text-slate-800">{selectedDoc.title}</h3>
              )}
              <div className="flex items-center gap-2">
                {editing ? (
                  <>
                    <button onClick={updateDoc} className="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded-lg hover:bg-indigo-700 flex items-center gap-1"><Save className="w-3 h-3" /> Save</button>
                    <button onClick={() => setEditing(false)} className="text-xs text-slate-500 hover:text-slate-700 px-2 py-1.5">Cancel</button>
                  </>
                ) : (
                  <button onClick={startEdit} className="text-xs text-indigo-600 hover:text-indigo-800 flex items-center gap-1"><Edit3 className="w-3 h-3" /> Edit</button>
                )}
              </div>
            </div>
            <div className="px-6 py-2 flex items-center gap-3 border-b border-slate-50 text-[10px] text-slate-400">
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
                  <textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={20} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none" />
                  <input value={editTags} onChange={(e) => setEditTags(e.target.value)} placeholder="Tags (comma separated)" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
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
