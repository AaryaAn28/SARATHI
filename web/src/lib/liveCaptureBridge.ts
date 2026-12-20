import type { CityTwin3DHandle } from '../components/CityTwin3DViewport';

export interface LiveCapturePlate {
  title: string;
  caption: string;
  b64: string;
}

export interface LiveCaptureResult {
  main: string | null;
  plates: LiveCapturePlate[];
}

export type LiveCaptureFn = () => Promise<LiveCaptureResult>;

let activeCaptureFn: LiveCaptureFn | null = null;
let studioMountedFlag = false;

export function registerLiveCaptureHandler(fn: LiveCaptureFn | null, isStudio = false): void {
  if (fn === null && !isStudio && studioMountedFlag) {
    return;
  }
  activeCaptureFn = fn;
  if (fn === null && isStudio) {
    studioMountedFlag = false;
  } else if (fn !== null && isStudio) {
    studioMountedFlag = true;
  }
}

export function isStudioCaptureMounted(): boolean {
  return studioMountedFlag;
}

export function getLiveCaptureHandler(): LiveCaptureFn | null {
  return activeCaptureFn;
}

export function waitAnimationFrames(frames = 8): Promise<void> {
  return new Promise((resolve) => {
    let count = 0;
    const step = () => {
      count += 1;
      if (count >= frames) resolve();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function captureCanvasCompressed(vp: CityTwin3DHandle): string | null {
  const cv = vp.getCanvas?.();
  if (cv && cv.width > 0 && cv.height > 0 && typeof document !== 'undefined') {
    try {
      vp.capturePng();
      const targetW = Math.min(880, cv.width);
      const targetH = Math.max(1, Math.round((cv.height / cv.width) * targetW));
      const out = document.createElement('canvas');
      out.width = targetW;
      out.height = targetH;
      const ctx = out.getContext('2d');
      if (ctx) {
        ctx.drawImage(cv, 0, 0, targetW, targetH);
        return out.toDataURL('image/jpeg', 0.84);
      }
    } catch {
      // Fallback below
    }
  }
  return vp.capturePng();
}

export interface CaptureZoomTarget {
  title: string;
  caption: string;
  lon?: number;
  lat?: number;
  elevM?: number;
  dist?: number;
  azimuth?: number;
  preset?: 'iso' | 'lowland' | 'top' | 'horizon';
  viewMode?: 'cascade' | 'after_opt';
}

export interface DisasterCaptureCallbacks {
  getViewport: () => CityTwin3DHandle | null;
  setDisasterActive: (active: boolean) => void;
  setViewMode: (mode: 'cascade' | 'ai_risk' | 'after_opt' | 'recovery') => void;
  resetToDry: () => void;
  cityName: string;
  scenarioName: string;
  zoomTargets?: CaptureZoomTarget[];
}

/**
 * Triggers the selected disaster live on the active 3D city model,
 * captures multi-angle zoomed PNG screenshots directly on affected sources & protection shields,
 * and resets back cleanly to Dry Normal.
 */
export async function runAutoDisasterCaptureSequence(
  cb: DisasterCaptureCallbacks,
): Promise<LiveCaptureResult> {
  const plates: LiveCapturePlate[] = [];
  let main: string | null = null;

  try {
    cb.setViewMode('cascade');
    cb.setDisasterActive(true);
    await waitAnimationFrames(6);

    const vp = cb.getViewport();
    if (!vp) return { main: null, plates: [] };

    const captureTarget = async (tgt: CaptureZoomTarget, frames = 4): Promise<string | null> => {
      if (tgt.viewMode) cb.setViewMode(tgt.viewMode);
      if (typeof tgt.lon === 'number' && typeof tgt.lat === 'number') {
        vp.focusWorldPoint(tgt.lon, tgt.lat, tgt.elevM ?? 18, tgt.dist ?? 38, tgt.azimuth ?? 0.65, true);
      } else {
        vp.setPreset(tgt.preset || 'iso');
      }
      await waitAnimationFrames(frames);
      let img = captureCanvasCompressed(vp);
      if (!img) {
        await waitAnimationFrames(4);
        img = captureCanvasCompressed(vp);
      }
      return img;
    };

    if (cb.zoomTargets && cb.zoomTargets.length > 0) {
      for (let i = 0; i < cb.zoomTargets.length; i++) {
        const tgt = cb.zoomTargets[i];
        const img = await captureTarget(tgt, i === 0 ? 5 : 4);
        if (img) {
          if (!main) main = img;
          plates.push({ title: tgt.title, caption: tgt.caption, b64: img });
        }
      }
      return { main, plates };
    }

    const captureAfterPreset = async (
      preset: 'iso' | 'lowland' | 'top' | 'horizon',
      frames = 4,
    ): Promise<string | null> => captureTarget({ title: '', caption: '', preset }, frames);

    const isoPng = await captureAfterPreset('iso', 5);
    if (isoPng) {
      main = isoPng;
      plates.push({
        title: `${cb.cityName} — Active Disaster Peak (Aerial View)`,
        caption: `Live 3D capture of ${cb.cityName} under ${cb.scenarioName} showing inundated areas and impacted buildings.`,
        b64: isoPng,
      });
    }

    const streetPng = await captureAfterPreset('lowland', 10);
    if (streetPng) {
      plates.push({
        title: `${cb.cityName} — Street Level & Bridge Surge`,
        caption: `Close street-level capture showing flood spread around roads, bridges, and utility nodes.`,
        b64: streetPng,
      });
    }

    const topPng = await captureAfterPreset('top', 10);
    if (topPng) {
      plates.push({
        title: `${cb.cityName} — Top-Down Utility & Outage Map`,
        caption: `Aerial utility footprint showing disrupted corridors and downstream cascade zones across ${cb.cityName}.`,
        b64: topPng,
      });
    }

    cb.setViewMode('after_opt');
    const optPng = await captureAfterPreset('iso', 12);
    if (optPng) {
      plates.push({
        title: `${cb.cityName} — With Protection Plan Applied`,
        caption: `Active city model with green & gold protection barriers shielding critical services.`,
        b64: optPng,
      });
    }
  } finally {
    cb.resetToDry();
    const vp = cb.getViewport();
    vp?.resetCamera();
    await waitAnimationFrames(6);
  }

  return { main, plates };
}
