import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { CountryReading } from '../lib/dataIntegrity';

interface GeoFeature {
  name: string;
  rings: number[][][];
}

interface TacticalGlobeProps {
  countries: CountryReading[];
  selectedCountry: CountryReading | null;
  onSelectCountry: (country: CountryReading) => void;
}

const DEG2RAD = Math.PI / 180;

function lonLatToVec3(lon: number, lat: number, radius = 1.004): THREE.Vector3 {
  const phi = lat * DEG2RAD;
  const theta = lon * DEG2RAD;
  return new THREE.Vector3(
    Math.cos(phi) * Math.sin(theta) * radius,
    Math.sin(phi) * radius,
    Math.cos(phi) * Math.cos(theta) * radius,
  );
}

function createGreatCircleArc(
  from: [number, number],
  to: [number, number],
  radius = 1.012,
  segments = 44,
): THREE.BufferGeometry {
  const start = lonLatToVec3(from[0], from[1], radius);
  const end = lonLatToVec3(to[0], to[1], radius);
  const angle = start.angleTo(end);
  const altitude = Math.min(0.24, Math.max(0.05, angle * 0.14));
  const points: THREE.Vector3[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = new THREE.Vector3().copy(start).lerp(end, t).normalize();
    const lift = Math.sin(t * Math.PI) * altitude;
    p.multiplyScalar(radius + lift);
    points.push(p);
  }
  return new THREE.BufferGeometry().setFromPoints(points);
}

function statusColorHex(status: CountryReading['status']): number {
  switch (status) {
    case 'CRITICAL':
      return 0xd44b4b;
    case 'ELEVATED':
      return 0xd4943a;
    case 'STABLE':
      return 0x7ba88b;
    default:
      return 0x6b7280;
  }
}

