import { useEffect, useMemo, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';

export interface MapMarker {
  id: string;
  label: string;
  lon: number;
  lat: number;
  color?: string;
  size?: number;
  detail?: string;
}

export interface MapRouteLine {
  id: string;
  coordinates: [number, number][];
  color?: string;
  dashed?: boolean;
}

interface TacticalMapProps {
  center: [number, number];
  zoom: number;
  markers?: MapMarker[];
  lines?: MapRouteLine[];
  selectedId?: string | null;
  onSelectMarker?: (marker: MapMarker) => void;
  className?: string;
}

interface WorldFeature {
  name: string;
  rings: number[][][];
}

let cachedWorldPromise: Promise<WorldFeature[]> | null = null;
function loadWorldGeo(): Promise<WorldFeature[]> {
  if (!cachedWorldPromise) {
    cachedWorldPromise = fetch('/assets/geo/world.json').then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<WorldFeature[]>;
    });
  }
  return cachedWorldPromise;
}

// Web Mercator projection onto normalized [0..1000] x [0..1000] space
const WORLD_SIZE = 1000;
const MAX_LAT = 82;

function project(lon: number, lat: number): [number, number] {
  const clampedLat = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
  const x = ((lon + 180) / 360) * WORLD_SIZE;
  const rad = (clampedLat * Math.PI) / 180;
  const mercN = Math.log(Math.tan(Math.PI / 4 + rad / 2));
  const y = WORLD_SIZE / 2 - (WORLD_SIZE * mercN) / (2 * Math.PI);
  return [x, y];
}

