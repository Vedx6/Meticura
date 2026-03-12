import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Loader2,
  MessageSquare,
  Plus,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../Auth/AuthProvider';

const CATEGORY_COLORS = {
  bug:       'bg-red-100 text-red-700',
  feature:   'bg-blue-100 text-blue-700',
  complaint: 'bg-amber-100 text-amber-700',
  other:     'bg-slate-100 text-slate-600',
};

const STATUS_CONFIG = {
  open:        { label: 'Open',        color: 'bg-slate-100 text-slate-700',   icon: MessageSquare },
  in_progress: { label: 'In Progress', color: 'bg-blue-100 text-blue-700',     icon: Clock },
  resolved:    { label: 'Resolved',    color: 'bg-green-100 text-green-700',   icon: CheckCircle2 },
  closed:      { label: 'Closed',      color: 'bg-slate-200 text-slate-500',   icon: X },
};

const PRIORITY_COLORS = {
  low:      'bg-slate-100 text-slate-500',
  medium:   'bg-amber-100 text-amber-600',
  high:     'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

const TicketsView = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.role === 'manager';

  const [tickets, setTickets]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [form, setForm] = useState({
    title: '', description: '', category: 'complaint', priority: 'medium',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterStatus)   params.status   = filterStatus;
      if (filterCategory) params.category = filterCategory;
      const res = await api.get('/api/v1/tickets/', { params });
      setTickets(res.data || []);
    } catch { setTickets([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchTickets(); }, [filterStatus, filterCategory]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setError(''); setSubmitting(true);
    try {
      await api.post('/api/v1/tickets/', form);
      setForm({ title: '', description: '', category: 'complaint', priority: 'medium' });
      setShowForm(false);
      await fetchTickets();
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === 'string' ? d : 'Failed to submit ticket');
    } finally { setSubmitting(false); }
  };

  const updateStatus = async (ticketId, newStatus) => {
    setUpdatingId(ticketId);
    try {
      await api.put(`/api/v1/tickets/${ticketId}`, { status: newStatus });
      await fetchTickets();
    } catch {}
    finally { setUpdatingId(null); }
  };

  const deleteTicket = async (ticketId) => {
    if (!window.confirm('Delete this ticket?')) return;
    try {
      await api.delete(`/api/v1/tickets/${ticketId}`);
      await fetchTickets();
    } catch (err) {
      window.alert(err.response?.data?.detail || 'Could not delete ticket');
    }
  };

  const counts = {
    open:        tickets.filter((t) => t.status === 'open').length,
    in_progress: tickets.filter((t) => t.status === 'in_progress').length,
    resolved:    tickets.filter((t) => t.status === 'resolved').length,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-extrabold text-[#0F172A] flex items-center gap-2">
          <Ticket className="w-6 h-6 text-indigo-500" /> Tickets
        </h2>
        <button onClick={() => { setShowForm(true); setError(''); }}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-medium transition-all duration-200 active:scale-[0.97] shadow-sm">
          <Plus className="w-4 h-4" /> New Ticket
        </button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { key: 'open',        label: 'Open',        color: 'bg-white/40 border-white/40 text-[#0F172A]' },
          { key: 'in_progress', label: 'In Progress', color: 'bg-blue-50 border-blue-200 text-blue-700' },
          { key: 'resolved',    label: 'Resolved',    color: 'bg-green-50 border-green-200 text-green-700' },
        ].map((s) => (
          <div key={s.key} className={`p-4 rounded-2xl border ${s.color} text-center cursor-pointer hover:opacity-80 transition-opacity`}
            onClick={() => setFilterStatus(filterStatus === s.key ? '' : s.key)}>
            <div className="text-3xl font-black">{counts[s.key]}</div>
            <div className="text-xs font-bold uppercase tracking-wider mt-1 opacity-70">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 bg-white/60 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 backdrop-blur-sm">
          <option value="">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}
          className="px-3 py-2 bg-white/60 border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 backdrop-blur-sm">
          <option value="">All Categories</option>
          <option value="bug">Bug</option>
          <option value="feature">Feature Request</option>
          <option value="complaint">Complaint</option>
          <option value="other">Other</option>
        </select>
        {(filterStatus || filterCategory) && (
          <button onClick={() => { setFilterStatus(''); setFilterCategory(''); }}
            className="px-3 py-2 border border-white/40 text-[#475569] rounded-xl text-sm hover:bg-white/60 transition-all duration-200 flex items-center gap-1">
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        )}
      </div>

      {/* New ticket form */}
      {showForm && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-[#0F172A]">Submit a Ticket</h3>
            <button onClick={() => setShowForm(false)} className="p-1 hover:bg-white/60 rounded-lg text-[#475569]">
              <X className="w-4 h-4" />
            </button>
          </div>
          {error && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          <form onSubmit={handleSubmit} className="space-y-3">
            <input type="text" placeholder="Title *" required value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <textarea placeholder="Description (optional)" rows={3} value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-4 py-3 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none" />
            <div className="grid grid-cols-2 gap-3">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="px-3 py-2.5 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="complaint">Complaint</option>
                <option value="bug">Bug</option>
                <option value="feature">Feature Request</option>
                <option value="other">Other</option>
              </select>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="px-3 py-2.5 bg-white/60 backdrop-blur-sm border border-white/40 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                <option value="low">Low Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="high">High Priority</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => setShowForm(false)}
                className="flex-1 py-2.5 border border-white/40 text-[#475569] rounded-xl text-sm font-medium hover:bg-white/60 transition-all duration-200">
                Cancel
              </button>
              <button type="submit" disabled={submitting}
                className="flex-1 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-sm font-bold transition-all duration-200 active:scale-[0.97] disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm">
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ticket list */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading tickets...
        </div>
      ) : tickets.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <Ticket className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No tickets found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((ticket) => {
            const sc = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.open;
            const StatusIcon = sc.icon;
            return (
              <div key={ticket.id} className="glass-card-hover p-5">
                <div className="flex items-start gap-4">
                  <StatusIcon className="w-5 h-5 text-[#475569] mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0F172A] truncate">{ticket.title}</p>
                        {ticket.description && (
                          <p className="text-sm text-[#475569] mt-0.5 line-clamp-2">{ticket.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${PRIORITY_COLORS[ticket.priority] || PRIORITY_COLORS.medium}`}>
                          {ticket.priority}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${CATEGORY_COLORS[ticket.category] || CATEGORY_COLORS.other}`}>
                          {ticket.category}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 mt-2 flex-wrap">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${sc.color}`}>
                        <StatusIcon className="w-2.5 h-2.5" />{sc.label}
                      </span>
                      <span className="text-xs text-[#475569]">by {ticket.submitted_by}</span>
                      <span className="text-xs text-[#475569]">
                        {new Date(ticket.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                      </span>
                      {ticket.assigned_to && (
                        <span className="text-xs text-indigo-600 font-medium">→ {ticket.assigned_to}</span>
                      )}
                    </div>
                  </div>

                  {/* Admin actions */}
                  {isAdmin && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <div className="relative group">
                        <button className="flex items-center gap-1 px-2 py-1.5 border border-white/40 text-[#475569] rounded-lg text-xs hover:bg-white/60 transition-all duration-200">
                          {updatingId === ticket.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ChevronDown className="w-3 h-3" />}
                          Status
                        </button>
                        <div className="absolute right-0 top-full mt-1 glass-modal z-20 py-1 w-36">
                          {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                            <button key={key} onClick={() => updateStatus(ticket.id, key)}
                              className={`w-full text-left px-3 py-2 text-xs hover:bg-white/60 transition-all duration-200 ${ticket.status === key ? 'font-bold text-indigo-600' : 'text-[#475569]'}`}>
                              {cfg.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <button onClick={() => deleteTicket(ticket.id)}
                        className="p-1.5 hover:bg-red-50 rounded-lg text-slate-300 hover:text-red-500 transition-colors">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* User: delete own open ticket */}
                  {!isAdmin && ticket.submitted_by === user?.email && ticket.status === 'open' && (
                    <button onClick={() => deleteTicket(ticket.id)}
                      className="p-1.5 hover:bg-red-50 rounded-lg text-slate-300 hover:text-red-500 transition-colors flex-shrink-0">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TicketsView;
