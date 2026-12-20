// Non-irritating 1-minute disaster audio engine strictly scoped to Krypton 3D Studio (/twin).
// Audio automatically silences whenever the user leaves /twin or disables audio.

export type SoundDisasterKind =
  | 'normal'
  | 'rain_thunder'
  | 'flood'
  | 'north_surge'
  | 'coastal_tsunami'
  | 'cyclone'
  | 'earthquake'
  | 'grid_failure'
  | 'compound';

export type HazardAudioMode = SoundDisasterKind;

const TRACK_URLS: Record<string, string> = {
  rain_thunder: '/assets/audio/disaster_rain_60s.ogg',
  flood: '/assets/audio/disaster_rain_60s.ogg',
  north_surge: '/assets/audio/disaster_rain_60s.ogg',
  cyclone: '/assets/audio/disaster_cyclone_60s.ogg',
  compound: '/assets/audio/disaster_cyclone_60s.ogg',
  coastal_tsunami: '/assets/audio/disaster_tsunami_60s.ogg',
  earthquake: '/assets/audio/disaster_earthquake_60s.ogg',
  grid_failure: '/assets/audio/disaster_grid_60s.ogg',
  news: '/assets/audio/breaking_news_siren.wav',
  alert: '/assets/audio/emergency_radio_alert.ogg',
  crash: '/assets/audio/earthquake_crash.ogg',
  thunder: '/assets/audio/rolling_thunder.ogg',
  ambience: '/assets/audio/city_ambience.ogg',
};

class SarathiSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private inStudio = false;
  private unlocked = false;
  private mode: SoundDisasterKind = 'normal';
  private hazardTimer: number | null = null;
  private seqTimers: number[] = [];

  private activeChannels: Record<string, HTMLAudioElement> = {};
  private channelFades: Record<string, number> = {};

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlockFromGesture(): void {
    this.ensureContext();
    this.unlocked = true;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isInStudio(): boolean {
    return this.inStudio;
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    if (!val) {
      this.stopAll();
    } else if (this.unlocked) {
      this.ensureContext();
    }
  }

  public setInStudio(active: boolean): void {
    this.inStudio = active;
    if (!active) {
      // Strictly silence all sound whenever user leaves Krypton 3D Studio
      this.stopAll();
    }
  }

  private clearSeqTimers(): void {
    for (const id of this.seqTimers) {
      window.clearTimeout(id);
    }
    this.seqTimers = [];
  }

  private playAudioChannel(
    key: string,
    url: string,
    volume: number,
    loop = false,
  ): HTMLAudioElement | null {
    if (!this.enabled || !this.inStudio || typeof window === 'undefined') return null;
    this.stopChannel(key);
    try {
      const audio = new Audio(url);
      audio.loop = loop;
      audio.preload = 'auto';
      audio.volume = Math.max(0, Math.min(1, volume));
      this.activeChannels[key] = audio;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
      return audio;
    } catch {
      return null;
    }
  }

  private fadeOutChannel(key: string, durationMs = 700): void {
    const audio = this.activeChannels[key];
    if (!audio) return;
    if (this.channelFades[key]) window.clearInterval(this.channelFades[key]);
    const startVol = audio.volume;
    const steps = Math.max(4, Math.floor(durationMs / 45));
    let i = 0;
    this.channelFades[key] = window.setInterval(() => {
      i += 1;
      const ratio = Math.max(0, 1 - i / steps);
      try {
        audio.volume = startVol * ratio;
      } catch {
        // ignore
      }
      if (i >= steps) {
        this.stopChannel(key);
      }
    }, 45);
  }

  private stopChannel(key: string): void {
    if (this.channelFades[key]) {
      window.clearInterval(this.channelFades[key]);
      delete this.channelFades[key];
    }
    const audio = this.activeChannels[key];
    if (audio) {
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.src = '';
      } catch {
        // ignore
      }
      delete this.activeChannels[key];
    }
  }

  public playBreakingNewsAlert(): void {
    if (!this.enabled || !this.inStudio) return;
    this.ensureContext();
    this.playAudioChannel('news', TRACK_URLS.news, 0.34, false);
    this.seqTimers.push(
      window.setTimeout(() => {
        if (this.activeChannels.news) {
          this.fadeOutChannel('news', 850);
        }
      }, 2800),
    );
  }

  public playBuildingCollapseBurst(): void {
    if (!this.enabled || !this.inStudio) return;
    this.ensureContext();
    this.playAudioChannel('collapse_fx', TRACK_URLS.crash, 0.42, false);
    this.seqTimers.push(
      window.setTimeout(() => {
        if (this.activeChannels.collapse_fx) {
          this.fadeOutChannel('collapse_fx', 900);
        }
      }, 3600),
    );
  }

  public triggerDisasterSequence(kind: SoundDisasterKind, withNewsIntro = false): void {
    this.stopHazard();
    this.mode = kind;
    if (!this.enabled || !this.inStudio || kind === 'normal') return;
    this.ensureContext();

    if (withNewsIntro) {
      this.playBreakingNewsAlert();
    }

    const startDelay = withNewsIntro ? 1100 : 80;
    this.seqTimers.push(
      window.setTimeout(() => {
        if (!this.enabled || !this.inStudio || this.mode !== kind) return;
        this.startHazardTrack(kind);
      }, startDelay),
    );
  }

  public startHazardTrack(mode: HazardAudioMode, _intensity = 1.0): void {
    if (!this.enabled || !this.inStudio || mode === 'normal') return;
    this.ensureContext();
    if (this.hazardTimer !== null) {
      window.clearTimeout(this.hazardTimer);
      this.hazardTimer = null;
    }

    const url = TRACK_URLS[mode] || TRACK_URLS.rain_thunder;
    // Authentic 1-minute disaster breaking & emergency soundtrack (zero shouting)
    this.playAudioChannel('hazard_main', url, mode === 'earthquake' ? 0.54 : 0.46, false);

    // Smooth fade out as the 60-second soundscape completes
    this.hazardTimer = window.setTimeout(() => {
      this.fadeOutChannel('hazard_main', 1400);
      this.fadeOutChannel('hazard_accent', 900);
      this.hazardTimer = null;
    }, 58500);
  }

  public stopHazard(): void {
    this.clearSeqTimers();
    if (this.hazardTimer !== null) {
      window.clearTimeout(this.hazardTimer);
      this.hazardTimer = null;
    }
    this.fadeOutChannel('hazard_main', 700);
    this.fadeOutChannel('hazard_accent', 500);
    this.fadeOutChannel('news', 500);
  }

  public stopAll(): void {
    this.mode = 'normal';
    this.clearSeqTimers();
    if (this.hazardTimer !== null) {
      window.clearTimeout(this.hazardTimer);
      this.hazardTimer = null;
    }
    for (const k of Object.keys(this.activeChannels)) {
      this.stopChannel(k);
    }
  }
}

export const soundEngine = new SarathiSoundEngine();
