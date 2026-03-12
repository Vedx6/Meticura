import React, { useEffect, useState, useCallback } from 'react';
import { GitBranch, GitCommit, Loader2 } from 'lucide-react';
import api from '../../services/api';
import UserActivityPopup from './UserActivityPopup';

const BRANCH_COLORS = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

const GitGraph = () => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [popupUser, setPopupUser] = useState(null);
  const [popupAnchor, setPopupAnchor] = useState(null);

  const handleActorClick = useCallback((e, actor) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    setPopupUser(actor);
    setPopupAnchor(rect);
  }, []);

  const closePopup = useCallback(() => {
    setPopupUser(null);
    setPopupAnchor(null);
  }, []);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const res = await api.get('/api/v1/activity/', { params: { limit: 40 } });
        const raw = res.data?.activities || res.data || [];
        const data = (Array.isArray(raw) ? raw : []).filter(e => e.type === 'event' || e.type === 'pr');
        setEvents(data.slice(0, 20));
      } catch {
        setEvents([]);
      } finally {
        setLoading(false);
      }
    };
    fetchEvents();
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  // Build branch lanes from commit data
  const branchMap = {};
  let nextLane = 0;
  events.forEach(ev => {
    const branch = ev.title?.split('—')[1]?.trim() || ev.title?.split('—')[0]?.trim() || 'main';
    if (!(branch in branchMap)) {
      branchMap[branch] = nextLane++;
    }
  });
  const lanes = Math.max(Object.keys(branchMap).length, 1);

  const ROW_H = 52;
  const LANE_W = 28;
  const LEFT_PAD = 24;
  const svgW = LEFT_PAD + lanes * LANE_W + 16;
  const svgH = events.length * ROW_H + 20;

  const nodes = events.map((ev, i) => {
    const branch = ev.title?.split('—')[1]?.trim() || ev.title?.split('—')[0]?.trim() || 'main';
    const lane = branchMap[branch] || 0;
    const color = BRANCH_COLORS[lane % BRANCH_COLORS.length];
    return {
      ...ev,
      branch,
      lane,
      color,
      x: LEFT_PAD + lane * LANE_W,
      y: 16 + i * ROW_H,
    };
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
        <GitBranch className="w-4 h-4 text-indigo-500" />
        <h3 className="font-bold text-slate-800 text-sm">Git Graph</h3>
        <span className="text-xs text-slate-400 ml-2">{events.length} recent events</span>
      </div>

      {events.length === 0 ? (
        <div className="p-12 text-center text-sm text-slate-400">
          No git events yet. Sync from GitLab to populate the graph.
        </div>
      ) : (
        <div className="overflow-y-auto" style={{ maxHeight: 420 }}>
          <div className="flex">
            {/* SVG rail */}
            <div style={{ minWidth: svgW, width: svgW }}>
              <svg width={svgW} height={svgH} className="block">
                {/* Vertical lane lines */}
                {Object.entries(branchMap).map(([branch, lane]) => (
                  <line
                    key={branch}
                    x1={LEFT_PAD + lane * LANE_W}
                    y1={0}
                    x2={LEFT_PAD + lane * LANE_W}
                    y2={svgH}
                    stroke={BRANCH_COLORS[lane % BRANCH_COLORS.length]}
                    strokeWidth={2}
                    opacity={0.18}
                  />
                ))}

                {/* Connections between consecutive commits on same lane */}
                {nodes.map((node, i) => {
                  if (i === 0) return null;
                  const prev = nodes[i - 1];
                  if (prev.lane === node.lane) {
                    return (
                      <line
                        key={`edge-${i}`}
                        x1={prev.x} y1={prev.y}
                        x2={node.x} y2={node.y}
                        stroke={node.color}
                        strokeWidth={2}
                        opacity={0.5}
                      />
                    );
                  }
                  // Cross-lane: draw a curve
                  const midY = (prev.y + node.y) / 2;
                  return (
                    <path
                      key={`edge-${i}`}
                      d={`M${prev.x},${prev.y} C${prev.x},${midY} ${node.x},${midY} ${node.x},${node.y}`}
                      fill="none"
                      stroke={node.color}
                      strokeWidth={1.5}
                      opacity={0.4}
                    />
                  );
                })}

                {/* Commit dots */}
                {nodes.map((node, i) => (
                  <g key={i}>
                    <circle cx={node.x} cy={node.y} r={6} fill={node.color} stroke="white" strokeWidth={2} />
                    {node.type === 'pr' && (
                      <circle cx={node.x} cy={node.y} r={3} fill="white" />
                    )}
                  </g>
                ))}
              </svg>
            </div>

            {/* Text labels */}
            <div className="flex-1 min-w-0">
              {nodes.map((node, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 px-3 hover:bg-slate-50 transition-colors"
                  style={{ height: ROW_H }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-slate-800 font-medium truncate">
                      {node.description || node.title}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        {node.branch.slice(0, 24)}
                      </span>
                      <span
                        className="text-[10px] text-indigo-500 hover:text-indigo-700 cursor-pointer hover:underline font-medium"
                        onClick={(e) => handleActorClick(e, node.actor)}
                      >{node.actor}</span>
                      {node.timestamp && (
                        <span className="text-[10px] text-slate-300">
                          {new Date(node.timestamp).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex-shrink-0">
                    {node.type === 'pr' ? (
                      <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-purple-50 text-purple-600">MR</span>
                    ) : (
                      <GitCommit className="w-3.5 h-3.5 text-slate-300" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {popupUser && (
        <UserActivityPopup
          username={popupUser}
          onClose={closePopup}
          anchorRect={popupAnchor}
        />
      )}
    </div>
  );
};

export default GitGraph;
