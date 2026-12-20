import axios, { AxiosError } from 'axios';

export const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN as string | undefined) || '';

export const api = axios.create({
  baseURL: `${API_ORIGIN}/api/v1`,
  timeout: 120000,
});

export function extractApiError(err: unknown, fallback = 'Operation failed.'): string {
  const ax = err as AxiosError<any>;
  const data = ax?.response?.data;
  if (typeof data?.detail === 'string') return data.detail;
  if (Array.isArray(data?.detail)) return data.detail.map((d: any) => d?.msg || JSON.stringify(d)).join('; ');
  if (typeof data?.message === 'string') return data.message;
  if (ax?.message) return ax.message;
  return fallback;
}

export interface InfrastructureNode {
  node_id: string;
  name: string;
  sector: string;
  lon: number;
  lat: number;
  elevation_m: number;
  flood_susceptibility: number;
  flood_wall_m: number;
  flood_tolerance_m: number;
  wind_tolerance_kmh: number;
  backup_power_hours: number;
  redundancy_level: number;
  population_served: number;
  criticality_weight: number;
  vulnerability_index: number;
  provenance: string;
  osm_id?: string | null;
}

export interface DependencyEdge {
  edge_id: string;
  source: string;
  target: string;
  dependency_type: string;
  weight: number;
  is_redundant_path: boolean;
  provenance: string;
}

export interface CityTwin {
  graph_id: string;
  city_slug: string;
  city_name: string;
  bbox: [number, number, number, number];
  territory_km?: {
    width_km: number;
    height_km: number;
    area_km2: number;
    exceeds_1km_min: boolean;
  };
  total_population: number;
  provenance_summary: {
    real_osm_anchored_nodes: number;
    synthetic_inferred_nodes: number;
    synthetic_heuristic_links: number;
    terrain_source: string;
    population_source: string;
    landcover_source: string;
    disclaimer: string;
  };
  nodes: InfrastructureNode[];
  edges: DependencyEdge[];
  scene_3d: {
    bbox: [number, number, number, number];
    territory_km?: {
      width_km: number;
      height_km: number;
      area_km2: number;
      exceeds_1km_min: boolean;
    };
    grid_size: number;
    terrain_elevation_m: number[][];
    population_density_grid: number[][];
    landcover_grid: number[][] | null;
    terrain_context?: {
      bbox: [number, number, number, number];
      grid_size: number;
      terrain_elevation_m: number[][];
      landcover_grid: number[][] | null;
      waterways?: { kind: string; coords: [number, number][] }[];
      source: string;
    } | null;
    buildings: {
      name: string;
      building: string;
      building_role?: string;
      amenity: string;
      height_m: number;
      floors?: number;
      height_source?: 'OSM_LEVELS_MEASURED' | 'ESTIMATED_FOOTPRINT_AREA';
      roof_type?: 'stepped_setback' | 'parapet_flat' | 'pitched_terrace' | 'mall_atrium';
      area_m2?: number;
      ground_elev_m: number;
      polygon: [number, number][];
    }[];
    roads: {
      name: string;
      highway: string;
      railway: string;
      bridge: string;
      elevs_m?: number[];
      coords: [number, number][];
    }[];
    bridges?: {
      name: string;
      highway: string;
      coords: [number, number][];
      elevs_m?: number[];
      span_m: number;
      deck_width_m: number;
      river_bed_m?: number;
    }[];
    traffic_loops?: Array<Array<[number, number, number]>>;
    colonies?: {
      name: string;
      lon: number;
      lat: number;
      elevation_m: number;
      terrain_type: string;
      structures_count: number;
    }[];
    malls?: {
      name: string;
      lon: number;
      lat: number;
      floors: number;
      area_m2: number;
    }[];
    waterways: {
      name: string;
      kind: string;
      coords: [number, number][];
    }[];
    height_stats?: {
      measured_osm_levels_count: number;
      estimated_footprint_count: number;
      vertical_datum: string;
      default_visualization_relief: number;
    };
    counts: {
      buildings_3d: number;
      roads_3d: number;
      waterways_3d: number;
      bridges_3d?: number;
      colonies_count?: number;
      malls_count?: number;
      measured_height_buildings?: number;
      estimated_height_buildings?: number;
    };
  };
}

