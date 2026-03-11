import React, { useEffect, useState } from 'react';
import {
  AlertTriangle, Calendar, ChevronLeft, ChevronRight,
  Clock, GitPullRequest, Loader2, User, Users,
} from 'lucide-react';
import api from '../../services/api';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const STATUS_COLORS = {
  open: 'bg-slate-200 text-slate-700',
  in_progress: 'bg-blue-200 text-blue-800',
  review: 'bg-amber-200 text-amber-800',
  done: 'bg-green-200 text-green-800',
  blocked: 'bg-red-200 text-red-800',
};

const PRIORITY_DOT = {
  critical: 'bg-red-500',
  high: 'bg-orange-400',
  medium: 'bg-amber-400',
  low: 'bg-slate-300',
};

const RISK_COLORS = {
  HIGH: 'bg-red-100 text-red-700 border-red-300',
  MEDIUM: 'bg-amber-100 text-amber-700 border-amber-300',
  LOW: 'bg-green-100 text-green-700 border-green-300',
};

function getWeekDates(offset) {
  const now = new Date();
  const day = now.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset + offset * 7);
  return DAYS.map((_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

function isSameDay(dateStr, refDate) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth() &&
    d.getDate() === refDate.getDate()
  );
}

function isInWeek(dateStr, weekDates) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const start = weekDates[0];
  const end = weekDates[4];
  end.setHours(23, 59, 59);
  return d >= start && d <= end;
}

function formatDeadlineBadge(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const now = new Date();
  const diff = Math.ceil((d - now) / 86400000);
  const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (diff < 0) return { label, cls: 'text-red-600 font-bold', overdue: true };
  if (diff <= 1) return { label, cls: 'text-amber-600 font-bold', overdue: false };
  return { label, cls: 'text-slate-400', overdue: false };
}

