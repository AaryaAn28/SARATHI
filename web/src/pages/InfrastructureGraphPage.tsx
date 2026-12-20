import React, { useEffect, useState } from 'react';
import { GitBranch, Loader2, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { api, extractApiError, SECTOR_COLORS } from '../lib/api';
import { DEPENDENCY_COLORS, plainDependencyName, plainSectorName } from '../lib/plainLabels';
import { IntelligenceExplainer } from '../components/IntelligenceExplainer';
import { DependencyGraph3D } from '../components/DependencyGraph3D';
import { useStudioStore } from '../stores/studioStore';
import { CyberLoadingOverlay } from '../components/CyberHudPrimitives';
import { MagneticText, TextDecode } from '../components/motion';

export function InfrastructureGraphPage() {
  const {
    twin,
    simulation,
    scenario,
    setScenario,
    runSimulation,
    loadingSimulation,
    activeCityId,
    criticalNodes,
    loadCriticalNodes,
    refreshTwinAndCritical,
    rebuildRealTwin,
    loadingCritical,
    loadingTwin,
    theme,
    expertMode,
  } = useStudioStore();
  const isLight = theme === 'light';

  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPERATIONAL' | 'DEGRADED' | 'FAILED'>('ALL');
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [srcNode, setSrcNode] = useState('');
  const [tgtNode, setTgtNode] = useState('');
  const [depType, setDepType] = useState('POWER_SUPPLY');
  const [addingEdge, setAddingEdge] = useState(false);
  const [deletingEdgeId, setDeletingEdgeId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!twin) return;
    loadCriticalNodes();
    setFocusedNodeId(null);
    if (twin.nodes.length >= 2) {
      setSrcNode(twin.nodes[0].node_id);
      setTgtNode(twin.nodes[1].node_id);
    }
  }, [twin?.graph_id]);

  if (!twin) {
    return (
      <CyberLoadingOverlay
        fullHeight
        title="Loading City Connections"
        subtitle="Mapping how power stations, water pumps, towers, and hospitals rely on each other..."
        estimatedSeconds={6}
      />
    );
  }

  const nodes = twin.nodes.filter((n) => {
    if (sectorFilter !== 'ALL' && n.sector !== sectorFilter) return false;
    if (statusFilter !== 'ALL') {
      const st = simulation?.node_states?.[n.node_id]?.status || 'OPERATIONAL';
      if (st !== statusFilter) return false;
    }
    return true;
  });
  const nodeIds = new Set(nodes.map((n) => n.node_id));
  const [minLon, minLat, maxLon, maxLat] = twin.bbox;

  const toSvg = (lon: number, lat: number) => ({
    x: 45 + ((lon - minLon) / Math.max(1e-5, maxLon - minLon)) * 610,
    y: 375 - ((lat - minLat) / Math.max(1e-5, maxLat - minLat)) * 330,
  });

  // Greedy non-overlapping SVG label placement: only show labels that stay well separated in 2D SVG coordinates.
  const placedLabelPts: { x: number; y: number }[] = [];
  const labelNodeIds = new Set<string>();
  const priorityCandidates = [
    ...(hoveredNodeId ? nodes.filter((n) => n.node_id === hoveredNodeId) : []),
    ...(focusedNodeId ? nodes.filter((n) => n.node_id === focusedNodeId) : []),
    ...((criticalNodes || [])
      .map((c: any) => nodes.find((n) => n.node_id === c.node_id))
      .filter(Boolean) as typeof nodes),
  ];
  for (const cand of priorityCandidates) {
    if (labelNodeIds.has(cand.node_id)) continue;
    if (labelNodeIds.size >= 5 && cand.node_id !== hoveredNodeId && cand.node_id !== focusedNodeId) continue;
    const pt = toSvg(cand.lon, cand.lat);
    const collides = placedLabelPts.some((prev) => Math.abs(pt.x - prev.x) < 138 && Math.abs(pt.y - prev.y) < 26);
    if (!collides || cand.node_id === hoveredNodeId || cand.node_id === focusedNodeId) {
      labelNodeIds.add(cand.node_id);
      placedLabelPts.push(pt);
    }
  }

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcNode || !tgtNode || srcNode === tgtNode) {
      setMsg('Pick two different facilities to connect.');
      return;
    }
    setAddingEdge(true);
    setMsg(null);
    try {
      await api.post(`/cities/${activeCityId}/edges`, {
        source: srcNode,
        target: tgtNode,
        dependency_type: depType,
        weight: 0.85,
        is_redundant_path: true,
      });
      await refreshTwinAndCritical();
      setMsg('Added backup connection and updated critical vulnerability rankings.');
    } catch (err) {
      setMsg(extractApiError(err, 'Failed to add link.'));
    } finally {
      setAddingEdge(false);
    }
  };

  const handleDeleteEdge = async (edgeId: string) => {
    setDeletingEdgeId(edgeId);
    setMsg(null);
    try {
      await api.delete(`/cities/${activeCityId}/edges/${edgeId}`);
      await refreshTwinAndCritical();
      setMsg('Removed dependency connection and updated rankings.');
    } catch (err) {
      setMsg(extractApiError(err, 'Failed to remove link.'));
    } finally {
      setDeletingEdgeId(null);
    }
  };

  const focusedNode = twin.nodes.find((n) => n.node_id === focusedNodeId) || null;
  const connectedEdges = focusedNode
    ? twin.edges.filter((e) => e.source === focusedNode.node_id || e.target === focusedNode.node_id)
    : [];
  const isRealCity = activeCityId === 'bhubaneswar' || activeCityId === 'cuttack';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="ct-eyebrow"><TextDecode text="Connected Lifelines & Weak Points" /></span>
          <h1 className="font-display text-2xl"><MagneticText text="How Services Depend on Each Other" /></h1>
          <p className="text-xs opacity-75 max-w-2xl leading-relaxed">
            Inspect which substations or pumps keep hospitals and homes running, add backup lines, and spot single points whose failure triggers the largest domino effect.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRealCity && (
            <button
              type="button"
              disabled={loadingTwin}
              onClick={rebuildRealTwin}
              className="ct-btn-ghost px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTwin ? 'animate-spin' : ''}`} />
              Refresh City Map
            </button>
          )}
          <select
            aria-label="Filter by Utility Type"
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="ct-input px-3 py-2 text-xs"
          >
            <option value="ALL">All Types ({twin.nodes.length} places)</option>
            {Array.from(new Set(twin.nodes.map((n) => n.sector))).map((sec) => (
              <option key={sec} value={sec}>{plainSectorName(sec)}</option>
            ))}
          </select>
        </div>
      </div>

      {msg && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs text-emerald-700 dark:text-emerald-200">
          {msg}
        </div>
      )}

      {expertMode ? (
        <IntelligenceExplainer
          title="Infrastructure Dependency Graph"
          whatItIs="Multi-layer directed network linking power plants, substations, water treatment/pumping stations, drainage hubs, telecom towers, roads/bridges, and hospitals."
          whyItExists="A dry hospital can still go offline if its upstream substation floods or water pressure drops; this map reveals those hidden supply bottlenecks."
          dataUsed="Public OSM locations (hospitals, stations, bridges) combined with heuristically inferred nearest-feeder and backup dependency links (tagged distinctly from verified data)."
          calculates="Computes graph centrality and simulated single-node leave-one-out cascade blast radius (people affected + downstream failures if that asset fails)."
          resultMeaning="Higher blast-radius nodes trigger wider cross-sector disruptions; adding a redundant backup link reduces downstream dependency risk."
          userInteraction="Click any node to inspect upstream suppliers and downstream dependents, filter by sector, or add/remove redundant backup links to re-rank bottlenecks."
          platformConnection="Adding or removing connections immediately updates the Cascade Simulator, AI Risk features, 3D supply arcs, and Intervention Optimizer."
          limitations="Real utility switchgear schematics are private; supply edges are synthesized/inferred spatially and clearly marked as simulation assumptions rather than verified grid ownership."
        />
      ) : (
        <div className="ct-surface-sub p-4 text-xs leading-relaxed">
          <b>How to read this network:</b> <span className="text-emerald-500 font-semibold">Green dots</span> are online &amp; working, <span className="text-amber-500 font-semibold">Amber dots</span> are running on backup power, and <span className="text-rose-500 font-semibold">Red dots</span> are offline. Click any dot or row on the right to see what supplies it and what stops if it breaks.
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Clean Geographic Map & Link Editor */}
        <div className="xl:col-span-7 ct-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-display text-sm flex items-center gap-2">
              <GitBranch className={`w-4 h-4 ${isLight ? 'text-[#14532D]' : 'text-[#FFFFFF]'}`} />
              <span>Service Connection Map ({twin.edges.length} links)</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {(
                [
                  ['ALL', 'All'],
                  ['OPERATIONAL', 'Online'],
                  ['DEGRADED', 'Backup'],
                  ['FAILED', 'Offline'],
                ] as const
              ).map(([stKey, stLbl]) => (
                <button
                  key={stKey}
                  type="button"
                  onClick={() => setStatusFilter(stKey)}
                  className={`px-2.5 py-0.5 rounded-full border font-semibold transition ${
                    statusFilter === stKey
                      ? isLight
                        ? 'bg-[#14532D] text-white border-[#14532D]'
                        : 'bg-white text-[#050507] border-white'
                      : 'border-black/15 dark:border-white/20 opacity-75 hover:opacity-100'
                  }`}
                >
                  {stLbl}
                </button>
              ))}
              {focusedNodeId && (
                <button
                  type="button"
                  onClick={() => setFocusedNodeId(null)}
                  className="px-2 py-0.5 rounded-full border border-sky-400/40 text-sky-600 dark:text-sky-300 font-semibold"
                >
                  Show All
                </button>
              )}
            </div>
          </div>

          <DependencyGraph3D
            nodes={nodes}
            edges={twin.edges}
            nodeStatuses={Object.fromEntries(
              Object.entries(simulation?.node_states || {}).map(([k, v]) => [k, v.status]),
            )}
            selectedNodeId={focusedNodeId}
            onSelectNode={(nid) => setFocusedNodeId(nid)}
            lightMode={isLight}
          />

          {/* Add Supply / Backup Line */}
          <form onSubmit={handleAddEdge} className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-black/10 dark:border-white/10">
            <select aria-label="Provider Asset" value={srcNode} onChange={(e) => setSrcNode(e.target.value)} className="ct-input px-2.5 py-1.5 text-xs">
              {twin.nodes.map((n) => <option key={n.node_id} value={n.node_id}>From: {n.name.slice(0, 22)}</option>)}
            </select>
            <select aria-label="Receiving Asset" value={tgtNode} onChange={(e) => setTgtNode(e.target.value)} className="ct-input px-2.5 py-1.5 text-xs">
              {twin.nodes.map((n) => <option key={n.node_id} value={n.node_id}>To: {n.name.slice(0, 22)}</option>)}
            </select>
            <select aria-label="Connection Type" value={depType} onChange={(e) => setDepType(e.target.value)} className="ct-input px-2.5 py-1.5 text-xs">
              <option value="POWER_SUPPLY">Electricity Supply</option>
              <option value="WATER_SUPPLY">Clean Water Supply</option>
              <option value="DRAINAGE_PROTECTION">Flood Drainage</option>
              <option value="TRANSPORT_ACCESS">Road Access</option>
              <option value="TELECOM_CONTROL">Comms Signal</option>
              <option value="FUEL_BACKUP">Emergency Fuel</option>
            </select>
            <button type="submit" disabled={addingEdge} className="ct-btn-primary px-3 py-1.5 text-xs inline-flex items-center justify-center gap-1">
              {addingEdge ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              {addingEdge ? 'Connecting...' : 'Add Backup Link'}
            </button>
          </form>

          {focusedNode && (() => {
            const isOut = scenario.explicit_failed_nodes.includes(focusedNode.node_id);
            const curSt = simulation?.node_states?.[focusedNode.node_id]?.status;
            return (
              <div className="ct-surface-sub p-4 space-y-2.5 border border-black/10 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: SECTOR_COLORS[focusedNode.sector] || '#FFFFFF' }}
                    />
                    <div>
                      <b className="text-sm">{focusedNode.name}</b>{' '}
                      <span className="opacity-70">({plainSectorName(focusedNode.sector)})</span>
                      <div className="text-[11px] opacity-70">
                        Status: {curSt === 'FAILED' ? 'Offline' : curSt === 'DEGRADED' ? 'On Backup Power' : 'Working Normally'} • {connectedEdges.length} links
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loadingSimulation}
                    onClick={async () => {
                      const nextExplicit = isOut
                        ? scenario.explicit_failed_nodes.filter((id) => id !== focusedNode.node_id)
                        : [...scenario.explicit_failed_nodes, focusedNode.node_id];
                      const nextSc = { ...scenario, explicit_failed_nodes: nextExplicit };
                      setScenario(nextSc);
                      await runSimulation(nextSc);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 transition ${
                      isOut
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-700 dark:text-emerald-200'
                        : 'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-200'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    {isOut ? 'Clear Registered Outage' : 'Register Outage Here'}
                  </button>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {connectedEdges.map((edge) => {
                    const s = twin.nodes.find((n) => n.node_id === edge.source);
                    const t = twin.nodes.find((n) => n.node_id === edge.target);
                    const dHex = DEPENDENCY_COLORS[edge.dependency_type] || '#FFFFFF';
                    return (
                      <div key={edge.edge_id} className="ct-card px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0 truncate">
                          <span
                            className="shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-slate-950"
                            style={{ backgroundColor: dHex }}
                          >
                            {plainDependencyName(edge.dependency_type)}
                          </span>
                          <span className="truncate font-medium">
                            {s?.name || edge.source} &rarr; {t?.name || edge.target}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={deletingEdgeId === edge.edge_id}
                          onClick={() => handleDeleteEdge(edge.edge_id)}
                          title="Remove Connection"
                          className="text-rose-500 hover:text-rose-400 p-1 shrink-0"
                        >
                          {deletingEdgeId === edge.edge_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Most Critical Hubs Table */}
        <div className="xl:col-span-5 ct-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-sm">Most Critical Facilities</h2>
              <p className="text-xs opacity-70 mt-0.5">
                {expertMode
                  ? 'Leave-one-out exact cascade simulation across all nodes.'
                  : 'Ranked by how many residents and buildings lose service if each asset fails.'}
              </p>
            </div>
            {loadingCritical && <Loader2 className="w-4 h-4 animate-spin opacity-70" />}
          </div>

          {loadingCritical && !criticalNodes ? (
            <CyberLoadingOverlay
              title="Finding Critical Assets"
              subtitle="Testing what happens if each building or substation goes offline one by one..."
              estimatedSeconds={5}
            />
          ) : (
            <div className="ct-table-wrap max-h-[540px]">
              <table className="w-full text-xs">
                <thead className="sticky top-0">
                    <tr>
                      <th className="p-2.5 text-left">#</th>
                      <th className="p-2.5 text-left">Facility</th>
                      <th className="p-2.5 text-center">Now</th>
                      <th className="p-2.5 text-right">Domino Outages</th>
                      <th className="p-2.5 text-right">People Hit</th>
                      <th className="p-2.5 text-center">{expertMode ? 'SPOF' : 'Key Weak Point'}</th>
                    </tr>
                  </thead>
                  <tbody className="ct-stagger">
                    {(criticalNodes || []).slice(0, 20).map((c) => {
                      const stNow = simulation?.node_states?.[c.node_id]?.status || 'OPERATIONAL';
                      return (
                      <tr
                        key={c.node_id}
                        onClick={() => setFocusedNodeId(c.node_id)}
                        className={`cursor-pointer ${
                          focusedNodeId === c.node_id
                            ? (isLight ? 'bg-[#14532D]/8' : 'bg-[#FFFFFF]/12')
                            : ''
                        }`}
                      >
                        <td className="p-2.5 font-mono opacity-75">#{c.rank}</td>
                        <td className="p-2.5">
                          <div className="font-semibold">{c.name}</div>
                          <div className="text-[11px] opacity-65">
                            {plainSectorName(c.sector)}
                            {expertMode ? ` • Deg ${c.in_degree}/${c.out_degree}` : ''}
                          </div>
                        </td>
                        <td className="p-2.5 text-center whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              stNow === 'FAILED'
                                ? 'bg-rose-500/18 text-rose-600 dark:text-rose-300'
                                : stNow === 'DEGRADED'
                                  ? 'bg-amber-500/18 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {stNow === 'FAILED' ? 'Offline' : stNow === 'DEGRADED' ? 'Backup' : 'Online'}
                          </span>
                        </td>
                        <td className="p-2.5 text-right font-mono">{c.downstream_failed_count} places</td>
                        <td className="p-2.5 text-right font-mono">{(c.estimated_people_affected / 1000).toFixed(0)}k</td>
                        <td className="p-2.5 text-center">
                          {c.is_single_point_of_failure ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30">
                              <ShieldAlert className="w-3 h-3" /> {expertMode ? 'SPOF' : 'High Risk'}
                            </span>
                          ) : (
                            <span className="text-[11px] opacity-55">Backup exists</span>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