function buildRingPath(ring: number[][]): string {
  if (ring.length < 3) return '';
  let d = '';
  let prevLon: number | null = null;
  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i];
    const [x, y] = project(lon, lat);
    const jump = prevLon !== null && Math.abs(lon - prevLon) > 160;
    d += `${i === 0 || jump ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
    prevLon = lon;
  }
  return `${d}Z`;
}

/**
 * Zero-worker, 60fps interactive dark tactical SVG vector map backed by local /assets/geo/world.json.
 * Immune to WebWorker bundling issues and WebGL context limits while preserving crisp Palantir/Anduril vector CAD precision.
 */
export function TacticalMap({
  center,
  zoom,
  markers = [],
  lines = [],
  selectedId,
  onSelectMarker,
  className = 'h-[420px] w-full',
}: TacticalMapProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [world, setWorld] = useState<WorldFeature[]>([]);
  const [hovered, setHovered] = useState<MapMarker | null>(null);

  const initialScale = useMemo(() => Math.pow(2, Math.max(0.4, zoom - 0.85)), [zoom]);
  const [scale, setScale] = useState(initialScale);
  const [panCenter, setPanCenter] = useState<[number, number]>(() => project(center[0], center[1]));
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; startCenter: [number, number] }>({
    active: false,
    startX: 0,
    startY: 0,
    startCenter: [500, 500],
  });

  useEffect(() => {
    setScale(Math.pow(2, Math.max(0.4, zoom - 0.85)));
    setPanCenter(project(center[0], center[1]));
  }, [center[0], center[1], zoom]);

  useEffect(() => {
    let cancelled = false;
    loadWorldGeo()
      .then((features) => {
        if (!cancelled) setWorld(features);
      })
      .catch(() => {
        // Map grid + markers still render cleanly
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const landPaths = useMemo(() => {
    const out: string[] = [];
    for (const feature of world) {
      for (const ring of feature.rings) {
        const p = buildRingPath(ring);
        if (p) out.push(p);
      }
    }
    return out;
  }, [world]);

  const graticulePaths = useMemo(() => {
    const paths: string[] = [];
    for (let lat = -60; lat <= 60; lat += 30) {
      const [x1, y] = project(-180, lat);
      const [x2] = project(180, lat);
      paths.push(`M${x1},${y.toFixed(1)}L${x2},${y.toFixed(1)}`);
    }
    for (let lon = -150; lon <= 180; lon += 30) {
      const [x, y1] = project(lon, -MAX_LAT);
      const [, y2] = project(lon, MAX_LAT);
      paths.push(`M${x.toFixed(1)},${y1.toFixed(1)}L${x.toFixed(1)},${y2.toFixed(1)}`);
    }
    return paths;
  }, []);

  const vw = WORLD_SIZE / scale;
  const vh = (WORLD_SIZE * 0.56) / scale;
  const vx = panCenter[0] - vw / 2;
  const vy = panCenter[1] - vh / 2;

  const invScale = 1 / scale;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).dataset.marker === 'true') return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startCenter: [...panCenter],
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dx = ((e.clientX - dragRef.current.startX) / (rect.width || 1)) * vw;
    const dy = ((e.clientY - dragRef.current.startY) / (rect.height || 1)) * vh;
    setPanCenter([
      Math.max(40, Math.min(WORLD_SIZE - 40, dragRef.current.startCenter[0] - dx)),
      Math.max(60, Math.min(WORLD_SIZE - 60, dragRef.current.startCenter[1] - dy)),
    ]);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const resetView = () => {
    setScale(initialScale);
    setPanCenter(project(center[0], center[1]));
  };

  return (
    <div className={`relative overflow-hidden border border-white/12 bg-[#090B0E] select-none ${className}`}>
      <svg
        ref={svgRef}
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        preserveAspectRatio="xMidYMid slice"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        role="img"
        aria-label="Interactive tactical vector map"
      >
        {/* Graticule grid */}
        <g stroke="rgba(255,255,255,0.05)" strokeWidth={0.7 * invScale} fill="none">
          {graticulePaths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* World landmasses */}
        <g fill="#151920" stroke="#313A47" strokeWidth={0.75 * invScale}>
          {landPaths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* Tactical corridor / route lines */}
        <g fill="none">
          {lines.map((line) => {
            if (line.coordinates.length < 2) return null;
            const d = line.coordinates
              .map(([lon, lat], idx) => {
                const [x, y] = project(lon, lat);
                return `${idx === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`;
              })
              .join(' ');
            return (
              <path
                key={line.id}
                d={d}
                stroke={line.color ?? '#4E8CA8'}
                strokeWidth={1.8 * invScale}
                strokeOpacity={0.85}
                strokeDasharray={line.dashed ? `${4 * invScale} ${3 * invScale}` : undefined}
              />
            );
          })}
        </g>

        {/* Precision markers */}
        <g>
          {markers.map((m) => {
            if (!Number.isFinite(m.lon) || !Number.isFinite(m.lat)) return null;
            const [x, y] = project(m.lon, m.lat);
            const isSelected = selectedId === m.id;
            const baseSize = ((m.size ?? 9) * 0.52) * invScale;
            const s = isSelected ? baseSize * 1.45 : baseSize;

            return (
              <g
                key={m.id}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(m)}
                onMouseLeave={() => setHovered((cur) => (cur?.id === m.id ? null : cur))}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMarker?.(m);
                }}
              >
                {isSelected && (
                  <rect
                    data-marker="true"
                    x={-s * 1.35}
                    y={-s * 1.35}
                    width={s * 2.7}
                    height={s * 2.7}
                    fill="none"
                    stroke="#F2F3F0"
                    strokeWidth={0.9 * invScale}
                    strokeOpacity={0.85}
                  />
                )}
                <rect
                  data-marker="true"
                  x={-s / 2}
                  y={-s / 2}
                  width={s}
                  height={s}
                  fill={m.color ?? '#5CA374'}
                  stroke="#090A0C"
                  strokeWidth={0.7 * invScale}
                />
              </g>
            );
          })}
        </g>
      </svg>

      {/* Hover Tooltip HUD */}
      {hovered && (
        <div className="pointer-events-none absolute bottom-3 left-3 border border-white/20 bg-[#090A0C]/92 px-3 py-2 font-mono text-[11px] backdrop-blur-sm">
          <p className="font-semibold text-[#F2F3F0]">{hovered.label}</p>
          {hovered.detail && <p className="mt-0.5 text-[10px] text-white/65">{hovered.detail}</p>}
          <p className="mt-0.5 text-[9.5px] text-white/40">
            {Math.abs(hovered.lat).toFixed(2)}°{hovered.lat >= 0 ? 'N' : 'S'} ·{' '}
            {Math.abs(hovered.lon).toFixed(2)}°{hovered.lon >= 0 ? 'E' : 'W'}
          </p>
        </div>
      )}

      {/* Zoom / Reset Controls */}
      <div className="absolute top-3 right-3 flex flex-col border border-white/15 bg-[#090A0C]/88">
        <button
          type="button"
          onClick={() => setScale((s) => Math.min(28, s * 1.45))}
          aria-label="Zoom in"
          className="flex h-7 w-7 items-center justify-center border-b border-white/12 text-white/70 hover:bg-white/10 hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setScale((s) => Math.max(0.9, s / 1.45))}
          aria-label="Zoom out"
          className="flex h-7 w-7 items-center justify-center border-b border-white/12 text-white/70 hover:bg-white/10 hover:text-white"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={resetView}
          aria-label="Reset map view"
          className="flex h-7 w-7 items-center justify-center text-white/70 hover:bg-white/10 hover:text-white"
        >
          <LocateFixed className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