export function TacticalGlobe({
  countries,
  selectedCountry,
  onSelectCountry,
}: TacticalGlobeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const selectCallbackRef = useRef(onSelectCountry);
  selectCallbackRef.current = onSelectCountry;

  const sceneApiRef = useRef<{
    focusCountry: (country: CountryReading | null, peers: CountryReading[]) => void;
  } | null>(null);

  const mappableCountries = countries.filter((c) => c.centre !== null && c.index !== null);

  useEffect(() => {
    const host = containerRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas || mappableCountries.length === 0) return;

    let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x090a0c, 0);

    const scene = new THREE.Scene();
    const world = new THREE.Group();
    scene.add(world);

    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 40);

    // Subtle Palantir/Anduril graphite studio lighting
    scene.add(new THREE.AmbientLight(0xdbe2dc, 0.65));
    const keyLight = new THREE.DirectionalLight(0xf2f3f0, 2.4);
    keyLight.position.set(-3.5, 3.2, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x5ca374, 0.95);
    rimLight.position.set(4.0, -1.2, -3.5);
    scene.add(rimLight);

    // Core obsidian ocean sphere
    const oceanGeo = new THREE.SphereGeometry(1, 96, 64);
    const oceanMat = new THREE.MeshPhongMaterial({
      color: 0x0e1217,
      specular: 0x1e2630,
      shininess: 18,
    });
    const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    world.add(oceanMesh);

    // Precision CAD latitude / longitude graticule wireframe
    const graticulePoints: number[] = [];
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let lon = -180; lon < 180; lon += 4) {
        const a = lonLatToVec3(lon, lat, 1.0015);
        const b = lonLatToVec3(lon + 4, lat, 1.0015);
        graticulePoints.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    for (let lon = -180; lon < 180; lon += 30) {
      for (let lat = -84; lat < 84; lat += 4) {
        const a = lonLatToVec3(lon, lat, 1.0015);
        const b = lonLatToVec3(lon, lat + 4, 1.0015);
        graticulePoints.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
    }
    const graticuleGeo = new THREE.BufferGeometry();
    graticuleGeo.setAttribute('position', new THREE.Float32BufferAttribute(graticulePoints, 3));
    const graticuleMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.055,
    });
    world.add(new THREE.LineSegments(graticuleGeo, graticuleMat));

    // Subtle outer tactical orbital halo ring
    const haloGeo = new THREE.RingGeometry(1.065, 1.068, 128);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xf2f3f0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.12,
    });
    const haloRing = new THREE.Mesh(haloGeo, haloMat);
    haloRing.rotation.x = Math.PI * 0.42;
    haloRing.rotation.y = Math.PI * 0.08;
    world.add(haloRing);

    // InstancedMesh for all real WTI country telemetry nodes
    const nodeGeo = new THREE.SphereGeometry(0.0085, 8, 8);
    const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const instancedNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, mappableCountries.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    mappableCountries.forEach((country, idx) => {
      const [lon, lat] = country.centre!;
      dummy.position.copy(lonLatToVec3(lon, lat, 1.012));
      const scale = country.status === 'CRITICAL' ? 1.55 : country.status === 'ELEVATED' ? 1.15 : 0.8;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      instancedNodes.setMatrixAt(idx, dummy.matrix);
      color.setHex(statusColorHex(country.status));
      instancedNodes.setColorAt(idx, color);
    });
    instancedNodes.instanceMatrix.needsUpdate = true;
    if (instancedNodes.instanceColor) instancedNodes.instanceColor.needsUpdate = true;
    world.add(instancedNodes);

    // Active country beacon + reticle pulse ring
    const beaconGroup = new THREE.Group();
    const beaconCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.017, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xf2f3f0 }),
    );
    const beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.026, 0.033, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf2f3f0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
      }),
    );
    beaconGroup.add(beaconCore);
    beaconGroup.add(beaconRing);
    beaconGroup.visible = false;
    world.add(beaconGroup);

    // Dynamic great-circle tactical arcs group
    const arcsGroup = new THREE.Group();
    world.add(arcsGroup);

    // Load real world polygon geometry
    fetch('/assets/geo/world.json')
      .then((res) => res.json())
      .then((geography: GeoFeature[]) => {
        if (disposed) return;
        const vertices: number[] = [];
        const lines: number[] = [];

        function subdivide(a: number[], b: number[], c: number[], depth = 0) {
          const span = Math.max(
            Math.hypot(a[0] - b[0], a[1] - b[1]),
            Math.hypot(b[0] - c[0], b[1] - c[1]),
            Math.hypot(c[0] - a[0], c[1] - a[1]),
          );
          if (span > 6 && depth < 6) {
            const ab = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            const bc = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
            const ca = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2];
            subdivide(a, ab, ca, depth + 1);
            subdivide(ab, b, bc, depth + 1);
            subdivide(ca, bc, c, depth + 1);
            subdivide(ab, bc, ca, depth + 1);
          } else {
            for (const pt of [a, b, c]) {
              const v = lonLatToVec3(pt[0], pt[1], 1.0045);
              vertices.push(v.x, v.y, v.z);
            }
          }
        }

        for (const feature of geography) {
          for (const sourceRing of feature.rings) {
            const ring = sourceRing.slice(0, -1);
            if (ring.length < 3) continue;
            for (let i = 1; i < sourceRing.length; i++) {
              if (Math.abs(sourceRing[i][0] - sourceRing[i - 1][0]) < 160) {
                const p1 = lonLatToVec3(sourceRing[i - 1][0], sourceRing[i - 1][1], 1.006);
                const p2 = lonLatToVec3(sourceRing[i][0], sourceRing[i][1], 1.006);
                lines.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
              }
            }
            if (ring.some((p, i) => i > 0 && Math.abs(p[0] - ring[i - 1][0]) > 160)) continue;
            const faces = THREE.ShapeUtils.triangulateShape(
              ring.map(([lon, lat]) => new THREE.Vector2(lon, lat)),
              [],
            );
            for (const face of faces) {
              subdivide(ring[face[0]], ring[face[1]], ring[face[2]]);
            }
          }
        }

        const landGeo = new THREE.BufferGeometry();
        landGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        landGeo.computeVertexNormals();
        const landMat = new THREE.MeshLambertMaterial({
          color: 0x22282d,
          side: THREE.DoubleSide,
        });
        world.add(new THREE.Mesh(landGeo, landMat));

        const borderGeo = new THREE.BufferGeometry();
        borderGeo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
        const borderMat = new THREE.LineBasicMaterial({
          color: 0x7b8980,
          transparent: true,
          opacity: 0.36,
        });
        world.add(new THREE.LineSegments(borderGeo, borderMat));
      })
      .catch(() => {
        // Ocean + graticule + telemetry nodes still render cleanly
      });

    // Interaction & motion state
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let targetY = -36.74 * DEG2RAD + 0.14;
    let targetX = 38.55 * DEG2RAD * 0.38;
    world.rotation.y = targetY - 0.35;
    world.rotation.x = targetX;

    let isDragging = false;
    let draggedDistance = 0;
    let prevPointer = { x: 0, y: 0 };
    let isVisible = true;
    let rafId = 0;
    let autoDrift = true;

    const focusCountry = (country: CountryReading | null, peers: CountryReading[]) => {
      // Clear previous arcs
      while (arcsGroup.children.length > 0) {
        const child = arcsGroup.children[0] as THREE.Line;
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
        arcsGroup.remove(child);
      }

      if (!country || !country.centre) {
        beaconGroup.visible = false;
        return;
      }

      const [lon, lat] = country.centre;
      const pos = lonLatToVec3(lon, lat, 1.018);
      beaconGroup.visible = true;
      beaconGroup.position.copy(pos);
      beaconGroup.lookAt(pos.clone().multiplyScalar(2));

      (beaconCore.material as THREE.MeshBasicMaterial).color.setHex(
        statusColorHex(country.status),
      );

      // Draw great-circle tactical arcs to top risk peers
      peers.slice(0, 4).forEach((peer) => {
        if (!peer.centre || peer.code === country.code) return;
        const arcGeo = createGreatCircleArc(country.centre!, peer.centre);
        const arcMat = new THREE.LineBasicMaterial({
          color: peer.status === 'CRITICAL' ? 0xd44b4b : 0xd4943a,
          transparent: true,
          opacity: 0.55,
        });
        arcsGroup.add(new THREE.Line(arcGeo, arcMat));
      });

      targetY = -lon * DEG2RAD + 0.12;
      targetX = Math.max(-0.65, Math.min(0.65, lat * DEG2RAD * 0.48));
      autoDrift = false;
    };

    sceneApiRef.current = { focusCountry };

    // Resize observer
    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      const isCompact = w < 900;
      camera.aspect = w / h;
      camera.position.set(0, 0, isCompact ? 5.6 : 4.55);
      camera.updateProjectionMatrix();
      world.scale.setScalar(isCompact ? 1.15 : 1.38);
      world.position.set(isCompact ? 0 : 0.88, isCompact ? -0.15 : -0.02, 0);
      renderer.setSize(w, h, false);
      renderer.render(scene, camera);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      isVisible = entry.isIntersecting;
    });
    intersectionObserver.observe(host);

    // Pointer drag & raycast pick
    const raycaster = new THREE.Raycaster();

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      draggedDistance = 0;
      autoDrift = false;
      prevPointer = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevPointer.x;
      const dy = e.clientY - prevPointer.y;
      draggedDistance += Math.hypot(dx, dy);
      targetY += dx * 0.0055;
      targetX = Math.max(-0.85, Math.min(0.85, targetX + dy * 0.0045));
      prevPointer = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }

      if (draggedDistance < 6) {
        const rect = canvas.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObject(instancedNodes, false);
        if (hits.length > 0 && hits[0].instanceId !== undefined) {
          const oceanHits = raycaster.intersectObject(oceanMesh, false);
          const occluded = oceanHits.some((o) => o.distance < hits[0].distance - 0.015);
          if (!occluded) {
            const picked = mappableCountries[hits[0].instanceId];
            if (picked) selectCallbackRef.current(picked);
          }
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);

    let t = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!isVisible || document.hidden) return;

      const reduced = motionQuery.matches;
      if (autoDrift && !reduced && !isDragging) {
        targetY += 0.00085;
      }

      const lerpFactor = reduced ? 1 : 0.075;
      world.rotation.y += (targetY - world.rotation.y) * lerpFactor;
      world.rotation.x += (targetX - world.rotation.x) * lerpFactor;

      if (beaconGroup.visible && !reduced) {
        t += 0.04;
        const pulse = 1 + Math.sin(t) * 0.28;
        beaconRing.scale.setScalar(pulse);
        (beaconRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.cos(t) * 0.28;
      }

      renderer.render(scene, camera);
    };

    resize();
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      renderer.dispose();
      sceneApiRef.current = null;
    };
  }, [mappableCountries.length]);

  useEffect(() => {
    if (!sceneApiRef.current) return;
    const peers = mappableCountries
      .filter((c) => c.status === 'CRITICAL' || c.status === 'ELEVATED')
      .slice(0, 6);
    sceneApiRef.current.focusCountry(selectedCountry, peers);
  }, [selectedCountry, mappableCountries.length]);

  if (webglFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center border border-white/10 bg-[#0E1014] p-8 text-center font-mono text-xs text-white/60">
        <div>
          <p className="uppercase tracking-[0.18em] text-white/80">WEBGL FALLBACK ACTIVE</p>
          <p className="mt-2 max-w-sm text-white/50">
            Orbital telemetry projection requires WebGL. All 195 country readings remain inspectable in The Keep below.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative h-full w-full select-none">
      <canvas
        ref={canvasRef}
        aria-label="Interactive 3D global threat telemetry globe"
        className="h-full w-full cursor-grab active:cursor-grabbing"
      />
    </div>
  );
}
