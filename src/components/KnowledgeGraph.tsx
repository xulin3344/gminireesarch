import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GraphData, GraphNode } from '@shared/types';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  Maximize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface SimNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

interface Props {
  data: GraphData;
  onSelectReport: (id: string) => void;
  onOpenLocalFile: (relPath: string, target: 'file' | 'folder') => void;
}

export const KnowledgeGraph: React.FC<Props> = ({
  data,
  onSelectReport,
  onOpenLocalFile,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [nodes, setNodes] = useState<SimNode[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const width = 920;
  const height = 560;

  useEffect(() => {
    const cx = width / 2;
    const cy = height / 2;
    const count = Math.max(data.nodes.length, 1);

    // Deterministic circular initialization + quick force relaxation
    const simNodes: SimNode[] = data.nodes.map((n, i) => {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const dist = count === 1 ? 0 : Math.min(200, 95 + count * 14);
      return {
        ...n,
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        vx: 0,
        vy: 0,
        radius: Math.min(34, Math.max(18, 16 + n.atomCount * 1.6 + n.outputCount * 2)),
      };
    });

    const nodeMap = new Map(simNodes.map((n) => [n.id, n]));

    // Run 90 lightweight force ticks synchronously for crisp initial layout
    for (let iter = 0; iter < 90; iter++) {
      // Repulsion
      for (let i = 0; i < simNodes.length; i++) {
        for (let j = i + 1; j < simNodes.length; j++) {
          const a = simNodes[i];
          const b = simNodes[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 1;
          const force = 5200 / (dist * dist);
          dx = (dx / dist) * force;
          dy = (dy / dist) * force;
          a.vx -= dx;
          a.vy -= dy;
          b.vx += dx;
          b.vy += dy;
        }
      }

      // Edge attraction
      for (const e of data.edges) {
        const a = nodeMap.get(e.source);
        const b = nodeMap.get(e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const desired = 190 - Math.min(60, e.weight * 8);
        const force = (dist - desired) * 0.028;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        a.vx += fx;
        a.vy += fy;
        b.vx -= fx;
        b.vy -= fy;
      }

      // Center gravity
      for (const n of simNodes) {
        n.vx += (cx - n.x) * 0.015;
        n.vy += (cy - n.y) * 0.015;
        n.vx *= 0.82;
        n.vy *= 0.82;
        n.x = Math.max(70, Math.min(width - 70, n.x + n.vx));
        n.y = Math.max(60, Math.min(height - 60, n.y + n.vy));
      }
    }

    setNodes(simNodes);
  }, [data]);

  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const activeFocusId = hoveredId || selectedId;

  const connectedSet = useMemo(() => {
    if (!activeFocusId) return null;
    const set = new Set<string>([activeFocusId]);
    for (const e of data.edges) {
      if (e.source === activeFocusId) set.add(e.target);
      if (e.target === activeFocusId) set.add(e.source);
    }
    return set;
  }, [activeFocusId, data.edges]);

  const inspectorNode = selectedId ? nodeMap.get(selectedId) : hoveredId ? nodeMap.get(hoveredId) : null;

  const handleCopyPath = async (p: string) => {
    await navigator.clipboard.writeText(p);
    setCopiedPath(true);
    setTimeout(() => setCopiedPath(false), 1600);
  };

  const toSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    const scaleX = width / rect.width;
    const scaleY = height / rect.height;
    return {
      x: ((clientX - rect.left) * scaleX - pan.x) / zoom,
      y: ((clientY - rect.top) * scaleY - pan.y) / zoom,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (draggingId) {
      const pt = toSvgCoords(e.clientX, e.clientY);
      setNodes((prev) =>
        prev.map((n) => (n.id === draggingId ? { ...n, x: pt.x, y: pt.y } : n))
      );
      return;
    }
    if (panStartRef.current) {
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({ x: panStartRef.current.px + dx, y: panStartRef.current.py + dy });
    }
  };

  const handlePointerUp = () => {
    setDraggingId(null);
    panStartRef.current = null;
  };

  return (
    <div
      className="relative rounded-2xl border overflow-hidden select-none"
      style={{
        borderColor: 'var(--border-subtle)',
        background: 'var(--bg-surface)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {/* Controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <button
          onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
          className="p-2 rounded-lg border cursor-pointer hover:opacity-80"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          title="放大"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
          className="p-2 rounded-lg border cursor-pointer hover:opacity-80"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          title="缩小"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="p-2 rounded-lg border cursor-pointer hover:opacity-80"
          style={{ background: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          title="重置视图"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Selected / Hovered Interactive Node Inspector with Local File Entry */}
      {inspectorNode && (
        <div
          className="absolute bottom-4 left-4 right-4 sm:right-auto z-10 sm:max-w-lg rounded-xl border p-4 space-y-2.5"
          style={{
            background: 'var(--bg-surface)',
            borderColor: selectedId ? 'var(--accent)' : 'var(--border-strong)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ background: inspectorNode.domainColor }}
              />
              <span style={{ color: 'var(--text-secondary)' }}>{inspectorNode.domain}</span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span style={{ color: 'var(--text-secondary)' }}>{inspectorNode.status}</span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span className="font-mono-code" style={{ color: 'var(--text-muted)' }}>
                {inspectorNode.atomCount} 原子卡 / {inspectorNode.outputCount} 衍生
              </span>
            </div>
            {selectedId && (
              <button
                onClick={() => setSelectedId(null)}
                className="p-0.5 rounded hover:opacity-70 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="text-sm font-bold leading-snug">{inspectorNode.title}</div>

          {inspectorNode.filePath && (
            <div
              className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-code"
              style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              title={inspectorNode.absFilePath || inspectorNode.filePath}
            >
              <span className="truncate">{inspectorNode.absFilePath || inspectorNode.filePath}</span>
              <button
                onClick={() => handleCopyPath(inspectorNode.absFilePath || inspectorNode.filePath)}
                className="shrink-0 p-1 rounded hover:opacity-75 cursor-pointer"
                title="复制完整本地路径"
              >
                {copiedPath ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              onClick={() => onSelectReport(inspectorNode.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
              style={{ background: 'var(--accent)' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              工作台阅读
            </button>
            {inspectorNode.filePath && (
              <>
                <button
                  onClick={() => onOpenLocalFile(inspectorNode.filePath, 'file')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:opacity-85"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  打开本地文件
                </button>
                <button
                  onClick={() => onOpenLocalFile(inspectorNode.filePath, 'folder')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:opacity-85"
                  style={{
                    background: 'var(--bg-canvas)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  定位文件夹
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {nodes.length === 0 ? (
        <div className="h-[520px] flex items-center justify-center text-sm" style={{ color: 'var(--text-muted)' }}>
          导入 2 篇以上研究报告后，将自动呈现跨报告主题关联网络。
        </div>
      ) : (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[540px] cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).tagName === 'svg') {
              panStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                px: pan.x,
                py: pan.y,
              };
            }
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          {/* Subtle dot grid */}
          <defs>
            <pattern id="rf-grid" width="28" height="28" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1" fill="var(--border-subtle)" />
            </pattern>
          </defs>
          <rect width={width} height={height} fill="url(#rf-grid)" />

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            {/* Edges */}
            {data.edges.map((e, idx) => {
              const a = nodeMap.get(e.source);
              const b = nodeMap.get(e.target);
              if (!a || !b) return null;
              const isHighlighted =
                !connectedSet || (connectedSet.has(a.id) && connectedSet.has(b.id));
              const mx = (a.x + b.x) / 2;
              const my = (a.y + b.y) / 2;
              return (
                <g key={idx} opacity={isHighlighted ? 0.9 : 0.14}>
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={isHighlighted && hoveredId ? 'var(--accent)' : 'var(--border-strong)'}
                    strokeWidth={Math.min(4, 1.2 + e.weight * 0.35)}
                    strokeDasharray={e.sharedTags.length === 0 ? '4 4' : undefined}
                  />
                  {e.sharedTags.length > 0 && (
                    <text
                      x={mx}
                      y={my - 4}
                      textAnchor="middle"
                      fontSize="10"
                      fill="var(--text-muted)"
                    >
                      {e.sharedTags.slice(0, 2).join(' · ')}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Nodes */}
            {nodes.map((n) => {
              const dimmed = connectedSet && !connectedSet.has(n.id);
              const isHover = hoveredId === n.id || selectedId === n.id;
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x}, ${n.y})`}
                  opacity={dimmed ? 0.22 : 1}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(n.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onPointerDown={(ev) => {
                    ev.stopPropagation();
                    setDraggingId(n.id);
                  }}
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setSelectedId(n.id);
                  }}
                  onDoubleClick={(ev) => {
                    ev.stopPropagation();
                    onSelectReport(n.id);
                  }}
                >
                  {isHover && (
                    <circle
                      r={n.radius + 7}
                      fill="none"
                      stroke={n.domainColor}
                      strokeWidth="2"
                      opacity="0.45"
                    />
                  )}
                  <circle
                    r={n.radius}
                    fill={n.domainColor}
                    stroke="var(--bg-surface)"
                    strokeWidth="2.5"
                  />
                  <text
                    textAnchor="middle"
                    dy="0.35em"
                    fill="#ffffff"
                    fontSize="11"
                    fontWeight="600"
                    className="pointer-events-none"
                  >
                    {n.atomCount}
                  </text>
                  <text
                    y={n.radius + 16}
                    textAnchor="middle"
                    fill="var(--text-primary)"
                    fontSize="11.5"
                    fontWeight={isHover ? '700' : '500'}
                    className="pointer-events-none"
                  >
                    {n.title.length > 18 ? `${n.title.slice(0, 18)}…` : n.title}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      )}
    </div>
  );
};
