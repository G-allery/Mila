// Production Audio Engine for Mark & Milly 2027
// - Unlocks audio strictly on first user gesture (mobile Safari / Chrome safe).
// - Single active music track guarantee with dual-deck crossfading.
// - Smooth fade-in / fade-out honoring admin-configured durations.
// - Scene-specific audio switching: continue / track / silent.
// - Sound effects playback with per-slot enable & volume controls.

import type {
  ExperienceBundle,
  MusicTrack,
  SceneAudioConfig,
  SceneId,
  SoundEffect,
  SoundEffectKey,
} from '../types/cms';
import { analyticsTracker } from './analyticsTracker';

class ExperienceAudioEngine {
  private unlocked = false;
  private muted = false;
  private masterVolume = 0.7;
  private fadeInMs = 1800;
  private fadeOutMs = 1400;
  private musicEnabled = true;

  private deckA: HTMLAudioElement;
  private deckB: HTMLAudioElement;
  private activeDeck: 'A' | 'B' = 'A';
  private activeTrackUrl: string | null = null;
  private startingTrackUrl: string | null = null;
  private transitionToken = 0;
  private fadeTimers = new Map<HTMLAudioElement, number>();
  private audioCtx: AudioContext | null = null;
  private sfxMap = new Map<SoundEffectKey, SoundEffect>();
  private sfxElements = new Map<string, HTMLAudioElement>();
  private statusListeners = new Set<(state: { playing: boolean; muted: boolean; trackName: string | null }) => void>();
  private activeTrackName: string | null = null;
  private isPlaying = false;
  private pausedForCinema = false;

  constructor() {
    this.deckA = this.createDeck();
    this.deckB = this.createDeck();
  }

  private createDeck(): HTMLAudioElement {
    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;
    return el;
  }

  public subscribe(
    listener: (state: { playing: boolean; muted: boolean; trackName: string | null }) => void
  ): () => void {
    this.statusListeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public getStatus() {
    return {
      playing: this.isPlaying && !this.muted && this.musicEnabled,
      muted: this.muted,
      trackName: this.activeTrackName,
    };
  }

  private emit() {
    const status = this.getStatus();
    for (const cb of this.statusListeners) cb(status);
  }

  public configureFromBundle(bundle: ExperienceBundle) {
    this.musicEnabled = bundle.settings.music_enabled;
    this.masterVolume = clamp01(bundle.settings.default_music_volume);
    this.fadeInMs = Math.max(0, bundle.settings.fade_in_duration_ms);
    this.fadeOutMs = Math.max(0, bundle.settings.fade_out_duration_ms);
    this.sfxMap.clear();
    for (const sfx of bundle.soundEffects) {
      this.sfxMap.set(sfx.event_key, sfx);
    }
    this.applyActiveVolume();
  }

  public unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx && !this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
    } catch {
      // ignore on restricted devices
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyActiveVolume();
    this.emit();
  }

  public toggleMute() {
    this.setMuted(!this.muted);
  }

  public setMasterVolume(volume: number) {
    this.masterVolume = clamp01(volume);
    analyticsTracker.trackVolumeChange(this.masterVolume);
    this.applyActiveVolume();
    this.emit();
  }

  private getDeck(which: 'A' | 'B') {
    return which === 'A' ? this.deckA : this.deckB;
  }

  private clearFade(el: HTMLAudioElement) {
    const id = this.fadeTimers.get(el);
    if (id !== undefined) {
      window.clearInterval(id);
      this.fadeTimers.delete(el);
    }
  }

