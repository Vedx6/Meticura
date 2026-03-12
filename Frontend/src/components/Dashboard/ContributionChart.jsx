import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Loader2 } from 'lucide-react';
import api from '../../services/api';

const LEVELS = [
  { min: 0, max: 0, color: '#ebedf0' },
  { min: 1, max: 2, color: '#9be9a8' },
  { min: 3, max: 5, color: '#40c463' },
  { min: 6, max: 9, color: '#30a14e' },
  { min: 10, max: Infinity, color: '#216e39' },
];

function getColor(count) {
  for (const level of LEVELS) {
    if (count >= level.min && count <= level.max) return level.color;
  }
  return LEVELS[0].color;
}

function buildCalendarData(dailyTrend) {
  const commitMap = {};
  for (const d of dailyTrend) {
    commitMap[d.date] = d.commits;
  }

  const today = new Date();
  const weeks = [];
  // Go back ~52 weeks
  const start = new Date(today);
  start.setDate(start.getDate() - 363);
  // Align to Sunday
  start.setDate(start.getDate() - start.getDay());

  let current = new Date(start);
  let week = [];

  while (current <= today) {
    const dateStr = current.toISOString().slice(0, 10);
    week.push({
      date: dateStr,
      count: commitMap[dateStr] || 0,
      day: current.getDay(),
    });

    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
    current.setDate(current.getDate() + 1);
  }
  if (week.length > 0) {
    weeks.push(week);
  }
  return weeks;
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ContributionChart = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tooltip, setTooltip] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await api.get('/api/v1/analytics/commits?days=365');
        setData(res.data);
      } catch {
        setData({ daily_trend: [], top_contributors: [], total: 0 });
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const weeks = useMemo(() => {
    if (!data) return [];
    return buildCalendarData(data.daily_trend || []);
  }, [data]);

  const totalCommits = data?.total || 0;
  const topContributors = data?.top_contributors?.slice(0, 5) || [];

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  const CELL = 11;
  const GAP = 2;
  const cellSize = CELL + GAP;
  const svgW = weeks.length * cellSize + 32;
  const svgH = 7 * cellSize + 24;

  // Month markers
  const monthMarkers = [];
  let lastMonth = -1;
  weeks.forEach((week, wi) => {
    const firstDay = week[0];
    if (firstDay) {
      const m = new Date(firstDay.date).getMonth();
      if (m !== lastMonth) {
        monthMarkers.push({ x: wi * cellSize + 28, label: MONTH_LABELS[m] });
        lastMonth = m;
      }
    }
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-emerald-500" />
          <h3 className="font-bold text-slate-800 text-sm">Contribution Activity</h3>
          <span className="text-xs text-slate-400 ml-2">{totalCommits} commits in the last year</span>
        </div>
        <div className="flex items-center gap-1 text-[10px] text-slate-400">
          <span>Less</span>
          {LEVELS.map((l, i) => (
            <span key={i} className="inline-block rounded-sm" style={{ width: 10, height: 10, backgroundColor: l.color }} />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="px-5 py-4 overflow-x-auto relative" style={{ WebkitOverflowScrolling: 'touch' }}>
        <svg width={svgW} height={svgH} className="block">
          {/* Day labels */}
          <text x={12} y={1 * cellSize + 18} fontSize="9" fill="#9ca3af" textAnchor="end">Mon</text>
          <text x={12} y={3 * cellSize + 18} fontSize="9" fill="#9ca3af" textAnchor="end">Wed</text>
          <text x={12} y={5 * cellSize + 18} fontSize="9" fill="#9ca3af" textAnchor="end">Fri</text>

          {/* Month labels */}
          {monthMarkers.map((m, i) => (
            <text key={i} x={m.x} y={10} fontSize="9" fill="#9ca3af">{m.label}</text>
          ))}

          {/* Cells */}
          {weeks.map((week, wi) =>
            week.map((day, di) => (
              <rect
                key={`${wi}-${di}`}
                x={wi * cellSize + 28}
                y={di * cellSize + 16}
                width={CELL}
                height={CELL}
                rx={2}
                fill={getColor(day.count)}
                className="cursor-pointer"
                style={{ transition: 'fill 0.15s' }}
                onMouseEnter={(e) => {
                  const rect = e.target.getBoundingClientRect();
                  setTooltip({
                    x: rect.left + rect.width / 2,
                    y: rect.top - 8,
                    date: day.date,
                    count: day.count,
                  });
                }}
                onMouseLeave={() => setTooltip(null)}
              />
            ))
          )}
        </svg>

        {/* Tooltip */}
        {tooltip && (
          <div
            className="fixed z-50 px-2.5 py-1.5 bg-slate-900 text-white text-xs rounded-lg shadow-lg pointer-events-none"
            style={{
              left: tooltip.x,
              top: tooltip.y,
              transform: 'translate(-50%, -100%)',
            }}
          >
            <span className="font-bold">{tooltip.count} commit{tooltip.count !== 1 ? 's' : ''}</span>
            <span className="text-slate-300 ml-1.5">{tooltip.date}</span>
          </div>
        )}
      </div>

      {/* Top contributors strip */}
      {topContributors.length > 0 && (
        <div className="px-5 py-3 border-t border-slate-100 flex items-center gap-4 overflow-x-auto">
          <span className="text-[10px] font-bold uppercase text-slate-400 tracking-wider flex-shrink-0">Top contributors</span>
          {topContributors.map((c, i) => (
            <div key={i} className="flex items-center gap-1.5 flex-shrink-0">
              <div className="w-5 h-5 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-[9px] font-bold">
                {(c.author || '?')[0].toUpperCase()}
              </div>
              <span className="text-xs text-slate-700 font-medium">{c.author}</span>
              <span className="text-[10px] text-slate-400">{c.commits}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ContributionChart;
