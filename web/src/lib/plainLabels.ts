/**
 * Plain-English human-readable label and explanation formatters.
 * Removes technical codes, underscores, place-name jargon, and compact ratios like "6/16 down".
 */

export const SECTOR_DISPLAY_NAMES: Record<string, string> = {
  power_plant: 'Power Plant',
  substation: 'Power Substation',
  water_treatment: 'Water Treatment Plant',
  water_pump: 'Water Pump Station',
  wastewater_drainage: 'Drainage Pump',
  road_hub: 'Main Road Junction',
  bridge: 'River Bridge',
  telecom_tower: 'Mobile Tower',
  fuel_logistics: 'Fuel Depot',
  hospital: 'Hospital',
  fire_station: 'Fire Station',
  school: 'School',
};

export const DEPENDENCY_DISPLAY_NAMES: Record<string, string> = {
  POWER_SUPPLY: 'Electricity',
  WATER_SUPPLY: 'Water Pipe',
  DRAINAGE_PROTECTION: 'Storm Drainage',
  TRANSPORT_ACCESS: 'Road Access',
  TELECOM_CONTROL: 'Communication Link',
  FUEL_BACKUP: 'Backup Fuel',
};

export const DEPENDENCY_COLORS: Record<string, string> = {
  POWER_SUPPLY: '#f59e0b',
  WATER_SUPPLY: '#38bdf8',
  DRAINAGE_PROTECTION: '#2dd4bf',
  TRANSPORT_ACCESS: '#fb923c',
  TELECOM_CONTROL: '#a78bfa',
  FUEL_BACKUP: '#fb7185',
};

export const SECTOR_COLORS: Record<string, string> = {
  power_plant: '#f59e0b',
  substation: '#eab308',
  water_treatment: '#0ea5e9',
  water_pump: '#38bdf8',
  wastewater_drainage: '#14b8a6',
  road_hub: '#fb923c',
  bridge: '#fdba74',
  telecom_tower: '#a855f7',
  fuel_logistics: '#f43f5e',
  hospital: '#ef4444',
  fire_station: '#f97316',
  school: '#22c55e',
};