export interface RemoteConnectionInfo {
  lan_ip: string;
  port: number;
  lan_url: string;
  recommended_base_url: string;
  is_cloud: boolean;
}

export interface RemoteNodeSummary {
  id: string;
  name: string;
  node_type: string;
  status: string;
  dependents: number;
  population_served: number;
  failure_reason?: string;
  is_critical?: boolean;
}

export interface RemoteBrokenLink {
  edge_id: string;
  source: string;
  source_name: string;
  target: string;
  target_name: string;
  dependency_type: string;
  status: string;
}

export interface RemoteDesktopState {
  city_id: string;
  city_name: string;
  route: string;
  sound_enabled: boolean;
  theme: 'light' | 'dark';
  is_fullscreen: boolean;
  hazard_type: string;
  simulation_active: boolean;
  camera_preset: string;
  view_mode?: string;
  drone_active?: boolean;
  helicopters_active?: boolean;
  show_breaking_news?: boolean;
  layers?: Record<string, boolean>;
  restored_nodes?: string[];
  explicit_failed_nodes?: string[];
  last_pdf_url?: string | null;
  last_pdf_filename?: string | null;
  summary: {
    nodes_failed: number;
    total_nodes: number;
    population_impacted: number;
    selected_node_id?: string | null;
    selected_node_name?: string | null;
  };
  nodes: RemoteNodeSummary[];
  destroyed_nodes: RemoteNodeSummary[];
  broken_links: RemoteBrokenLink[];
}

export interface RemoteCommandItem {
  id: string;
  action: string;
  payload: Record<string, unknown>;
  created_at: number;
}

