import React, { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Obsidian-style force-directed knowledge graph.
 * Renders developer + file nodes with physics simulation,
 * drag support, zoom/pan, and glow-on-hover.
 */

const NODE_TYPES = {
  developer: { radius: 18, fontWeight: 700, fontSize: 10 },
  file: { radius: 8, fontWeight: 500, fontSize: 7 },
};

const DEV_PALETTE = ['#818cf8', '#38bdf8', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#f472b6', '#2dd4bf', '#fb923c', '#a3e635'];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function buildGraphData(entries, grouped) {
  const devList = Object.keys(grouped);
  const nodes = [];
  const links = [];
  const nodeMap = {};

  // Developer nodes
  devList.forEach((dev, i) => {
    const id = `dev:${dev}`;
    nodes.push({
      id,
      label: dev.split(/[\s@._-]/)[0].slice(0, 14),
      fullLabel: dev,
      type: 'developer',
      color: DEV_PALETTE[i % DEV_PALETTE.length],
      x: 400 + (Math.random() - 0.5) * 300,
      y: 300 + (Math.random() - 0.5) * 200,
      vx: 0,
      vy: 0,
    });
    nodeMap[id] = nodes[nodes.length - 1];
  });

  // File nodes + edges
  const topEntries = devList.flatMap(dev =>
    (grouped[dev] || [])
      .filter(f => (f.expertise_score || 0) > 0)
      .sort((a, b) => b.expertise_score - a.expertise_score)
      .slice(0, 6)
      .map(f => ({ ...f, developer: dev }))
  );

  const uniqueFiles = [...new Set(topEntries.map(e => e.file_path))].slice(0, 60);
  uniqueFiles.forEach((file, i) => {
    const id = `file:${file}`;
    const shortName = file.split('/').pop().slice(0, 20);
    nodes.push({
      id,
      label: shortName,
      fullLabel: file,
      type: 'file',
      color: '#94a3b8',
      x: 400 + (Math.random() - 0.5) * 500,
      y: 300 + (Math.random() - 0.5) * 400,
      vx: 0,
      vy: 0,
    });
    nodeMap[id] = nodes[nodes.length - 1];
  });

  // Build links
  for (const entry of topEntries) {
    const sourceId = `dev:${entry.developer}`;
    const targetId = `file:${entry.file_path}`;
    if (nodeMap[sourceId] && nodeMap[targetId]) {
      const devIdx = devList.indexOf(entry.developer);
      links.push({
        source: nodeMap[sourceId],
        target: nodeMap[targetId],
        strength: entry.expertise_score || 0.1,
        color: DEV_PALETTE[devIdx % DEV_PALETTE.length],
      });
    }
  }

  return { nodes, links };
}

export default function ObsidianGraph({ entries, grouped }) {
  const canvasRef = useRef(null);
  const graphRef = useRef(null);
  const animRef = useRef(null);
  const [hovered, setHovered] = useState(null);
  const [dragging, setDragging] = useState(null);
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });
  const transformRef = useRef(transform);
  const draggingRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const panRef = useRef(null);
  const sizeRef = useRef({ w: 800, h: 560 });

  // Build graph once
  useEffect(() => {
    graphRef.current = buildGraphData(entries, grouped);
  }, [entries, grouped]);

  // Keep ref in sync
  useEffect(() => { transformRef.current = transform; }, [transform]);
  useEffect(() => { draggingRef.current = dragging; }, [dragging]);

  // Screen ↔ world transforms
  const toWorld = useCallback((sx, sy) => {
    const t = transformRef.current;
    return [(sx - t.x) / t.k, (sy - t.y) / t.k];
  }, []);

  // Force simulation tick
  const tick = useCallback(() => {
    const g = graphRef.current;
    if (!g) return;
    const { nodes, links } = g;
    const W = sizeRef.current.w;
    const H = sizeRef.current.h;
    const alpha = 0.3;
    const repulsion = 2200;
    const linkStrength = 0.015;
    const damping = 0.88;
    const center = { x: W / 2, y: H / 2 };
    const gravity = 0.008;

    // Repulsion (all pairs)
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = repulsion / (dist * dist);
        const fx = (dx / dist) * force * alpha;
        const fy = (dy / dist) * force * alpha;
        a.vx -= fx; a.vy -= fy;
        b.vx += fx; b.vy += fy;
      }
    }

    // Link attraction
    for (const link of links) {
      const dx = link.target.x - link.source.x;
      const dy = link.target.y - link.source.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const idealDist = 120;
      const force = (dist - idealDist) * linkStrength * (link.strength + 0.1);
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      link.source.vx += fx; link.source.vy += fy;
      link.target.vx -= fx; link.target.vy -= fy;
    }

    // Center gravity
    for (const node of nodes) {
      node.vx += (center.x - node.x) * gravity;
      node.vy += (center.y - node.y) * gravity;
    }

    // Apply velocity
    for (const node of nodes) {
      if (draggingRef.current === node.id) continue;
      node.vx *= damping;
      node.vy *= damping;
      node.x += node.vx;
      node.y += node.vy;
      node.x = clamp(node.x, 30, W - 30);
      node.y = clamp(node.y, 30, H - 30);
    }
  }, []);

  // Drawing
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const g = graphRef.current;
    if (!canvas || !g) return;
    const ctx = canvas.getContext('2d');
    const { w, h } = sizeRef.current;
    const t = transformRef.current;
    const dpr = window.devicePixelRatio || 1;

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Dark background (Obsidian style)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // Subtle dot grid
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(t.k, t.k);
    const step = 40;
    ctx.fillStyle = 'rgba(100,116,139,0.1)';
    const startX = Math.floor(-t.x / t.k / step) * step;
    const startY = Math.floor(-t.y / t.k / step) * step;
    const endX = startX + w / t.k + step;
    const endY = startY + h / t.k + step;
    for (let x = startX; x < endX; x += step) {
      for (let y = startY; y < endY; y += step) {
        ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
      }
    }

    const connectedToHovered = new Set();
    if (hovered) {
      for (const link of g.links) {
        if (link.source.id === hovered || link.target.id === hovered) {
          connectedToHovered.add(link.source.id);
          connectedToHovered.add(link.target.id);
        }
      }
    }

    // Links
    for (const link of g.links) {
      const isActive = hovered && (link.source.id === hovered || link.target.id === hovered);
      const dimmed = hovered && !isActive;
      ctx.beginPath();
      ctx.moveTo(link.source.x, link.source.y);
      ctx.lineTo(link.target.x, link.target.y);
      ctx.strokeStyle = isActive ? link.color : (dimmed ? 'rgba(100,116,139,0.06)' : 'rgba(100,116,139,0.2)');
      ctx.lineWidth = isActive ? Math.max(1.5, link.strength * 4) : Math.max(0.5, link.strength * 1.5);
      ctx.stroke();
    }

    // Nodes
    for (const node of g.nodes) {
      const cfg = NODE_TYPES[node.type];
      const isHovered = hovered === node.id;
      const isConnected = connectedToHovered.has(node.id);
      const dimmed = hovered && !isHovered && !isConnected;
      const r = cfg.radius * (isHovered ? 1.3 : 1);

      // Glow
      if (isHovered || isConnected) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 12, 0, Math.PI * 2);
        const grad = ctx.createRadialGradient(node.x, node.y, r, node.x, node.y, r + 12);
        grad.addColorStop(0, node.type === 'developer' ? `${node.color}55` : 'rgba(148,163,184,0.3)');
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      }

      // Circle
      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fillStyle = dimmed ? 'rgba(51,65,85,0.3)' : (
        node.type === 'developer' ? node.color : '#334155'
      );
      ctx.fill();
      ctx.strokeStyle = dimmed ? 'rgba(51,65,85,0.15)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Label
      if (!dimmed || isHovered || isConnected) {
        ctx.font = `${cfg.fontWeight} ${cfg.fontSize}px ui-sans-serif, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (node.type === 'developer') {
          // Letter inside circle
          ctx.fillStyle = '#fff';
          ctx.font = `700 ${r * 0.8}px ui-sans-serif, system-ui, sans-serif`;
          ctx.fillText(node.fullLabel[0].toUpperCase(), node.x, node.y);
          // Name below
          ctx.fillStyle = isHovered ? '#e2e8f0' : 'rgba(203,213,225,0.7)';
          ctx.font = `600 ${cfg.fontSize}px ui-sans-serif, system-ui, sans-serif`;
          ctx.fillText(node.label, node.x, node.y + r + 12);
        } else {
          // File name below
          ctx.fillStyle = isHovered ? '#e2e8f0' : 'rgba(148,163,184,0.6)';
          ctx.fillText(node.label, node.x, node.y + r + 8);
        }
      }
    }

    ctx.restore();
  }, [hovered]);

  // Animation loop
  useEffect(() => {
    let running = true;
    const loop = () => {
      if (!running) return;
      tick();
      draw();
      animRef.current = requestAnimationFrame(loop);
    };
    loop();
    return () => { running = false; cancelAnimationFrame(animRef.current); };
  }, [tick, draw]);

  // Resize observer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    const obs = new ResizeObserver(([entry]) => {
      sizeRef.current = { w: entry.contentRect.width, h: entry.contentRect.height };
    });
    obs.observe(parent);
    sizeRef.current = { w: parent.clientWidth, h: parent.clientHeight };
    return () => obs.disconnect();
  }, []);

  // Hit test
  const hitTest = useCallback((ex, ey) => {
    const g = graphRef.current;
    if (!g) return null;
    const [wx, wy] = toWorld(ex, ey);
    for (let i = g.nodes.length - 1; i >= 0; i--) {
      const n = g.nodes[i];
      const r = NODE_TYPES[n.type].radius * 1.4;
      const dx = wx - n.x, dy = wy - n.y;
      if (dx * dx + dy * dy < r * r) return n;
    }
    return null;
  }, [toWorld]);

  // Mouse handlers
  const handleMouseDown = useCallback((e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const ex = e.clientX - rect.left;
    const ey = e.clientY - rect.top;
    const node = hitTest(ex, ey);
    if (node) {
      setDragging(node.id);
    } else {
      panRef.current = { startX: e.clientX, startY: e.clientY, tx: transformRef.current.x, ty: transformRef.current.y };
    }
    mouseRef.current = { x: e.clientX, y: e.clientY };
  }, [hitTest]);

  const handleMouseMove = useCallback((e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const ex = e.clientX - rect.left;
    const ey = e.clientY - rect.top;

    if (draggingRef.current) {
      const g = graphRef.current;
      if (g) {
        const node = g.nodes.find(n => n.id === draggingRef.current);
        if (node) {
          const [wx, wy] = toWorld(ex, ey);
          node.x = wx;
          node.y = wy;
          node.vx = 0;
          node.vy = 0;
        }
      }
    } else if (panRef.current) {
      const dx = e.clientX - panRef.current.startX;
      const dy = e.clientY - panRef.current.startY;
      setTransform(prev => ({ ...prev, x: panRef.current.tx + dx, y: panRef.current.ty + dy }));
    } else {
      const node = hitTest(ex, ey);
      setHovered(node ? node.id : null);
      canvasRef.current.style.cursor = node ? 'grab' : 'default';
    }
  }, [hitTest, toWorld]);

  const handleMouseUp = useCallback(() => {
    setDragging(null);
    panRef.current = null;
  }, []);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setTransform(prev => {
      const newK = clamp(prev.k * delta, 0.3, 3);
      const ratio = newK / prev.k;
      return {
        k: newK,
        x: mx - (mx - prev.x) * ratio,
        y: my - (my - prev.y) * ratio,
      };
    });
  }, []);

  return (
    <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden relative" style={{ height: 540 }}>
      <canvas
        ref={canvasRef}
        className="w-full h-full block"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      />

      {/* Overlay legend */}
      <div className="absolute top-3 right-3 flex items-center gap-3 text-[10px] text-slate-500 bg-slate-900/80 backdrop-blur px-3 py-1.5 rounded-lg border border-slate-800">
        <span className="flex items-center gap-1"><span className="inline-block w-2.5 h-2.5 rounded-full bg-indigo-400" />Developer</span>
        <span className="flex items-center gap-1"><span className="inline-block w-2 h-2 rounded-full bg-slate-500" />File</span>
        <span>Scroll to zoom · Drag to pan</span>
      </div>

      {/* Hovered tooltip */}
      {hovered && (() => {
        const g = graphRef.current;
        const node = g?.nodes.find(n => n.id === hovered);
        if (!node) return null;
        const connections = g.links.filter(l => l.source.id === hovered || l.target.id === hovered).length;
        return (
          <div className="absolute bottom-3 left-3 text-xs text-slate-300 bg-slate-900/90 backdrop-blur px-3 py-2 rounded-lg border border-slate-800 max-w-xs">
            <p className="font-bold text-white">{node.fullLabel}</p>
            <p className="text-slate-400">{node.type === 'developer' ? 'Developer' : 'File'} · {connections} connection{connections !== 1 ? 's' : ''}</p>
          </div>
        );
      })()}
    </div>
  );
}