export function plainSectorName(sector?: string | null): string {
  if (!sector) return 'City Facility';
  return SECTOR_DISPLAY_NAMES[sector] || sector.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function plainDependencyName(dep?: string | null): string {
  if (!dep) return 'Service Link';
  return DEPENDENCY_DISPLAY_NAMES[dep] || dep.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function plainStatusLabel(status?: string | null): string {
  if (status === 'FAILED') return 'Offline';
  if (status === 'DEGRADED') return 'On Backup / Weak';
  if (status === 'OPERATIONAL') return 'Working Normally';
  return 'Unknown';
}

export function plainOfflineCount(offline: number, total: number, noun = 'facilities'): string {
  if (total <= 0) return 'No facilities loaded';
  if (offline <= 0) return `All ${total} ${noun} working`;
  return `${offline} of ${total} ${noun} offline`;
}

export function plainReason(raw?: string | null): string {
  if (!raw || !raw.trim()) return 'No damage reported in this simulation.';
  return raw
    .replace(/POWER_SUPPLY/g, 'electricity')
    .replace(/WATER_SUPPLY/g, 'water supply')
    .replace(/DRAINAGE_PROTECTION/g, 'storm drainage')
    .replace(/TRANSPORT_ACCESS/g, 'road access')
    .replace(/TELECOM_CONTROL/g, 'communication link')
    .replace(/FUEL_BACKUP/g, 'backup fuel')
    .replace(/DIRECT_HAZARD_FAILURE/g, 'hit directly by the disaster')
    .replace(/CASCADE_FAILURE/g, 'lost a connected service')
    .replace(/DEGRADED_OPERATION/g, 'running on backup power')
    .replace(/INTERVENTION_RESTORED/g, 'restored by relief teams')
    .replace(/STRUCTURAL_COLLAPSE/g, 'collapsed during strong earthquake shaking')
    .replace(/SEISMIC_COLLAPSE/g, 'sank and collapsed during the earthquake')
    .replace(/TREEFALL_BLOCKADE/g, 'blocked by cyclone-felled trees')
    .replace(/NFPA\/backup exhaustion/g, 'backup power ran out')
    .replace(/\bt\s*=\s*0h?\b/gi, 'the start of the flood')
    .replace(/\bT0\b/g, 'the start')
    .replace(/Direct manual \/ target outage trigger/g, 'Selected manually for an outage test')
    .replace(/(\d+)\s*\/\s*(\d+)\s*down/gi, '$1 of $2 offline')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function plainCityShortName(cityId?: string | null, fallbackName?: string | null): string {
  const map: Record<string, string> = {
    bhubaneswar: 'Krypton',
    cuttack: 'Argon',
    chandaka_mountain_city: 'Helium',
    puri_coastal_plain: 'Neon',
    rourkela_industrial: 'Xenon',
    kendrapara_basin: 'Hydrogen',
  };
  if (cityId && map[cityId]) return map[cityId];
  return (fallbackName || 'City Model').replace(/\s*\([^)]*\)/g, '').replace(/_/g, ' ').trim();
}

export function plainActionTitle(raw?: string | null): string {
  if (!raw) return 'Protective Upgrade';
  return raw
    .replace(/DEPLOY_MOBILE_GENERATOR/g, 'Bring Mobile Generator')
    .replace(/INSTALL_FLOOD_BARRIER/g, 'Place Flood Barrier Wall')
    .replace(/ADD_REDUNDANT_FEEDER/g, 'Add Backup Power Line')
    .replace(/PREPOSITION_FUEL_CREW/g, 'Send Fuel & Repair Crew')
    .replace(/STRENGTHEN_STRUCTURE/g, 'Reinforce Building')
    .replace(/RESTORE_NODE_EARLY/g, 'Priority Fast Repair')
    .replace(/_/g, ' ')
    .trim();
}

export function plainHazardName(hazard?: string | null): string {
  const map: Record<string, string> = {
    flood: 'River & Rain Flood',
    coastal_tsunami: 'Coastal Tsunami Surge',
    cyclone: 'Severe Cyclone & Wind',
    grid_failure: 'Power Grid Failure',
    compound: 'Storm + Flood Combo',
    earthquake: 'Earthquake Shake',
    custom_outage: 'Single Facility Outage Test',
  };
  if (!hazard) return 'City Disaster';
  return map[hazard] || hazard.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function plainModelName(model?: string | null): string {
  if (!model) return 'Risk Forecast Model';
  return model
    .replace(/CascadeGNN-JK/gi, 'Connected Network AI')
    .replace(/Meta[-_ ]?Ensemble/gi, 'Combined AI Forecast')
    .replace(/XGBRegressor/gi, 'People Impact Estimator')
    .replace(/XGBoost/gi, 'Gradient Tree Model')
    .replace(/RandomForest/gi, 'Decision Forest Model')
    .replace(/_/g, ' ')
    .trim();
}

export function plainUncertaintyTier(val?: string | number | null): string {
  if (typeof val === 'number') {
    if (val >= 0.72) return 'Uncertain — Double Check';
    if (val >= 0.4) return 'Moderate Confidence';
    return 'High Confidence';
  }
  const s = String(val || '').toLowerCase();
  if (s.includes('high') && s.includes('uncert')) return 'Uncertain — Double Check';
  if (s.includes('low')) return 'High Confidence';
  if (s.includes('med') || s.includes('mod')) return 'Moderate Confidence';
  return String(val || 'Moderate Confidence').replace(/_/g, ' ');
}

export function plainAuditAction(action?: string | null): string {
  if (!action) return 'Updated city model';
  return action
    .replace(/simulate_cascade/gi, 'Ran flood test')
    .replace(/optimize_interventions/gi, 'Built protection plan')
    .replace(/ai_predict/gi, 'Updated risk forecast')
    .replace(/build_city/gi, 'Loaded city model')
    .replace(/_/g, ' ')
    .trim();
}

export function formatShortTime(ts?: string | number | null): string {
  if (!ts) return 'Just now';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

