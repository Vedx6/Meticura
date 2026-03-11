import React, { useState } from 'react';
import { X } from 'lucide-react';

const toNonNegativeInt = (value) => {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
};

const AddMemberModal = ({ member, onSave, onClose }) => {
  const isEditing = Boolean(member);
  const [form, setForm] = useState({
    member_name: member?.member_name || '',
    task_count: member?.task_count ?? 0,
    blocked_count: member?.blocked_count ?? 0,
    pr_count: member?.pr_count ?? 0,
    expertise_score: member?.expertise_score ?? 0,
  });

  const onFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!form.member_name.trim()) {
      return;
    }

    onSave({
      ...form,
      member_name: form.member_name.trim(),
      task_count: toNonNegativeInt(form.task_count),
      blocked_count: toNonNegativeInt(form.blocked_count),
      pr_count: toNonNegativeInt(form.pr_count),
      expertise_score: Number(form.expertise_score) || 0,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-slate-200"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center">
          <h3 className="font-bold text-slate-800">{isEditing ? 'Edit Member' : 'Add Team Member'}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" type="button">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Name</label>
            <input
              type="text"
              required
              value={form.member_name}
              disabled={isEditing}
              onChange={(event) => onFieldChange('member_name', event.target.value)}
              className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tasks</label>
              <input
                type="number"
                min="0"
                value={form.task_count}
                onChange={(event) => onFieldChange('task_count', event.target.value)}
                className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">PRs</label>
              <input
                type="number"
                min="0"
                value={form.pr_count}
                onChange={(event) => onFieldChange('pr_count', event.target.value)}
                className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Blocked</label>
              <input
                type="number"
                min="0"
                value={form.blocked_count}
                onChange={(event) => onFieldChange('blocked_count', event.target.value)}
                className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Expertise Score</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.expertise_score}
              onChange={(event) => onFieldChange('expertise_score', event.target.value)}
              className="w-full mt-1 px-3 py-2 bg-slate-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-colors"
          >
            {isEditing ? 'Update Member' : 'Add Member'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddMemberModal;