const TeamPlanner = () => {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gitlabSchedule, setGitlabSchedule] = useState([]);
  const [gitlabLoading, setGitlabLoading] = useState(false);
  const [weekOffset, setWeekOffset] = useState(0);

  const weekDates = getWeekDates(weekOffset);
  const weekLabel = `${weekDates[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${weekDates[4].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

  useEffect(() => {
    fetchMembersAndTasks();
    fetchGitLabSchedule();
  }, []);

  const fetchMembersAndTasks = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/v1/planner/members-tasks');
      setMembers(res.data.members || []);
    } catch {
      setMembers([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchGitLabSchedule = async () => {
    setGitlabLoading(true);
    try {
      const res = await api.get('/api/v1/planner/team-schedule');
      setGitlabSchedule(res.data.members || []);
    } catch {
      setGitlabSchedule([]);
    } finally {
      setGitlabLoading(false);
    }
  };

  // Tasks for a member that have a deadline on this specific weekday
  const getTasksForDay = (memberTasks, dayDate) =>
    memberTasks.filter((t) => isSameDay(t.deadline, dayDate));

  // Tasks with no deadline (show in first non-done column as "unscheduled" row)
  const getUnscheduledTasks = (memberTasks) =>
    memberTasks.filter((t) => !t.deadline && t.status !== 'done');

  // Total planned hours estimate
  const totalHours = (memberTasks) => memberTasks.length * 2;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Team Planner</h2>
          <p className="text-sm text-slate-500 mt-0.5">Weekly overview of team workload and task distribution</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setWeekOffset((w) => w - 1)} className="p-1.5 rounded-lg hover:bg-slate-100">
            <ChevronLeft className="w-4 h-4 text-slate-600" />
          </button>
          <span className="text-sm font-medium text-slate-700 min-w-[200px] text-center">{weekLabel}</span>
          <button onClick={() => setWeekOffset((w) => w + 1)} className="p-1.5 rounded-lg hover:bg-slate-100">
            <ChevronRight className="w-4 h-4 text-slate-600" />
          </button>
          {weekOffset !== 0 && (
            <button onClick={() => setWeekOffset(0)} className="text-xs text-indigo-600 hover:text-indigo-800 ml-2">
              Today
            </button>
          )}
        </div>
      </div>

      {/* Calendar grid */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Header row */}
        <div className="grid grid-cols-[180px_repeat(5,1fr)] border-b border-slate-200">
          <div className="px-4 py-3 bg-slate-50 flex items-center gap-2">
            <User className="w-4 h-4 text-slate-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Team Member</span>
          </div>
          {DAYS.map((day, i) => {
            const d = weekDates[i];
            const isToday = d.toDateString() === new Date().toDateString();
            return (
              <div key={day} className={`px-3 py-3 text-center border-l border-slate-100 ${isToday ? 'bg-indigo-50' : 'bg-slate-50'}`}>
                <span className={`text-xs font-bold uppercase tracking-wider ${isToday ? 'text-indigo-600' : 'text-slate-500'}`}>{day}</span>
                <span className={`block text-[10px] mt-0.5 ${isToday ? 'text-indigo-500 font-bold' : 'text-slate-400'}`}>
                  {d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                </span>
              </div>
            );
          })}
        </div>

        {/* Loading */}
        {loading && (
          <div className="py-12 flex items-center justify-center text-slate-400 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading team data...
          </div>
        )}

        {/* Empty state */}
        {!loading && members.length === 0 && (
          <div className="py-12 text-center">
            <Users className="w-10 h-10 mx-auto text-slate-200 mb-3" />
            <p className="text-sm text-slate-400">No team members found.</p>
            <p className="text-xs text-slate-300 mt-1">Add members via Team Workload or assign tasks in Projects.</p>
          </div>
        )}

        {/* Member rows */}
        {!loading && members.map((member) => {
          const allTasks = member.tasks || [];
          const unscheduled = getUnscheduledTasks(allTasks);
          return (
            <div key={member.member_name} className="border-b border-slate-100 last:border-0">
              <div className="grid grid-cols-[180px_repeat(5,1fr)] hover:bg-slate-50/50 min-h-[64px]">
                {/* Name cell */}
                <div className="px-4 py-3 flex items-center gap-3">
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-400 to-indigo-600 flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                    {member.display_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <span className="text-sm font-medium text-slate-700 block truncate">{member.display_name}</span>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Clock className="w-2.5 h-2.5" /> {totalHours(allTasks)}h planned
                    </span>
                  </div>
                </div>

                {/* Day cells */}
                {DAYS.map((_, dayIdx) => {
                  const dayDate = weekDates[dayIdx];
                  const dayTasks = getTasksForDay(allTasks, dayDate);
                  const isToday = dayDate.toDateString() === new Date().toDateString();
                  return (
                    <div
                      key={dayIdx}
                      className={`px-2 py-2 border-l border-slate-100 min-h-[64px] ${isToday ? 'bg-indigo-50/30' : ''}`}
                    >
                      {dayTasks.map((task) => {
                        const statusKey = (task.status || 'open').toLowerCase().replace(/\s+/g, '_');
                        const dl = formatDeadlineBadge(task.deadline);
                        const priorityDot = PRIORITY_DOT[task.priority] || PRIORITY_DOT.medium;
                        return (
                          <div
                            key={task.id}
                            className={`text-[10px] font-medium px-2 py-1 rounded mb-1 ${STATUS_COLORS[statusKey] || STATUS_COLORS.open}`}
                            title={`${task.title}${task.deadline ? ` · Due ${dl?.label}` : ''}`}
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${priorityDot}`} />
                              <span className="truncate">{task.title}</span>
                            </div>
                            {dl && (
                              <span className={`block text-[9px] mt-0.5 ${dl.cls}`}>
                                {dl.overdue ? '⚠ ' : ''}{dl.label}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Unscheduled tasks row */}
              {unscheduled.length > 0 && (
                <div className="grid grid-cols-[180px_1fr] border-t border-dashed border-slate-100 bg-slate-50/50">
                  <div className="px-4 py-1.5 flex items-center">
                    <span className="text-[10px] text-slate-400 italic">no deadline</span>
                  </div>
                  <div className="px-2 py-1.5 flex flex-wrap gap-1">
                    {unscheduled.map((task) => {
                      const statusKey = (task.status || 'open').toLowerCase().replace(/\s+/g, '_');
                      return (
                        <div
                          key={task.id}
                          className={`text-[10px] font-medium px-2 py-0.5 rounded ${STATUS_COLORS[statusKey] || STATUS_COLORS.open}`}
                          title={task.title}
                        >
                          {task.title}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 mt-4 px-1">
        {Object.entries(STATUS_COLORS).map(([key, cls]) => (
          <div key={key} className="flex items-center gap-1.5">
            <div className={`w-2.5 h-2.5 rounded ${cls.split(' ')[0]}`} />
            <span className="text-[10px] text-slate-500 capitalize">{key.replace('_', ' ')}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5 ml-2">
          <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
          <span className="text-[10px] text-slate-500">critical</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-orange-400" />
          <span className="text-[10px] text-slate-500">high</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
          <span className="text-[10px] text-slate-500">medium</span>
        </div>
      </div>

      {/* GitLab Assignments Section */}
      <div className="mt-8">
        <div className="flex items-center gap-2 mb-4">
          <GitPullRequest className="w-5 h-5 text-purple-500" />
          <h3 className="text-lg font-bold text-slate-800">GitLab Assignments</h3>
          {gitlabLoading && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
        </div>

        {gitlabSchedule.length === 0 && !gitlabLoading && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-center">
            <GitPullRequest className="w-8 h-8 mx-auto text-slate-300 mb-2" />
            <p className="text-sm text-slate-400">
              No GitLab data available. Add team members with GitLab usernames in Team settings.
            </p>
          </div>
        )}

        {gitlabSchedule.length > 0 && (
          <div className="space-y-4">
            {gitlabSchedule.map((memberData) => {
              const riskLvl = memberData.avg_risk_score > 0.6 ? 'HIGH' : memberData.avg_risk_score > 0.3 ? 'MEDIUM' : 'LOW';
              return (
                <div key={memberData.gitlab_username} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center text-sm font-bold">
                        {(memberData.full_name || memberData.gitlab_username).charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <span className="text-sm font-bold text-slate-800">{memberData.full_name || memberData.gitlab_username}</span>
                        <span className="text-xs text-slate-400 ml-2">@{memberData.gitlab_username}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-500">{memberData.mr_count} MRs · {memberData.issue_count} issues</span>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${RISK_COLORS[riskLvl]}`}>
                        <AlertTriangle className="w-2.5 h-2.5 inline mr-0.5" />
                        Risk: {riskLvl}
                      </span>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-50">
                    {(memberData.open_mrs || []).slice(0, 5).map((mr) => {
                      const mrRisk = mr.ml_risk;
                      const mrRiskLvl = mrRisk?.label || 'LOW';
                      return (
                        <div key={mr.id} className="px-4 py-2 flex items-center justify-between hover:bg-slate-50">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <GitPullRequest className="w-3.5 h-3.5 text-purple-400 flex-shrink-0" />
                            <a href={mr.web_url} target="_blank" rel="noopener noreferrer"
                              className="text-sm text-slate-700 hover:text-indigo-600 truncate">
                              !{mr.iid}: {mr.title}
                            </a>
                            {mr.draft && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">DRAFT</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                            <span className="text-[10px] text-slate-400">{mr.source_branch}</span>
                            {mrRisk && (
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${RISK_COLORS[mrRiskLvl] || RISK_COLORS.LOW}`}>
                                {mrRiskLvl} {mrRisk.probability != null ? `(${Math.round(mrRisk.probability * 100)}%)` : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {(memberData.assigned_issues || []).slice(0, 3).map((issue) => (
                      <div key={issue.id} className="px-4 py-2 flex items-center justify-between hover:bg-slate-50">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Calendar className="w-3.5 h-3.5 text-blue-400 flex-shrink-0" />
                          <a href={issue.web_url} target="_blank" rel="noopener noreferrer"
                            className="text-sm text-slate-700 hover:text-indigo-600 truncate">
                            #{issue.iid}: {issue.title}
                          </a>
                        </div>
                        <div className="flex gap-1">
                          {(issue.labels || []).slice(0, 2).map((l) => (
                            <span key={l} className="text-[9px] px-1.5 py-0.5 bg-indigo-50 text-indigo-600 rounded">{l}</span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamPlanner;
