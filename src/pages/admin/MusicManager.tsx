import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Save,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatBytes, formatDuration } from '../../lib/imageOptimize';
import {
  clearSoundEffect,
  deleteMusicTrack,
  loadExperienceBundle,
  renameMusicTrack,
  replaceMusicTrack,
  saveSceneAudioConfig,
  saveSettings,
  setActiveMusicTrack,
  updateSoundEffect,
  uploadMusicTrack,
  uploadSoundEffect,
} from '../../lib/repository';
import type {
  ExperienceSettings,
  MusicTrack,
  SceneAudioConfig,
  SceneAudioMode,
  SoundEffect,
  SoundEffectKey,
} from '../../types/cms';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface MusicManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const MusicManager: React.FC<MusicManagerProps> = ({ onNotify }) => {
  const [settings, setSettings] = useState<ExperienceSettings | null>(null);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [sceneAudio, setSceneAudio] = useState<SceneAudioConfig[]>([]);
  const [sfxList, setSfxList] = useState<SoundEffect[]>([]);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MusicTrack | null>(null);
  const [renames, setRenames] = useState<Record<string, string>>({});
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);

  // Admin preview player state
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const [previewTrack, setPreviewTrack] = useState<MusicTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.75);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const reload = async () => {
    const bundle = await loadExperienceBundle(true);
    setSettings(bundle.settings);
    setTracks(bundle.tracks);
    setSceneAudio(bundle.sceneAudio);
    setSfxList(bundle.soundEffects);
    const map: Record<string, string> = {};
    bundle.tracks.forEach((t) => {
      map[t.id] = t.name;
    });
    setRenames(map);
  };

  useEffect(() => {
    void reload();
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.ontimeupdate = () => setCurrentTime(audio.currentTime);
    audio.onloadedmetadata = () => setDuration(audio.duration || 0);
    audio.onended = () => setIsPlaying(false);
    previewAudioRef.current = audio;
    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

  useEffect(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = muted ? 0 : volume;
    }
  }, [volume, muted]);

  const handlePlayPreview = async (track: MusicTrack) => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    if (previewTrack?.id === track.id && isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    if (previewTrack?.id !== track.id) {
      audio.src = track.public_url;
      audio.currentTime = 0;
      setPreviewTrack(track);
    }
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      onNotify('Could not play audio preview. Check file format.', 'error');
    }
  };

  const handleStopPreview = () => {
    const audio = previewAudioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleUploadTracks = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const list = Array.from(files);
      for (const f of list) {
        await uploadMusicTrack(f);
      }
      await reload();
      onNotify(`Uploaded ${list.length} music track${list.length === 1 ? '' : 's'}!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceTrackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !replaceId) return;
    setUploading(true);
    try {
      await replaceMusicTrack(replaceId, file);
      await reload();
      onNotify('Music track replaced!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Replace failed.', 'error');
    } finally {
      setUploading(false);
      setReplaceId(null);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    try {
      await saveSettings({
        music_enabled: settings.music_enabled,
        autoplay_after_interaction: settings.autoplay_after_interaction,
        default_music_volume: settings.default_music_volume,
        fade_in_duration_ms: settings.fade_in_duration_ms,
        fade_out_duration_ms: settings.fade_out_duration_ms,
        continue_music_between_scenes: settings.continue_music_between_scenes,
        play_music_in_opening: settings.play_music_in_opening,
        play_music_in_letter: settings.play_music_in_letter,
        play_music_in_final: settings.play_music_in_final,
      });
      onNotify('Audio behavior settings saved & live!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save audio settings.', 'error');
    }
  };

  const handleSceneAudioChange = async (
    cfg: SceneAudioConfig,
    patch: Partial<Pick<SceneAudioConfig, 'mode' | 'track_id' | 'volume_override'>>
  ) => {
    const updated = { ...cfg, ...patch };
    setSceneAudio((prev) => prev.map((s) => (s.scene_id === cfg.scene_id ? updated : s)));
    try {
      await saveSceneAudioConfig(updated);
      onNotify(`Updated audio for "${cfg.scene_label}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update scene audio.', 'error');
    }
  };

  const handleUploadSfx = async (eventKey: SoundEffectKey, file: File | undefined) => {
    if (!file) return;
    try {
      await uploadSoundEffect(eventKey, file);
      await reload();
      onNotify('Sound effect uploaded!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'SFX upload failed.', 'error');
    }
  };

  const handleTestSfx = (sfx: SoundEffect) => {
    if (!sfx.public_url) {
      onNotify('Upload an audio file first to preview this sound effect.', 'error');
      return;
    }
    const el = new Audio(sfx.public_url);
    el.volume = sfx.volume;
    void el.play().catch(() => onNotify('Could not play sound effect.', 'error'));
  };

  const confirmDeleteTrack = async () => {
    if (!deleteTarget) return;
    if (previewTrack?.id === deleteTarget.id) handleStopPreview();
    try {
      await deleteMusicTrack(deleteTarget);
      setDeleteTarget(null);
      await reload();
      onNotify('Music track deleted.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-3xl font-semibold text-cream-50">Music &amp; Audio</h2>
          <p className="mt-1 text-sm text-cream-200/70">
            Full control over background tracks, previews, crossfades, scene audio &amp; sound
            effects — zero redeployment needed.
          </p>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2.5 text-xs font-semibold text-burgundy-950 shadow-gold transition hover:brightness-105">
          <Upload className="h-4 w-4" />
          <span>{uploading ? 'Uploading...' : 'Upload Music (MP3 / WAV / OGG)'}</span>
          <input
            type="file"
            multiple
            accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              void handleUploadTracks(e.target.files);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      <input
        ref={replaceInputRef}
        type="file"
        accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"
        className="hidden"
        onChange={handleReplaceTrackFile}
      />

      {/* A. Live Admin Audio Preview Player */}
      <div className="rounded-2xl border border-gold-400/35 bg-burgundy-900/90 p-4 shadow-luxury">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!previewTrack}
              onClick={() => previewTrack && void handlePlayPreview(previewTrack)}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-gold-400 text-burgundy-950 transition hover:bg-gold-300 disabled:opacity-40"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 pl-0.5" />}
            </button>
            <button
              type="button"
              disabled={!previewTrack}
              onClick={handleStopPreview}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-gold-400/30 text-cream-200 hover:bg-burgundy-800 disabled:opacity-40"
              aria-label="Stop"
            >
              <Square className="h-3.5 w-3.5" />
            </button>
            <div>
              <p className="text-sm font-semibold text-cream-50">
                {previewTrack ? previewTrack.name : 'Select any track below to preview'}
              </p>
              <p className="text-[11px] text-cream-300/65">
                {formatDuration(currentTime)} / {formatDuration(duration)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg p-2 text-gold-200 hover:bg-burgundy-800"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-28 accent-gold-400"
            />
          </div>
        </div>
        {previewTrack && (
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            step={0.2}
            value={currentTime}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (previewAudioRef.current) previewAudioRef.current.currentTime = v;
              setCurrentTime(v);
            }}
            className="mt-3 w-full accent-gold-400"
          />
        )}
      </div>

      {/* B. Music Library */}
      <section className="space-y-3">
        <h3 className="font-display text-2xl text-cream-100">Music Library ({tracks.length})</h3>
        {tracks.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-gold-400/30 bg-burgundy-900/50 p-10 text-center">
            <Music className="h-8 w-8 text-gold-300/75" />
            <p className="mt-3 text-sm text-cream-100">No music tracks uploaded yet</p>
            <p className="mt-1 text-xs text-cream-200/65">
              Upload one or more MP3, WAV, or OGG files to soundtrack the experience.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {tracks.map((track) => {
              const isActive =
                track.is_active || settings?.active_music_track_id === track.id;
              return (
                <div
                  key={track.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
                    isActive
                      ? 'border-gold-300/75 bg-burgundy-800/80'
                      : 'border-gold-400/20 bg-burgundy-900/70'
                  }`}
                >
                  <div className="flex flex-1 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handlePlayPreview(track)}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-gold-400/40 bg-burgundy-950 text-gold-300 hover:bg-burgundy-800"
                    >
                      {previewTrack?.id === track.id && isPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4 pl-0.5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={renames[track.id] ?? track.name}
                          onChange={(e) =>
                            setRenames((prev) => ({ ...prev, [track.id]: e.target.value }))
                          }
                          onBlur={() => {
                            const val = renames[track.id];
                            if (val && val !== track.name) {
                              void renameMusicTrack(track.id, val).then(() =>
                                onNotify('Track renamed.', 'success')
                              );
                            }
                          }}
                          className="min-w-[160px] rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-cream-50 hover:border-gold-400/30 focus:border-gold-300 focus:bg-burgundy-950 focus:outline-none"
                        />
                        {isActive && (
                          <span className="rounded-full bg-gold-400 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-burgundy-950">
                            Active on Public Site
                          </span>
                        )}
                      </div>
                      <p className="px-1.5 text-[11px] text-cream-300/65">
                        {track.file_format} • {formatDuration(track.duration_seconds)} •{' '}
                        {formatBytes(track.file_size_bytes)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isActive}
                      onClick={() =>
                        void setActiveMusicTrack(track.id).then(async () => {
                          await reload();
                          onNotify(`"${track.name}" is now active!`, 'success');
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-gold-400/40 px-3 py-1.5 text-xs font-medium text-gold-200 hover:bg-burgundy-950 disabled:opacity-45"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{isActive ? 'Active' : 'Set Active'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceId(track.id);
                        replaceInputRef.current?.click();
                      }}
                      className="rounded-xl border border-gold-400/25 p-2 text-cream-200 hover:bg-burgundy-950"
                      title="Replace audio file"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(track)}
                      className="rounded-xl border border-red-400/30 p-2 text-red-300 hover:bg-red-900/40"
                      title="Delete track"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* C. Audio Behavior Settings */}
      {settings && (
        <section className="space-y-4 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-2xl text-cream-100">Audio Behavior Settings</h3>
            <button
              type="button"
              onClick={() => void handleSaveSettings()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gold-400 px-4 py-2 text-xs font-semibold text-burgundy-950 hover:bg-gold-300"
            >
              <Save className="h-3.5 w-3.5" /> Save Audio Settings
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="text-xs text-gold-200/85">
                Default Music Volume ({Math.round(settings.default_music_volume * 100)}%)
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={settings.default_music_volume}
                onChange={(e) =>
                  setSettings({ ...settings, default_music_volume: Number(e.target.value) })
                }
                className="mt-2 w-full accent-gold-400"
              />
            </div>
            <div>
              <label className="text-xs text-gold-200/85">Fade-in Duration (ms)</label>
              <input
                type="number"
                min={0}
                max={15000}
                step={100}
                value={settings.fade_in_duration_ms}
                onChange={(e) =>
                  setSettings({ ...settings, fade_in_duration_ms: Number(e.target.value) })
                }
                className="mt-1.5 w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3 py-2 text-sm text-cream-100"
              />
            </div>
            <div>
              <label className="text-xs text-gold-200/85">Fade-out Duration (ms)</label>
              <input
                type="number"
                min={0}
                max={15000}
                step={100}
                value={settings.fade_out_duration_ms}
                onChange={(e) =>
                  setSettings({ ...settings, fade_out_duration_ms: Number(e.target.value) })
                }
                className="mt-1.5 w-full rounded-xl border border-gold-400/25 bg-burgundy-950/80 px-3 py-2 text-sm text-cream-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { key: 'music_enabled', label: 'Music Enabled (Master)' },
              { key: 'autoplay_after_interaction', label: 'Start on First Tap' },
              { key: 'continue_music_between_scenes', label: 'Continue Across Scenes' },
              { key: 'play_music_in_opening', label: 'Play During Opening' },
              { key: 'play_music_in_letter', label: 'Play During Letter' },
              { key: 'play_music_in_final', label: 'Play During Fireworks' },
            ].map((item) => {
              const k = item.key as keyof ExperienceSettings;
              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-gold-400/20 bg-burgundy-950/60 px-3.5 py-2.5 text-xs text-cream-100"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(settings[k])}
                    onChange={(e) =>
                      setSettings({ ...settings, [k]: e.target.checked } as ExperienceSettings)
                    }
                    className="h-4 w-4 accent-gold-400"
                  />
                </label>
              );
            })}
          </div>
        </section>
      )}

      {/* D. Scene-Specific Audio */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5">
        <h3 className="font-display text-2xl text-cream-100">Scene-Specific Audio</h3>
        <p className="text-xs text-cream-200/70">
          Crossfade smoothly between custom tracks on individual scenes, continue the active track,
          or play silence.
        </p>
        <div className="space-y-2.5">
          {sceneAudio.map((cfg) => (
            <div
              key={cfg.scene_id}
              className="flex flex-col gap-3 rounded-xl border border-gold-400/15 bg-burgundy-950/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="text-sm font-medium text-cream-100">{cfg.scene_label}</span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={cfg.mode}
                  onChange={(e) =>
                    void handleSceneAudioChange(cfg, { mode: e.target.value as SceneAudioMode })
                  }
                  className="rounded-lg border border-gold-400/30 bg-burgundy-900 px-3 py-1.5 text-xs text-cream-100 focus:outline-none"
                >
                  <option value="continue">Continue main track</option>
                  <option value="track">Switch to specific track</option>
                  <option value="silent">Silent (fade out)</option>
                </select>
                {cfg.mode === 'track' && (
                  <select
                    value={cfg.track_id || ''}
                    onChange={(e) =>
                      void handleSceneAudioChange(cfg, { track_id: e.target.value || null })
                    }
                    className="rounded-lg border border-gold-400/30 bg-burgundy-900 px-3 py-1.5 text-xs text-cream-100 focus:outline-none"
                  >
                    <option value="">Choose track...</option>
                    {tracks.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        {tr.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* E. Sound Effects Library */}
      <section className="space-y-3 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5">
        <h3 className="font-display text-2xl text-cream-100">Sound Effects Library</h3>
        <p className="text-xs text-cream-200/70">
          Optional custom sound effects. When empty, gentle romantic chimes play automatically
          unless disabled.
        </p>
        <div className="space-y-2.5">
          {sfxList.map((sfx) => (
            <div
              key={sfx.event_key}
              className="flex flex-col gap-3 rounded-xl border border-gold-400/15 bg-burgundy-950/60 p-3.5 md:flex-row md:items-center md:justify-between"
            >
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={sfx.enabled}
                  onChange={(e) =>
                    void updateSoundEffect(sfx.event_key, { enabled: e.target.checked }).then(() =>
                      reload()
                    )
                  }
                  className="h-4 w-4 accent-gold-400"
                />
                <div>
                  <p className="text-sm font-medium text-cream-100">{sfx.label}</p>
                  <p className="text-[11px] text-cream-300/60">
                    {sfx.public_url
                      ? `Custom audio uploaded (${formatBytes(sfx.file_size_bytes)})`
                      : 'Using gentle built-in chime fallback'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-3.5 w-3.5 text-gold-300/80" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={sfx.volume}
                    onChange={(e) => {
                      const vol = Number(e.target.value);
                      setSfxList((prev) =>
                        prev.map((x) => (x.event_key === sfx.event_key ? { ...x, volume: vol } : x))
                      );
                    }}
                    onMouseUp={(e) =>
                      void updateSoundEffect(sfx.event_key, {
                        volume: Number((e.target as HTMLInputElement).value),
                      })
                    }
                    className="w-20 accent-gold-400"
                  />
                </div>
                <label className="cursor-pointer rounded-lg border border-gold-400/35 px-3 py-1.5 text-xs text-gold-200 hover:bg-burgundy-800">
                  Upload
                  <input
                    type="file"
                    accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg"
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadSfx(sfx.event_key, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => handleTestSfx(sfx)}
                  className="rounded-lg border border-gold-400/25 p-1.5 text-cream-200 hover:bg-burgundy-800"
                  title="Test sound effect"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
                {sfx.public_url && (
                  <button
                    type="button"
                    onClick={() => void clearSoundEffect(sfx.event_key).then(() => reload())}
                    className="rounded-lg border border-red-400/30 p-1.5 text-red-300 hover:bg-red-900/40"
                    title="Clear custom SFX"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete music track?"
        message={`Permanently delete "${deleteTarget?.name}" from your music library?`}
        confirmLabel="Delete Track"
        onConfirm={() => void confirmDeleteTrack()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
