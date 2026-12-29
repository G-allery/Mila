import React, { useCallback, useEffect, useState } from 'react';
import { Film, TrainFront, Trash2, UploadCloud } from 'lucide-react';
import {
  deleteCinemaVideo,
  loadExpansionBundle,
  saveCinemaConfig,
  saveExpansionSettings,
  uploadCinemaVideo,
} from '../../lib/expansionRepository';
import { loadExperienceBundle } from '../../lib/repository';
import type { GalleryPhoto } from '../../types/cms';
import type { CinemaConfig, ConversationCompletionMode, ExpansionSettings } from '../../types/expansion';

interface CinemaManagerProps {
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const CinemaManager: React.FC<CinemaManagerProps> = ({ onNotify }) => {
  const [cinema, setCinema] = useState<CinemaConfig | null>(null);
  const [settings, setSettings] = useState<ExpansionSettings | null>(null);
  const [galleryPhotos, setGalleryPhotos] = useState<GalleryPhoto[]>([]);
  const [videoTitle, setVideoTitle] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    const [exp, main] = await Promise.all([loadExpansionBundle(true), loadExperienceBundle(true)]);
    setCinema(exp.cinema);
    setSettings(exp.settings);
    setVideoTitle(exp.cinema.video_title || 'Our Film');
    setGalleryPhotos(main.photos);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleUploadMovie = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const updated = await uploadCinemaVideo(file, videoTitle);
      setCinema(updated);
      onNotify('Cinema film uploaded and published!', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggleTrainPhoto = (photoId: string) => {
    if (!settings) return;
    const cur = settings.train_memory_photo_ids || [];
    const next = cur.includes(photoId)
      ? cur.filter((id) => id !== photoId)
      : cur.length < 5
      ? [...cur, photoId]
      : cur;
    setSettings({ ...settings, train_memory_photo_ids: next });
  };

  if (!cinema || !settings) {
    return <div className="p-6 text-sm text-cream-200/70">Loading cinema &amp; train settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-semibold text-cream-50">
          Vintage Cinema &amp; Last Train
        </h2>
        <p className="mt-1 text-xs text-cream-200/70">
          Upload the film that plays directly on the 3D Vintage Cinema screen, configure room
          completion rules, and choose which 2026 memories appear outside the train windows.
        </p>
      </div>

      {/* Cinema Movie Upload Card */}
      <div className="space-y-4 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5">
        <div className="flex items-center gap-2">
          <Film className="h-5 w-5 text-gold-300" />
          <h3 className="font-display text-2xl text-gold-200">Vintage Cinema Film</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
          <input
            type="text"
            value={videoTitle}
            onChange={(e) => setVideoTitle(e.target.value)}
            placeholder="Film title"
            className="rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-xs text-cream-100"
          />
          <button
            type="button"
            onClick={() =>
              void saveCinemaConfig({ video_title: videoTitle, is_published: cinema.is_published }).then(() =>
                onNotify('Saved film title.', 'success')
              )
            }
            className="rounded-xl border border-gold-400/40 px-4 py-2 text-xs text-gold-200 hover:bg-burgundy-800"
          >
            Save Title
          </button>
        </div>

        {cinema.video_url && (
          <div className="space-y-2">
            <video
              src={cinema.video_url}
              controls
              playsInline
              className="max-h-72 w-full rounded-xl border border-gold-400/30 bg-black"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cream-300/75">
              <span>
                Aspect: {cinema.aspect_ratio.toFixed(2)}:1 · Duration:{' '}
                {cinema.video_duration_seconds ? `${Math.round(cinema.video_duration_seconds)}s` : '—'}
                {cinema.video_size_bytes
                  ? ` · ${(cinema.video_size_bytes / 1024 / 1024).toFixed(1)} MB`
                  : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  void deleteCinemaVideo().then((c) => {
                    setCinema(c);
                    onNotify('Removed cinema film.', 'success');
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 px-3 py-1.5 text-rose-200 hover:bg-rose-950/60"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove Video
              </button>
            </div>
          </div>
        )}

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-gold-400/35 bg-burgundy-950/60 p-7 text-center text-xs hover:border-gold-300">
          <UploadCloud className="h-7 w-7 text-gold-300" />
          <span className="mt-2 font-medium text-cream-100">
            {busy ? 'Uploading film...' : cinema.video_url ? 'Replace Cinema Film' : 'Upload Cinema Film'}
          </span>
          <span className="mt-1 text-cream-300/60">MP4, WebM, MOV, or OGG (up to 150 MB)</span>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/ogg"
            disabled={busy}
            onChange={(e) => void handleUploadMovie(e.target.files)}
            className="hidden"
          />
        </label>
      </div>

      {/* Atrium & Train Completion Settings */}
      <div className="space-y-4 rounded-2xl border border-gold-400/25 bg-burgundy-900/75 p-5 text-xs">
        <div className="flex items-center gap-2">
          <TrainFront className="h-5 w-5 text-gold-300" />
          <h3 className="font-display text-2xl text-gold-200">
            Atrium Unlock &amp; Last Train Settings
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex items-center gap-2.5 rounded-xl border border-gold-400/20 bg-burgundy-950/70 p-3">
            <input
              type="checkbox"
              checked={settings.hub_enabled}
              onChange={(e) => setSettings({ ...settings, hub_enabled: e.target.checked })}
              className="accent-gold-400"
            />
            <span>Enable Atrium Hub (Cinema &amp; Messages)</span>
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-gold-400/20 bg-burgundy-950/70 p-3">
            <input
              type="checkbox"
              checked={settings.require_both_rooms}
              onChange={(e) => setSettings({ ...settings, require_both_rooms: e.target.checked })}
              className="accent-gold-400"
            />
            <span>Require BOTH rooms to unlock Letter</span>
          </label>
          <label className="flex items-center gap-2.5 rounded-xl border border-gold-400/35 bg-burgundy-950/70 p-3">
            <input
              type="checkbox"
              checked={settings.train_enabled}
              onChange={(e) => setSettings({ ...settings, train_enabled: e.target.checked })}
              className="accent-gold-400"
            />
            <span>Enable Train scene (off = jump straight to sunrise)</span>
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="text-cream-300/80">Conversation Room Completion Rule:</label>
          <select
            value={settings.conversation_completion_mode}
            onChange={(e) =>
              setSettings({
                ...settings,
                conversation_completion_mode: e.target.value as ConversationCompletionMode,
              })
            }
            className="w-full rounded-xl border border-gold-400/30 bg-burgundy-950 px-3 py-2 text-cream-100 sm:w-auto"
          >
            <option value="end_of_collection">Reach end of at least one collection</option>
            <option value="any_open">Open any collection</option>
            <option value="auto_if_empty">Auto-complete if no published collections exist</option>
          </select>
        </div>

        <div className="space-y-2">
          <p className="text-cream-300/80">
            Select up to 5 gallery photos to appear outside the Train windows (
            {settings.train_memory_photo_ids.length}/5 selected):
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {galleryPhotos
              .filter((p) => !p.image_url.match(/\.(mp4|webm|mov)(\?|$)/i))
              .slice(0, 18)
              .map((p) => {
                const picked = settings.train_memory_photo_ids.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleTrainPhoto(p.id)}
                    className={`overflow-hidden rounded-xl border-2 transition ${
                      picked ? 'border-gold-300 scale-[0.98]' : 'border-transparent opacity-65 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={p.thumbnail_url || p.image_url}
                      alt={p.title}
                      className="h-20 w-full object-cover"
                    />
                  </button>
                );
              })}
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            void saveExpansionSettings(settings).then(() =>
              onNotify('Saved Atrium & Train settings!', 'success')
            )
          }
          className="rounded-xl bg-gradient-to-b from-gold-300 to-gold-500 px-5 py-2 font-semibold text-burgundy-950"
        >
          Save Settings
        </button>
      </div>
    </div>
  );
};