export function getOrCreateRemoteSessionId(): string {
  const key = 'sarathi_remote_session';
  try {
    const existing = window.localStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_-]{3,48}$/.test(existing)) return existing;
    const created = `sarathi-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    return 'sarathi-live';
  }
}

export function getRemoteQrSvgUrl(targetUrl: string): string {
  return `/api/v1/remote/qr.svg?data=${encodeURIComponent(targetUrl)}`;
}

export async function getRemoteConnectionInfo(): Promise<RemoteConnectionInfo> {
  const res = await fetch('/api/v1/remote/connection-info');
  if (!res.ok) throw new Error(`Remote info failed (${res.status})`);
  return res.json();
}

export async function sendRemoteCommand(
  sessionId: string,
  action: string,
  payload: Record<string, unknown> = {},
): Promise<{ ok: boolean; command_id: string; desktop_connected: boolean; queued: number }> {
  const res = await fetch(`/api/v1/remote/${encodeURIComponent(sessionId)}/command`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, payload, sender: 'mobile' }),
  });
  if (!res.ok) throw new Error(`Remote command failed (${res.status})`);
  return res.json();
}

export async function pollRemoteAsDesktop(
  sessionId: string,
): Promise<{ session_id: string; commands: RemoteCommandItem[]; mobile_connected: boolean; server_ts: number }> {
  const res = await fetch(`/api/v1/remote/${encodeURIComponent(sessionId)}/poll?consumer=desktop`);
  if (!res.ok) throw new Error(`Desktop poll failed (${res.status})`);
  return res.json();
}

export async function pollRemoteAsMobile(
  sessionId: string,
): Promise<{
  session_id: string;
  desktop_connected: boolean;
  mobile_connected: boolean;
  pending_count: number;
  state: RemoteDesktopState;
  last_ack: Record<string, unknown> | null;
  server_ts: number;
}> {
  const res = await fetch(`/api/v1/remote/${encodeURIComponent(sessionId)}/poll?consumer=mobile`);
  if (!res.ok) throw new Error(`Mobile poll failed (${res.status})`);
  return res.json();
}

export async function publishRemoteState(
  sessionId: string,
  state: Partial<RemoteDesktopState> & { last_ack?: Record<string, unknown> | null },
): Promise<{ ok: boolean; mobile_connected: boolean }> {
  const res = await fetch(`/api/v1/remote/${encodeURIComponent(sessionId)}/state`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state),
  });
  if (!res.ok) throw new Error(`State publish failed (${res.status})`);
  return res.json();
}

export interface ScenarioConfig {
  city_id: string;
  scenario_id?: string;
  name: string;
  hazard_type: 'flood' | 'cyclone' | 'coastal_tsunami' | 'grid_failure' | 'compound' | 'earthquake' | 'custom_outage';
  flood_water_level_m: number;
  flood_depth_surge_m: number;
  flood_center_lon: number | null;
  flood_center_lat: number | null;
  flood_radius_km: number;
  wind_gust_kmh: number;
  rainfall_mm_24h: number;
  explicit_failed_nodes: string[];
  restored_nodes?: string[];
  step_hours: number;
  max_steps: number;
  description?: string;
}

export interface NodeSimState {
  node_id: string;
  name: string;
  sector: string;
  status: 'OPERATIONAL' | 'DEGRADED' | 'FAILED';
  disruption_channel?: string;
  failure_step: number | null;
  cascade_order: number;
  causal_reason: string;
  causal_parents: string[];
  inundation_depth_m: number;
  population_served: number;
  criticality_weight: number;
}

export interface EightStateItem {
  state_id: number;
  key: string;
  label: string;
  step_filter: number | 'all' | 'recovery';
  flood_factor: number;
  desc: string;
  mode?: 'after_opt' | 'recovery';
}

export interface SimulationResult {
  scenario_id: string;
  scenario_name: string;
  hazard_type: string;
  is_simulated: boolean;
  summary: {
    total_nodes: number;
    failed_nodes_count: number;
    degraded_nodes_count: number;
    operational_nodes_count: number;
    direct_failures_t0: number;
    cascading_failures: number;
    max_cascade_depth: number;
    estimated_people_affected: number;
    equity_weighted_impact: number;
    service_disruption_pct: number;
    power_outage_pct: number;
    water_outage_pct: number;
    hospitals_offline: number;
    collapsed_nodes_count?: number;
    collapsed_node_ids?: string[];
    blocked_road_node_ids?: string[];
    resilience_debt_index: number;
    weighted_impact_score: number;
    flooded_area_pct?: number;
    flooded_roads_count?: number;
  };
  sector_breakdown: Record<string, { total: number; failed: number; degraded: number; operational: number }>;
  node_states: Record<string, NodeSimState>;
  timeline: {
    step: number;
    hour: number;
    node_id: string;
    name?: string;
    sector?: string;
    event?: string;
    causal_parents?: string[];
    reason?: string;
  }[];
  spatial_flood?: {
    grid_size: number;
    water_surface_m: number[][];
    depth_m: number[][];
    flooded_area_pct: number;
    max_depth_m: number;
    flooded_road_indices: number[];
    flooded_roads_count?: number;
  } | null;
  eight_state_sequence?: EightStateItem[];
  spatial_explanations?: {
    zone_key: string;
    zone_title: string;
    elevation_band_m: string;
    total_assets: number;
    failed_assets: number;
    degraded_assets: number;
    max_inundation_m: number;
    what_happening: string;
  }[];
  recovery_timeline?: {
    wave: number;
    recovery_hour: number;
    node_id: string;
    name: string;
    sector: string;
    priority_action: string;
  }[];
}

export const SECTOR_COLORS: Record<string, string> = {
  power_plant: '#F59E0B',
  substation: '#FBBF24',
  water_treatment: '#06B6D4',
  water_pump: '#22D3EE',
  wastewater_drainage: '#38BDF8',
  road_hub: '#94A3B8',
  bridge: '#CBD5E1',
  telecom_tower: '#A78BFA',
  hospital: '#FB7185',
  fire_station: '#F97316',
  fuel_logistics: '#14B8A6',
};

export function sectorLabel(sec: string): string {
  return sec.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
