import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw } from 'lucide-react';
import {
  DEPENDENCY_COLORS,
  DEPENDENCY_DISPLAY_NAMES,
  SECTOR_COLORS,
  plainDependencyName,
  plainSectorName,
} from '../lib/plainLabels';

function makeNodeBadgeSprite(label: string, sectorColor: string, statusHex: string, statusShort: string): { sprite: THREE.Sprite; tex: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 72;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  ctx.fillStyle = 'rgba(11, 16, 28, 0.86)';
  ctx.strokeStyle = statusHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(4, 4, c.width - 8, c.height - 8, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = sectorColor;
  ctx.beginPath();
  ctx.arc(24, 36, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 21px Inter, Segoe UI, sans-serif';
  ctx.fillText(label.slice(0, 20), 42, 33);

  ctx.fillStyle = statusHex;
  ctx.font = 'bold 17px Inter, Segoe UI, sans-serif';
  ctx.fillText(statusShort, 42, 56);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(22, 5.0, 1);
  return { sprite, tex };
}

export interface GraphNodeItem {
  node_id: string;
  name: string;
  sector: string;
  lon: number;
  lat: number;
  elevation_m?: number;
  population_served?: number;
}

export interface GraphEdgeItem {
  edge_id: string;
  source: string;
  target: string;
  dependency_type: string;
  weight?: number;
  is_redundant_path?: boolean;
}

interface DependencyGraph3DProps {
  nodes: GraphNodeItem[];
  edges: GraphEdgeItem[];
  nodeStatuses: Record<string, string>;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  lightMode?: boolean;
}

const SECTOR_LAYER_Y: Record<string, number> = {
  power_plant: 38,
  substation: 26,
  fuel_logistics: 22,
  water_treatment: 14,
  water_pump: 6,
  telecom_tower: 18,
  wastewater_drainage: -6,
  road_hub: -14,
  bridge: -14,
  fire_station: 2,
  hospital: 10,
  school: 2,
};

export const DependencyGraph3D: React.FC<DependencyGraph3DProps> = ({
  nodes,
  edges,
  nodeStatuses,
  selectedNodeId,
  onSelectNode,
  lightMode = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const targetLookRef = useRef<THREE.Vector3 | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    name: string;
    sector: string;
    status: string;
    x: number;
    y: number;
  } | null>(null);

  const selectedLinksCount = useMemo(() => {
    if (!selectedNodeId) return { upstream: 0, downstream: 0 };
    return {
      upstream: edges.filter((e) => e.target === selectedNodeId).length,
      downstream: edges.filter((e) => e.source === selectedNodeId).length,
    };
  }, [edges, selectedNodeId]);

  const statusSummary = useMemo(() => {
    let online = 0;
    let degraded = 0;
    let offline = 0;
    for (const n of nodes) {
      const s = nodeStatuses[n.node_id] || 'OPERATIONAL';
      if (s === 'FAILED') offline += 1;
      else if (s === 'DEGRADED') degraded += 1;
      else online += 1;
    }
    return { online, degraded, offline };
  }, [nodes, nodeStatuses]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || nodes.length === 0) return;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(380, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(lightMode ? '#eef4fb' : '#090e1a');
    scene.fog = new THREE.FogExp2(lightMode ? '#eef4fb' : '#090e1a', 0.0022);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 1400);
    camera.position.set(110, 74, 132);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 28;
    controls.maxDistance = 320;
    controls.autoRotate = !selectedNodeId;
    controls.autoRotateSpeed = 0.45;
    controlsRef.current = controls;

    // Soft studio lighting
    scene.add(new THREE.AmbientLight(lightMode ? 0xffffff : 0xcbd5e1, lightMode ? 0.95 : 0.72));
    const dir = new THREE.DirectionalLight(0xffffff, lightMode ? 1.15 : 1.35);
    dir.position.set(90, 140, 80);
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rim.position.set(-100, 40, -90);
    scene.add(rim);

    // Subtle ground reference grid & ring
    const grid = new THREE.GridHelper(220, 22, lightMode ? 0x94a3b8 : 0x1e293b, lightMode ? 0xcbd5e1 : 0x0f172a);
    grid.position.y = -28;
    scene.add(grid);

    // Normalize geographic coordinates into clean 3D volume
    const lons = nodes.map((n) => Number(n.lon));
    const lats = nodes.map((n) => Number(n.lat));
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const spanLon = Math.max(0.01, maxLon - minLon);
    const spanLat = Math.max(0.01, maxLat - minLat);

    const posMap = new Map<string, THREE.Vector3>();
    nodes.forEach((n, idx) => {
      const u = (Number(n.lon) - minLon) / spanLon - 0.5;
      const v = (Number(n.lat) - minLat) / spanLat - 0.5;
      const baseLayer = SECTOR_LAYER_Y[n.sector] ?? 0;
      const jitter = ((idx % 5) - 2) * 1.4;
      posMap.set(n.node_id, new THREE.Vector3(u * 135, baseLayer + jitter, -v * 115));
    });

    // Connected node highlight set
    const upstreamSet = new Set<string>();
    const downstreamSet = new Set<string>();
    if (selectedNodeId) {
      edges.forEach((e) => {
        if (e.target === selectedNodeId) upstreamSet.add(e.source);
        if (e.source === selectedNodeId) downstreamSet.add(e.target);
      });
    }

    // Build curved 3D arcs + animated traveling flow particles
    const particleItems: {
      mesh: THREE.Mesh;
      curve: THREE.QuadraticBezierCurve3;
      t: number;
      speed: number;
    }[] = [];

    const edgeGeoPool: THREE.BufferGeometry[] = [];
    const edgeMatPool: THREE.Material[] = [];
    const pGeo = new THREE.SphereGeometry(0.95, 10, 10);

    edges.forEach((e, idx) => {
      const p0 = posMap.get(e.source);
      const p1 = posMap.get(e.target);
      if (!p0 || !p1) return;

      const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
      const dist = p0.distanceTo(p1);
      mid.y += Math.min(26, 6 + dist * 0.2);

      const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
      const pts = curve.getPoints(26);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      edgeGeoPool.push(geo);

      const isRelevant =
        !selectedNodeId || e.source === selectedNodeId || e.target === selectedNodeId;
      const srcFailed = nodeStatuses[e.source] === 'FAILED';
      const hex = DEPENDENCY_COLORS[e.dependency_type] || '#60a5fa';

      const mat = new THREE.LineBasicMaterial({
        color: hex,
        transparent: true,
        opacity: isRelevant ? (selectedNodeId ? 0.96 : 0.62) : 0.14,
      });
      edgeMatPool.push(mat);
      const line = new THREE.Line(geo, mat);
      scene.add(line);

      if (isRelevant) {
        const pMat = new THREE.MeshBasicMaterial({ color: srcFailed ? '#ef4444' : hex });
        edgeMatPool.push(pMat);
        const bead = new THREE.Mesh(pGeo, pMat);
        bead.scale.setScalar(srcFailed ? 1.45 : selectedNodeId ? 1.25 : 0.85);
        scene.add(bead);
        particleItems.push({
          mesh: bead,
          curve,
          t: (idx * 0.17) % 1,
          speed: srcFailed ? 0.52 : 0.26 + (idx % 3) * 0.06,
        });
      }
    });

    // Build distinct Sector-Colored 3D Facility Shapes + Status Halo Rings + Floating Identification Badges
    const clickableMeshes: THREE.Mesh[] = [];
    const sphereGeo = new THREE.SphereGeometry(2.6, 18, 18);
    const powerGeo = new THREE.OctahedronGeometry(3.2, 0);
    const tankGeo = new THREE.CylinderGeometry(2.3, 2.3, 5.2, 16);
    const fuelGeo = tankGeo.clone();
    fuelGeo.rotateZ(Math.PI / 2);
    const mastGeo = new THREE.ConeGeometry(2.1, 6.8, 10);
    const boxGeo = new THREE.BoxGeometry(4.2, 4.2, 4.2);
    const crossHGeo = new THREE.BoxGeometry(3.8, 1.1, 1.2);
    const crossVGeo = new THREE.BoxGeometry(1.1, 3.8, 1.2);
    const pickGeo = new THREE.SphereGeometry(6.0, 12, 12);
    const pickMat = new THREE.MeshBasicMaterial({ visible: false });
    const haloGeo = new THREE.RingGeometry(4.2, 5.4, 30);
    const texPool: THREE.CanvasTexture[] = [];
    const nodeMetaMap = new Map<THREE.Object3D, GraphNodeItem>();

    nodes.forEach((n, nIdx) => {
      const pos = posMap.get(n.node_id)!;
      const st = nodeStatuses[n.node_id] || 'OPERATIONAL';
      const isSelected = n.node_id === selectedNodeId;
      const isRelated =
        !selectedNodeId ||
        isSelected ||
        upstreamSet.has(n.node_id) ||
        downstreamSet.has(n.node_id);

      const sectorHex = SECTOR_COLORS[n.sector] || '#38bdf8';
      const statusHex =
        st === 'FAILED'
          ? '#ef4444'
          : st === 'DEGRADED'
            ? '#f59e0b'
            : '#10b981';

      const mat = new THREE.MeshStandardMaterial({
        color: sectorHex,
        emissive: sectorHex,
        emissiveIntensity: isSelected ? 0.78 : 0.42,
        roughness: 0.25,
        metalness: 0.28,
        transparent: true,
        opacity: isRelated ? 1.0 : 0.80,
      });
      edgeMatPool.push(mat);

      let geo: THREE.BufferGeometry = sphereGeo;
      if (n.sector === 'substation' || n.sector === 'power_plant') geo = powerGeo;
      else if (n.sector === 'fuel_logistics') geo = fuelGeo;
      else if (n.sector === 'water_pump' || n.sector === 'water_treatment' || n.sector === 'wastewater_drainage') geo = tankGeo;
      else if (n.sector === 'telecom_tower') geo = mastGeo;
      else if (n.sector === 'hospital' || n.sector === 'fire_station' || n.sector === 'school' || n.sector === 'road_hub' || n.sector === 'bridge') geo = boxGeo;

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(pos);
      mesh.scale.setScalar(isSelected ? 1.24 : 1.0);
      scene.add(mesh);

      // Distinct floating white cross emblem for Hospitals so they never blend with fuel depots or power stations
      if (n.sector === 'hospital') {
        const wMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
        edgeMatPool.push(wMat);
        const cH = new THREE.Mesh(crossHGeo, wMat);
        cH.position.set(pos.x, pos.y + 4.4, pos.z);
        const cV = new THREE.Mesh(crossVGeo, wMat);
        cV.position.set(pos.x, pos.y + 4.4, pos.z);
        scene.add(cH, cV);
      }

      const hitProxy = new THREE.Mesh(pickGeo, pickMat);
      hitProxy.position.copy(pos);
      scene.add(hitProxy);
      clickableMeshes.push(hitProxy);
      nodeMetaMap.set(hitProxy, n);

      // Vertical stem to ground reference grid (tinted by utility sector)
      const stemGeo = new THREE.BufferGeometry().setFromPoints([
        pos,
        new THREE.Vector3(pos.x, -28, pos.z),
      ]);
      edgeGeoPool.push(stemGeo);
      const stemMat = new THREE.LineBasicMaterial({
        color: sectorHex,
        transparent: true,
        opacity: isSelected ? 0.65 : 0.22,
      });
      edgeMatPool.push(stemMat);
      scene.add(new THREE.Line(stemGeo, stemMat));

      // Clear Operational Status Ring around EVERY node (Green=Working, Amber=On Backup, Red=Offline)
      const haloMat = new THREE.MeshBasicMaterial({
        color: isSelected ? '#38bdf8' : statusHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: isSelected ? 1.0 : st === 'FAILED' ? 0.94 : st === 'DEGRADED' ? 0.88 : 0.72,
      });
      edgeMatPool.push(haloMat);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.copy(pos);
      halo.rotation.x = -Math.PI / 2;
      scene.add(halo);

      // Readable Sprite Sign for Hospitals, Depots, Power/Water Hubs, Selected/Hovered Targets
      const showSign =
        isSelected ||
        n.sector === 'hospital' ||
        n.sector === 'fuel_logistics' ||
        n.sector === 'power_plant' ||
        n.sector === 'water_treatment' ||
        (nIdx % 3 === 0 && nodes.length <= 28);
      if (showSign) {
        const sShort = st === 'FAILED' ? 'OFFLINE' : st === 'DEGRADED' ? 'ON BACKUP' : 'WORKING';
        const { sprite, tex } = makeNodeBadgeSprite(plainSectorName(n.sector), sectorHex, statusHex, sShort);
        sprite.position.set(pos.x, pos.y + (n.sector === 'hospital' ? 9.5 : 7.5), pos.z);
        scene.add(sprite);
        texPool.push(tex);
        edgeMatPool.push(sprite.material);
      }
    });

    if (selectedNodeId && posMap.has(selectedNodeId)) {
      targetLookRef.current = posMap.get(selectedNodeId)!.clone();
    } else {
      targetLookRef.current = new THREE.Vector3(0, 4, 0);
    }

    // Raycaster for hover + click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerMove = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const meta = nodeMetaMap.get(hits[0].object);
        if (meta) {
          renderer.domElement.style.cursor = 'pointer';
          setHoverInfo({
            name: meta.name,
            sector: plainSectorName(meta.sector),
            status:
              nodeStatuses[meta.node_id] === 'FAILED'
                ? 'Offline'
                : nodeStatuses[meta.node_id] === 'DEGRADED'
                  ? 'On Backup'
                  : 'Working',
            x: ev.clientX - rect.left,
            y: ev.clientY - rect.top,
          });
          return;
        }
      }
      renderer.domElement.style.cursor = 'grab';
      setHoverInfo(null);
    };

    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
      controls.autoRotate = false;
    };

    const onPointerUp = (ev: PointerEvent) => {
      const moveDist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      if (moveDist > 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const meta = nodeMetaMap.get(hits[0].object);
        if (meta) onSelectNode(meta.node_id);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(380, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);
    window.addEventListener('resize', onResize);

    let raf = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      for (const p of particleItems) {
        p.t = (p.t + dt * p.speed) % 1;
        p.mesh.position.copy(p.curve.getPointAt(p.t));
      }
      if (targetLookRef.current) {
        controls.target.lerp(targetLookRef.current, 0.08);
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      pGeo.dispose();
      sphereGeo.dispose();
      powerGeo.dispose();
      tankGeo.dispose();
      fuelGeo.dispose();
      mastGeo.dispose();
      boxGeo.dispose();
      crossHGeo.dispose();
      crossVGeo.dispose();
      pickGeo.dispose();
      pickMat.dispose();
      haloGeo.dispose();
      texPool.forEach((tx) => tx.dispose());
      edgeGeoPool.forEach((g) => g.dispose());
      edgeMatPool.forEach((m) => m.dispose());
      renderer.dispose();
    };
  }, [nodes, edges, nodeStatuses, selectedNodeId, lightMode, onSelectNode]);

  const handleResetView = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(110, 74, 132);
      targetLookRef.current = new THREE.Vector3(0, 4, 0);
      controlsRef.current.target.set(0, 4, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div className="relative w-full h-[460px] rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#090e1a]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Top live Online vs Offline status pills + instruction */}
      <div className="absolute top-3 left-3 right-32 flex flex-wrap items-center gap-2 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/88 backdrop-blur-md border border-emerald-400/45 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          Online: {statusSummary.online}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/88 backdrop-blur-md border border-amber-400/45 px-2.5 py-1 text-[11px] font-bold text-amber-300">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          On Backup: {statusSummary.degraded}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/88 backdrop-blur-md border border-rose-400/45 px-2.5 py-1 text-[11px] font-bold text-rose-300">
          <span className="w-2 h-2 rounded-full bg-rose-500" />
          Offline: {statusSummary.offline}
        </span>
        {selectedNodeId && (
          <span className="rounded-full backdrop-blur-md border px-2.5 py-1 text-[11px] font-semibold bg-sky-900/90 border-sky-400/45 text-white">
            {selectedLinksCount.upstream} supplies in &bull; {selectedLinksCount.downstream} fed out
          </span>
        )}
      </div>

      {/* Reset button */}
      <button
        onClick={handleResetView}
        className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 hover:bg-slate-900 backdrop-blur-md border border-white/15 px-3 py-1.5 text-[11px] font-medium text-slate-100 transition"
        title="Reset 3D network angle"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        Reset Angle
      </button>

      {/* Bottom color legend: Facility Type + Link Type + Status Ring */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center gap-1.5 pointer-events-none">
        {[
          ['hospital', 'Hospital (+Cross)'],
          ['substation', 'Substation'],
          ['fuel_logistics', 'Fuel Depot'],
          ['water_pump', 'Water Hub'],
          ['telecom_tower', 'Telecom'],
        ].map(([sk, sl]) => (
          <span
            key={sk}
            className="inline-flex items-center gap-1 rounded-full bg-slate-950/88 border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-white"
          >
            <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: SECTOR_COLORS[sk] || '#38bdf8' }} />
            {sl}
          </span>
        ))}
        {Object.entries(DEPENDENCY_DISPLAY_NAMES).map(([k, label]) => (
          <span
            key={k}
            className="inline-flex items-center gap-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/10 px-2 py-0.5 text-[10px] font-medium text-slate-200"
          >
            <span
              className="h-1.5 w-3 rounded-full"
              style={{ backgroundColor: DEPENDENCY_COLORS[k] || '#38bdf8' }}
            />
            {label}
          </span>
        ))}
        <span className="ml-auto inline-flex items-center gap-2 rounded-full bg-slate-950/90 border border-white/25 px-2.5 py-0.5 text-[10px] font-semibold text-white">
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full border-2 border-emerald-400" />Online Ring</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full border-2 border-amber-400" />Backup Ring</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full border-2 border-rose-500" />Offline Ring</span>
        </span>
      </div>

      {/* Live Hover Tooltip */}
      {hoverInfo && (
        <div
          className="absolute pointer-events-none rounded-xl border border-white/20 bg-slate-950/90 backdrop-blur-md px-3 py-2 shadow-xl text-xs text-white"
          style={{
            left: Math.min(hoverInfo.x + 14, 520),
            top: Math.max(12, hoverInfo.y - 46),
          }}
        >
          <div className="font-semibold">{hoverInfo.name}</div>
          <div className="text-[11px] text-slate-300">
            {hoverInfo.sector} • {hoverInfo.status}
          </div>
          <div className="text-[10px] text-sky-300 mt-0.5">Click to highlight links</div>
        </div>
      )}
    </div>
  );
};
