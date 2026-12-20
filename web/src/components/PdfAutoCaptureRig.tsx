import { useEffect, useRef, useState } from 'react';
import { CityTwin3DHandle, CityTwin3DViewport } from './CityTwin3DViewport';
import { useStudioStore } from '../stores/studioStore';
import {
  registerLiveCaptureHandler,
  runAutoDisasterCaptureSequence,
  waitAnimationFrames,
} from '../lib/liveCaptureBridge';
import { plainCityShortName } from '../lib/plainLabels';

export function PdfAutoCaptureRig() {
  const {
    twin,
    simulation,
    aiPrediction,
    optimization,
    activeCityId,
    scenario,
    theme,
    selectedNodeId,
  } = useStudioStore();

  const vpRef = useRef<CityTwin3DHandle | null>(null);
  const [disasterActive, setDisasterActive] = useState(false);
  const [viewMode, setViewMode] = useState<'cascade' | 'ai_risk' | 'after_opt' | 'recovery'>('cascade');
  const latestRef = useRef({ twin, activeCityId, scenario });
  latestRef.current = { twin, activeCityId, scenario };

  useEffect(() => {
    const handler = async () => {
      await waitAnimationFrames(14);
      const cur = latestRef.current;
      const cityLabel = plainCityShortName(cur.activeCityId, cur.twin?.city_name);
      return runAutoDisasterCaptureSequence({
        getViewport: () => vpRef.current,
        setDisasterActive: (active) => setDisasterActive(active),
        setViewMode: (m) => setViewMode(m),
        resetToDry: () => {
          setDisasterActive(false);
          setViewMode('cascade');
        },
        cityName: cityLabel,
        scenarioName: cur.scenario.name,
      });
    };

    registerLiveCaptureHandler(handler, false);
    return () => {
      registerLiveCaptureHandler(null, false);
    };
  }, []);

  if (!twin) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed -left-[9999px] top-0 w-[960px] h-[540px] opacity-0 pointer-events-none overflow-hidden"
    >
      <CityTwin3DViewport
        ref={vpRef}
        twin={twin}
        simulation={simulation}
        aiPrediction={aiPrediction}
        optimization={optimization}
        viewMode={viewMode}
        activeStepFilter={disasterActive ? 'all' : -1}
        activeSequenceState={undefined}
        selectedNodeId={selectedNodeId}
        onSelectNode={() => {}}
        floodWaterLevelM={scenario.flood_water_level_m}
        floodSurgeM={scenario.flood_depth_surge_m}
        showTerrain
        showBuildings
        showRoads
        showWaterways
        showPopHeatmap={false}
        showArcs
        showFloodPlane={disasterActive}
        isLight={theme === 'light'}
        colorFilter="satellite"
        showRain={disasterActive}
        continuousProgress={disasterActive ? 0.88 : 0}
        hideHudOverlays
      />
    </div>
  );
}