  private fadeTo(el: HTMLAudioElement, target: number, durationMs: number, onDone?: () => void) {
    this.clearFade(el);
    const clampedTarget = clamp01(target);
    if (durationMs <= 30) {
      el.volume = clampedTarget;
      onDone?.();
      return;
    }
    const startVol = el.volume;
    const startTime = performance.now();
    const timer = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - startTime) / durationMs);
      // Sumptuous smooth cosine S-curve so fade-outs dissolve seamlessly into silence
      const eased = 0.5 - 0.5 * Math.cos(t * Math.PI);
      el.volume = clamp01(startVol + (clampedTarget - startVol) * eased);
      if (t >= 1) {
        this.clearFade(el);
        onDone?.();
      }
    }, 25);
    this.fadeTimers.set(el, timer);
  }

  private applyActiveVolume() {
    const current = this.getDeck(this.activeDeck);
    const target = this.muted || !this.musicEnabled ? 0 : this.masterVolume;
    if (!current.paused) {
      this.clearFade(current);
      current.volume = target;
    }
  }

  public async syncSceneAudio(bundle: ExperienceBundle, sceneId: SceneId) {
    this.configureFromBundle(bundle);
    if (!this.unlocked) return;

    // Never restart or bleed background music while inside the Vintage Cinema
    if (sceneId === 'cinema') return;
    if (this.pausedForCinema) {
      this.resumeAndFadeIn(1400);
      return;
    }

    if (!bundle.settings.music_enabled) {
      this.fadeOutAll();
      return;
    }

    // Respect per-scene global toggles
    if (sceneId === 'opening' && !bundle.settings.play_music_in_opening) {
      this.fadeOutAll();
      return;
    }
    if (sceneId === 'letter' && !bundle.settings.play_music_in_letter) {
      this.fadeOutAll();
      return;
    }
    if (sceneId === 'final' && !bundle.settings.play_music_in_final) {
      this.fadeOutAll();
      return;
    }

    const sceneCfg: SceneAudioConfig | undefined = bundle.sceneAudio.find(
      (s) => s.scene_id === sceneId
    );
    const mode = sceneCfg?.mode || 'continue';

    if (mode === 'silent') {
      this.fadeOutAll();
      return;
    }

    const mainTrack: MusicTrack | undefined =
      bundle.tracks.find((t) => t.id === bundle.settings.active_music_track_id) ||
      bundle.tracks.find((t) => t.is_active) ||
      bundle.tracks[0];

    let targetTrack: MusicTrack | undefined = mainTrack;
    if (mode === 'track' && sceneCfg?.track_id) {
      targetTrack = bundle.tracks.find((t) => t.id === sceneCfg.track_id) || mainTrack;
    }

    if (!targetTrack || !targetTrack.public_url) {
      // No uploaded music track yet — fail silently without errors
      this.activeTrackName = null;
      this.isPlaying = false;
      this.emit();
      return;
    }

    const targetVol =
      sceneCfg?.volume_override !== null && sceneCfg?.volume_override !== undefined
        ? clamp01(sceneCfg.volume_override)
        : this.masterVolume;

    const effectiveVol = this.muted ? 0 : targetVol;

    // Prevent duplicate concurrent starts (e.g. click handler + scene effect firing same millisecond!)
    const alreadyOnThisTrack =
      this.activeTrackUrl === targetTrack.public_url ||
      this.startingTrackUrl === targetTrack.public_url;

    if (
      alreadyOnThisTrack &&
      (this.isPlaying || this.startingTrackUrl === targetTrack.public_url) &&
      (bundle.settings.continue_music_between_scenes || mode === 'continue')
    ) {
      // Guarantee the inactive deck is ALWAYS silenced so two copies can never overlap
      const other = this.getDeck(this.activeDeck === 'A' ? 'B' : 'A');
      this.clearFade(other);
      other.pause();
      other.volume = 0;

      const cur = this.getDeck(this.activeDeck);
      if (!cur.paused) {
        this.fadeTo(cur, effectiveVol, 600);
      }
      return;
    }

    // Crossfade to new track on the alternate deck (with race-safe token!)
    const myToken = ++this.transitionToken;
    const outgoing = this.getDeck(this.activeDeck);
    const nextDeckName: 'A' | 'B' = this.activeDeck === 'A' ? 'B' : 'A';
    const incoming = this.getDeck(nextDeckName);

    // If switching to the exact same URL, reuse cleanly without doubling
    if (outgoing.src === targetTrack.public_url && !outgoing.paused) {
      this.clearFade(incoming);
      incoming.pause();
      incoming.volume = 0;
      this.fadeTo(outgoing, effectiveVol, 600);
      return;
    }

    this.activeDeck = nextDeckName;
    this.activeTrackUrl = targetTrack.public_url;
    this.startingTrackUrl = targetTrack.public_url;
    this.activeTrackName = targetTrack.name;

    this.fadeTo(outgoing, 0, this.fadeOutMs, () => {
      outgoing.pause();
      outgoing.currentTime = 0;
    });

    try {
      incoming.pause();
      incoming.src = targetTrack.public_url;
      incoming.currentTime = 0;
      incoming.volume = 0;
      await incoming.play();
      // If a newer transition happened while awaiting play(), kill this stale deck immediately
      if (myToken !== this.transitionToken) {
        incoming.pause();
        incoming.volume = 0;
        return;
      }
      this.isPlaying = true;
      this.startingTrackUrl = null;
      this.fadeTo(incoming, effectiveVol, this.fadeInMs);
      if (!this.muted) analyticsTracker.trackMusicPlay(targetTrack.name);
    } catch (err) {
      if (myToken === this.transitionToken) {
        console.warn('[Audio] Failed to start music track:', err);
        this.isPlaying = false;
        this.startingTrackUrl = null;
        this.activeTrackUrl = null;
      }
    }
    this.emit();
  }

  public fadeOutAll(customDurationMs?: number) {
    this.transitionToken++;
    this.activeTrackUrl = null;
    this.startingTrackUrl = null;
    this.isPlaying = false;
    this.pausedForCinema = false;
    const dur = customDurationMs ?? this.fadeOutMs;
    for (const el of [this.deckA, this.deckB]) {
      this.fadeTo(el, 0, dur, () => {
        el.pause();
      });
    }
    this.emit();
  }

  // Smoothly fade background music out & PAUSE without losing playback position (used when entering Cinema)
  public pauseAndFadeOut(durationMs = 1100) {
    this.pausedForCinema = true;
    const cur = this.getDeck(this.activeDeck);
    const other = this.getDeck(this.activeDeck === 'A' ? 'B' : 'A');
    this.clearFade(other);
    other.pause();
    other.volume = 0;
    if (!cur.paused) {
      this.fadeTo(cur, 0, durationMs, () => {
        cur.pause();
        this.isPlaying = false;
        this.emit();
      });
    } else {
      this.isPlaying = false;
      this.emit();
    }
  }

  // Resume background music right where it paused & smoothly fade it back in (used when exiting Cinema)
  public resumeAndFadeIn(durationMs = 1400) {
    if (!this.pausedForCinema) return;
    this.pausedForCinema = false;
    if (!this.unlocked || !this.musicEnabled) return;
    const cur = this.getDeck(this.activeDeck);
    if (!cur.src) return;
    const targetVol = this.muted ? 0 : this.masterVolume;
    cur.volume = 0;
    void cur
      .play()
      .then(() => {
        this.isPlaying = true;
        this.fadeTo(cur, targetVol, durationMs);
        this.emit();
      })
      .catch(() => {
        this.isPlaying = false;
        this.emit();
      });
  }

  // Smoothly swells music up to its emotional peak during the shooting star & crane pullback
  public swellToPeak(multiplier = 1.18, durationMs = 3400) {
    if (this.muted || !this.musicEnabled || !this.isPlaying) return;
    const cur = this.getDeck(this.activeDeck);
    if (!cur.paused) {
      this.fadeTo(cur, Math.min(1, this.masterVolume * multiplier), durationMs);
    }
  }

  public stopAll() {
    this.transitionToken++;
    this.activeTrackUrl = null;
    this.startingTrackUrl = null;
    this.isPlaying = false;
    for (const el of [this.deckA, this.deckB]) {
      this.clearFade(el);
      el.pause();
      el.currentTime = 0;
      el.volume = 0;
    }
    this.emit();
  }

  public playWaxSealCrack() {
    if (this.muted || !this.unlocked) return;
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    // Subtle soft wax crack + gentle parchment rustle
    const bufferSize = Math.floor(ctx.sampleRate * 0.16);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.04));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, now);
    filter.Q.setValueAtTime(0.9, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.08, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // Delicate romantic chime chord
    [523.25, 659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.045, now + idx * 0.06 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.95);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 1.0);
    });
  }

  public playSfx(key: SoundEffectKey) {
    if (this.muted || !this.unlocked) return;
    const cfg = this.sfxMap.get(key);
    if (cfg && !cfg.enabled) return;
    const vol = clamp01(cfg?.volume ?? 0.55);

    if (cfg?.public_url) {
      let el = this.sfxElements.get(cfg.public_url);
      if (!el) {
        el = new Audio(cfg.public_url);
        el.preload = 'auto';
        this.sfxElements.set(cfg.public_url, el);
      }
      el.currentTime = 0;
      el.volume = vol;
      void el.play().catch(() => {
        // ignore playback errors gracefully
      });
      return;
    }

    // Gentle synthesized chime fallback for key moments when no custom SFX uploaded
    this.playSubtleSynthSfx(key, vol);
  }

  private playSubtleSynthSfx(key: SoundEffectKey, vol: number) {
    const ctx = this.audioCtx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    const chime = (freq: number, offset: number, dur: number, gainAmt: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainAmt * vol), now + offset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.02);
    };

    if (key === 'button_click') {
      chime(587.33, 0, 0.14, 0.08);
    } else if (key === 'bouquet') {
      chime(523.25, 0, 0.7, 0.07);
      chime(659.25, 0.14, 0.8, 0.06);
      chime(783.99, 0.28, 1.1, 0.06);
    } else if (key === 'yes_celebration') {
      chime(523.25, 0, 0.6, 0.1);
      chime(659.25, 0.1, 0.6, 0.1);
      chime(783.99, 0.2, 0.7, 0.1);
      chime(1046.5, 0.32, 1.2, 0.11);
    } else if (key === 'hearts') {
      chime(880, 0, 0.45, 0.05);
      chime(1174.66, 0.12, 0.55, 0.045);
    } else if (key === 'fireworks') {
      // Soft distant sparkling pop
      const bufferSize = Math.floor(ctx.sampleRate * 0.25);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.06));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, now);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.06 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }
  }
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.7));
}

export const audioEngine = new ExperienceAudioEngine();
